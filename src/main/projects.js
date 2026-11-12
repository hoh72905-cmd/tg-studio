// Dự án game = một thư mục trên đĩa. Mọi truy cập file (từ giao diện lẫn từ AI) đều đi qua đây
// để đảm bảo không đọc/ghi ra ngoài thư mục dự án.
import { shell } from 'electron';
import crypto from 'node:crypto';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { projectsRoot, resourcePath } from './paths.js';
import { copyTree, escapeHtml, isInside, readJson, slugify, writeFileAtomic } from './util.js';

const ID_PATTERN = /^[a-z0-9][a-z0-9_-]{0,80}$/;
const STATE_DIR = '.tgstudio'; // lịch sử chat... không thuộc về game
const META_FILE = 'project.json';
const MAX_TEXT_BYTES = 2 * 1024 * 1024;
const MAX_ASSET_BYTES = 100 * 1024 * 1024;
const MAX_LISTED_FILES = 1000;

export const TEXT_EXTENSIONS = new Set([
  'js', 'mjs', 'json', 'html', 'htm', 'css', 'svg', 'txt', 'md', 'glsl', 'vert', 'frag', 'wgsl',
  'csv', 'xml', 'tmj', 'tsj', 'atlas', 'fnt', 'yaml', 'yml',
]);

// [nguồn trong thư mục resources của app, đích trong dự án]
const ENGINES = {
  '2d': {
    engine: 'phaser',
    libs: [
      ['engines/phaser/phaser.min.js', 'lib/phaser.min.js'],
      ['engines/phaser/LICENSE.md', 'lib/phaser.LICENSE.md'],
      ['tg-runtime/catalog.js', 'lib/tg/catalog.js'],
      ['tg-runtime/tg2d.js', 'lib/tg/tg2d.js'],
    ],
  },
  '3d': {
    engine: 'three',
    libs: [
      ['engines/three', 'lib/three'],
      ['engines/cannon-es/cannon-es.js', 'lib/cannon-es.js'],
      ['engines/cannon-es/LICENSE', 'lib/cannon-es.LICENSE'],
      ['tg-runtime/catalog.js', 'lib/tg/catalog.js'],
      ['tg-runtime/tg3d.js', 'lib/tg/tg3d.js'],
      ['tg-runtime/shapes3d.js', 'lib/tg/shapes3d.js'],
    ],
  },
};
const IMAGE_WRITE_EXTENSIONS = new Set(['png']);
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

export function projectDir(id) {
  if (typeof id !== 'string' || !ID_PATTERN.test(id)) throw new Error('Mã dự án không hợp lệ');
  return path.join(projectsRoot(), id);
}

let manifestCache = null;
export async function engineManifest() {
  manifestCache ??= await readJson(resourcePath('engines', 'manifest.json'), null);
  if (!manifestCache) throw new Error('Thiếu engine game. Hãy chạy `npm run setup`.');
  return manifestCache;
}

export async function readMeta(id) {
  const meta = await readJson(path.join(projectDir(id), META_FILE), null);
  if (!meta) throw new Error('Không tìm thấy dự án');
  return { ...meta, id };
}

async function touch(id) {
  const file = path.join(projectDir(id), META_FILE);
  const meta = await readJson(file, null);
  if (meta) await writeFileAtomic(file, JSON.stringify({ ...meta, updatedAt: Date.now() }, null, 2));
}

export async function listProjects() {
  let entries;
  try {
    entries = await fsp.readdir(projectsRoot(), { withFileTypes: true });
  } catch (err) {
    if (err.code === 'ENOENT') return [];
    throw err;
  }
  const projects = [];
  for (const entry of entries) {
    if (!entry.isDirectory() || !ID_PATTERN.test(entry.name)) continue;
    const meta = await readJson(path.join(projectsRoot(), entry.name, META_FILE), null);
    if (meta) projects.push({ ...meta, id: entry.name });
  }
  return projects.sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0));
}

export async function createProject({ name, type }) {
  const spec = ENGINES[type];
  if (!spec) throw new Error('Loại game không hợp lệ (chỉ hỗ trợ 2d hoặc 3d)');
  const cleanName = String(name ?? '').trim().slice(0, 60) || 'Game chưa đặt tên';
  const manifest = await engineManifest();

  const id = `${slugify(cleanName) || 'game'}-${crypto.randomBytes(3).toString('hex')}`;
  const dir = projectDir(id);
  await fsp.mkdir(dir, { recursive: true });

  await copyTree(resourcePath('templates', type), dir);
  const indexFile = path.join(dir, 'index.html');
  const html = await fsp.readFile(indexFile, 'utf8');
  await fsp.writeFile(indexFile, html.replaceAll('{{GAME_NAME}}', escapeHtml(cleanName)));
  const gameFile = path.join(dir, 'game.json');
  const visual = await fsp.access(gameFile).then(() => true, () => false);
  if (visual) {
    const json = await fsp.readFile(gameFile, 'utf8');
    await fsp.writeFile(gameFile, json.replaceAll('{{GAME_NAME}}', JSON.stringify(cleanName).slice(1, -1)));
  }
  await fsp.mkdir(path.join(dir, 'assets'), { recursive: true });
  for (const [from, to] of spec.libs) {
    const source = resourcePath(...from.split('/'));
    if (await fsp.access(source).then(() => true, () => false)) await copyTree(source, path.join(dir, ...to.split('/')));
  }

  const now = Date.now();
  const meta = {
    format: 2,
    name: cleanName,
    type,
    mode: visual ? 'visual' : 'code',
    engine: spec.engine,
    engineVersion: spec.engine === 'phaser' ? manifest.phaser : manifest.three,
    createdAt: now,
    updatedAt: now,
  };
  await writeFileAtomic(path.join(dir, META_FILE), JSON.stringify(meta, null, 2));
  return { ...meta, id };
}

/**
 * Chuyển dự án tạo bằng bản cũ (chỉ code) sang dự án kéo thả: thêm game.json + runtime từ mẫu,
 * giữ code cũ trong thư mục old-code/ để không mất gì.
 */
export async function upgradeProject(id) {
  const meta = await readMeta(id);
  const dir = projectDir(id);
  if (await fsp.access(path.join(dir, 'game.json')).then(() => true, () => false)) return meta;
  const spec = ENGINES[meta.type];
  const backup = path.join(dir, 'old-code');
  await fsp.mkdir(backup, { recursive: true });
  for (const name of ['index.html', 'src']) {
    const from = path.join(dir, name);
    if (await fsp.access(from).then(() => true, () => false)) await fsp.rename(from, path.join(backup, name));
  }
  await copyTree(resourcePath('templates', meta.type), dir);
  for (const file of ['index.html', 'game.json']) {
    const target = path.join(dir, file);
    const text = await fsp.readFile(target, 'utf8');
    const name = file === 'game.json' ? JSON.stringify(meta.name).slice(1, -1) : escapeHtml(meta.name);
    await fsp.writeFile(target, text.replaceAll('{{GAME_NAME}}', name));
  }
  for (const [from, to] of spec.libs) {
    const source = resourcePath(...from.split('/'));
    if (await fsp.access(source).then(() => true, () => false)) await copyTree(source, path.join(dir, ...to.split('/')));
  }
  const updated = { ...meta, format: 2, mode: 'visual', updatedAt: Date.now() };
  delete updated.id;
  await writeFileAtomic(path.join(dir, META_FILE), JSON.stringify(updated, null, 2));
  return { ...updated, id };
}

/** Xoá dự án bằng cách đưa vào thùng rác của hệ điều hành (khôi phục được). */
export async function trashProject(id) {
  await shell.trashItem(projectDir(id));
}

/**
 * Chuyển đường dẫn tương đối (do AI hoặc giao diện đưa vào - không tin cậy) thành đường dẫn tuyệt đối
 * nằm chắc chắn trong dự án. Thông báo lỗi bằng tiếng Anh vì chúng được trả về cho AI.
 */
export async function resolveProjectPath(id, rel, { write = false } = {}) {
  const root = projectDir(id);
  if (typeof rel !== 'string' || !rel.trim() || rel.includes('\0')) throw new Error('Invalid path');
  const target = path.resolve(root, rel.trim().replace(/\\/g, '/'));
  if (!isInside(root, target)) throw new Error(`Path "${rel}" is outside the project folder`);

  const relPosix = path.relative(root, target).split(path.sep).join('/');
  const top = relPosix.split('/')[0];
  if (top === STATE_DIR) throw new Error(`Path "${rel}" is not part of the game`);
  if (write && (top === 'lib' || relPosix === META_FILE)) {
    throw new Error(`"${relPosix}" is read-only (lib/ holds the engine runtime; project.json is managed by the app)`);
  }

  // Chặn symlink trỏ ra ngoài: phần đã tồn tại của đường dẫn phải nằm thật sự trong dự án.
  const realRoot = await fsp.realpath(root);
  for (let probe = target; ; probe = path.dirname(probe)) {
    try {
      const real = await fsp.realpath(probe);
      if (real !== realRoot && !isInside(realRoot, real)) throw new Error(`Path "${rel}" is outside the project folder`);
      break;
    } catch (err) {
      if (err.code !== 'ENOENT') throw err;
    }
  }
  return { abs: target, rel: relPosix };
}

/** Liệt kê file của game. Mặc định bỏ qua lib/ (engine); truyền `sub` để liệt kê một thư mục cụ thể. */
export async function listFiles(id, sub = '') {
  const root = projectDir(id);
  const start = sub ? (await resolveProjectPath(id, sub)).abs : root;
  const files = [];

  async function walk(dir) {
    const entries = await fsp.readdir(dir, { withFileTypes: true });
    entries.sort((a, b) => Number(b.isDirectory()) - Number(a.isDirectory()) || a.name.localeCompare(b.name));
    for (const entry of entries) {
      if (files.length >= MAX_LISTED_FILES) return;
      if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
      const full = path.join(dir, entry.name);
      const rel = path.relative(root, full).split(path.sep).join('/');
      if (rel === META_FILE || (!sub && rel === 'lib')) continue;
      if (entry.isDirectory()) await walk(full);
      else if (entry.isFile()) files.push({ path: rel, size: (await fsp.stat(full)).size });
    }
  }

  const stat = await fsp.stat(start).catch(() => null);
  if (!stat) throw new Error(`Folder "${sub}" does not exist`);
  if (!stat.isDirectory()) throw new Error(`"${sub}" is a file, not a folder`);
  await walk(start);
  return files;
}

export async function readText(id, rel) {
  const { abs, rel: clean } = await resolveProjectPath(id, rel);
  const stat = await fsp.stat(abs).catch(() => null);
  if (!stat) throw new Error(`File "${clean}" does not exist`);
  if (stat.isDirectory()) throw new Error(`"${clean}" is a folder, not a file`);
  if (stat.size > MAX_TEXT_BYTES) throw new Error(`"${clean}" is too large to read as text (${stat.size} bytes)`);
  const buffer = await fsp.readFile(abs);
  if (buffer.subarray(0, 8000).includes(0)) throw new Error(`"${clean}" is a binary file (image, audio...) and cannot be read as text`);
  return buffer.toString('utf8');
}

export async function writeText(id, rel, content) {
  const { abs, rel: clean } = await resolveProjectPath(id, rel, { write: true });
  const ext = path.extname(clean).slice(1).toLowerCase();
  if (!TEXT_EXTENSIONS.has(ext)) {
    throw new Error(`Cannot write "${clean}": only text files are supported (${[...TEXT_EXTENSIONS].join(', ')})`);
  }
  if (typeof content !== 'string') throw new Error('File content must be text');
  if (Buffer.byteLength(content) > MAX_TEXT_BYTES) throw new Error('File content is too large (limit 2 MB)');
  await fsp.mkdir(path.dirname(abs), { recursive: true });
  await fsp.writeFile(abs, content, 'utf8');
  await touch(id);
  return { path: clean, size: Buffer.byteLength(content) };
}

/** Ghi ảnh PNG (từ trình vẽ nhân vật). `base64` là dữ liệu PNG đã mã hoá base64. */
export async function writeImage(id, rel, base64) {
  const { abs, rel: clean } = await resolveProjectPath(id, rel, { write: true });
  const ext = path.extname(clean).slice(1).toLowerCase();
  if (!IMAGE_WRITE_EXTENSIONS.has(ext)) throw new Error('Chỉ ghi được ảnh PNG');
  if (typeof base64 !== 'string') throw new Error('Dữ liệu ảnh không hợp lệ');
  const data = Buffer.from(base64, 'base64');
  if (data.length > MAX_IMAGE_BYTES) throw new Error('Ảnh quá lớn (giới hạn 8 MB)');
  if (data.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') throw new Error('Dữ liệu không phải ảnh PNG');
  await fsp.mkdir(path.dirname(abs), { recursive: true });
  await fsp.writeFile(abs, data);
  await touch(id);
  return { path: clean, size: data.length };
}

export async function removeFile(id, rel) {
  const { abs, rel: clean } = await resolveProjectPath(id, rel, { write: true });
  const stat = await fsp.stat(abs).catch(() => null);
  if (!stat) throw new Error(`File "${clean}" does not exist`);
  if (stat.isDirectory()) throw new Error(`"${clean}" is a folder; delete its files one by one`);
  await fsp.unlink(abs);
  await touch(id);
  return { path: clean };
}

/** Chép ảnh/âm thanh/model do người dùng chọn vào assets/. */
export async function importAssets(id, sourcePaths) {
  const imported = [];
  for (const source of sourcePaths) {
    const stat = await fsp.stat(source);
    if (!stat.isFile()) continue;
    if (stat.size > MAX_ASSET_BYTES) throw new Error(`"${path.basename(source)}" lớn hơn 100 MB`);
    const safeName = path.basename(source).replace(/[^a-zA-Z0-9._-]+/g, '_').replace(/^\.+/, '') || 'asset';
    const { abs, rel } = await resolveProjectPath(id, `assets/${safeName}`, { write: true });
    await fsp.mkdir(path.dirname(abs), { recursive: true });
    await fsp.copyFile(source, abs);
    imported.push(rel);
  }
  if (imported.length) await touch(id);
  return imported;
}

const chatFile = (id) => path.join(projectDir(id), STATE_DIR, 'chat.json');

export async function loadChat(id) {
  const chat = await readJson(chatFile(id), null);
  return chat && Array.isArray(chat.messages) ? chat : { version: 1, messages: [] };
}

export async function saveChat(id, chat) {
  await writeFileAtomic(chatFile(id), JSON.stringify(chat));
}

export async function clearChat(id) {
  await fsp.rm(chatFile(id), { force: true });
}

/** Các mục không được đưa vào bản xuất của game. */
export const isExportable = (rel) => {
  const top = rel.split('/')[0];
  return top !== STATE_DIR && rel !== META_FILE && !path.basename(rel).startsWith('.');
};
