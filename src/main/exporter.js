// Xuất game ra ngoài TG Studio, ngay trên máy người dùng (không cần máy chủ build):
//   - HTML5: thư mục hoặc file .zip chạy được trên mọi trình duyệt / đăng lên itch.io...
//   - Ứng dụng máy tính: bọc game trong runtime Electron sẵn có của chính TG Studio.
import { zip } from 'fflate';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { resourcePath } from './paths.js';
import { isExportable, projectDir, readMeta } from './projects.js';
import { copyTree, slugify } from './util.js';

// Những thứ thuộc về TG Studio (không phải runtime) nằm trong thư mục resources của app.
const STUDIO_RESOURCES = new Set([
  'app', 'app.asar', 'app.asar.unpacked', 'default_app.asar', 'app-update.yml',
  'engines', 'templates', 'player', 'runtime',
]);

/** Chọn tên chưa tồn tại (base, base-2, base-3...) để không bao giờ ghi đè lên thứ có sẵn. */
async function uniqueTarget(root, base, ext = '') {
  await fsp.mkdir(root, { recursive: true });
  for (let n = 1; ; n++) {
    const candidate = path.join(root, `${base}${n > 1 ? `-${n}` : ''}${ext}`);
    const exists = await fsp.access(candidate).then(() => true, () => false);
    if (!exists) return candidate;
  }
}

async function gameFiles(dir, rel = '') {
  const files = [];
  for (const entry of await fsp.readdir(path.join(dir, rel), { withFileTypes: true })) {
    const childRel = rel ? `${rel}/${entry.name}` : entry.name;
    if (!isExportable(childRel)) continue;
    if (entry.isDirectory()) files.push(...(await gameFiles(dir, childRel)));
    else if (entry.isFile()) files.push(childRel);
  }
  return files;
}

const LICENSE_NAMES = {
  CC0: 'CC0', 'CC-BY-4.0': 'CC-BY 4.0', 'CC-BY-3.0': 'CC-BY 3.0', 'CC-BY-SA': 'CC-BY-SA', 'OGA-BY': 'OGA-BY', GPL: 'GPL', own: '', other: '',
};

/** Nội dung CREDITS.txt từ thông tin tác giả / giấy phép của các nhân vật đã nhập (null nếu không có). */
async function buildCredits(dir) {
  const lines = [];
  for (const rel of await gameFiles(dir)) {
    if (!rel.startsWith('assets/') || !(rel.endsWith('.sheet.json') || rel.endsWith('/credit.json'))) continue;
    let meta;
    try {
      meta = JSON.parse(await fsp.readFile(path.join(dir, rel), 'utf8'));
    } catch {
      continue;
    }
    const credit = meta.credit ?? {};
    if (credit.license === 'own' || (!credit.author && !credit.source && !credit.license)) continue;
    const parts = [`- ${meta.name ?? meta.image}`];
    if (credit.author) parts.push(`tác giả / by ${credit.author}`);
    const licenseName = LICENSE_NAMES[credit.license] ?? credit.license;
    if (licenseName) parts.push(`giấy phép / license ${licenseName}`);
    if (credit.source) parts.push(credit.source);
    const line = parts.join(' · ');
    if (!lines.includes(line)) lines.push(line);
  }
  if (!lines.length) return null;
  return `Tài nguyên của bên thứ ba / Third-party assets\n\n${lines.join('\n')}\n`;
}

export async function exportHtml5(id, outRoot, { asZip }) {
  const meta = await readMeta(id);
  const dir = projectDir(id);
  const slug = slugify(meta.name) || 'game';

  if (!asZip) {
    const target = await uniqueTarget(outRoot, `${slug}-html5`);
    await copyTree(dir, target, (rel) => isExportable(rel));
    const credits = await buildCredits(dir);
    if (credits) await fsp.writeFile(path.join(target, 'CREDITS.txt'), credits);
    return { kind: 'html5-folder', path: target, open: path.join(target, 'index.html') };
  }

  const entries = {};
  for (const rel of await gameFiles(dir)) entries[rel] = new Uint8Array(await fsp.readFile(path.join(dir, rel)));
  const credits = await buildCredits(dir);
  if (credits) entries['CREDITS.txt'] = new TextEncoder().encode(credits);
  const data = await new Promise((resolve, reject) => {
    zip(entries, { level: 6 }, (err, out) => (err ? reject(err) : resolve(out)));
  });
  const target = await uniqueTarget(outRoot, `${slug}-html5`, '.zip');
  await fsp.writeFile(target, data);
  return { kind: 'html5-zip', path: target, size: data.length };
}

export async function exportDesktop(id, outRoot) {
  const meta = await readMeta(id);
  const slug = slugify(meta.name) || 'game';
  const exeDir = path.dirname(process.execPath);
  const target = await uniqueTarget(outRoot, `${slug}-${process.platform}-${process.arch}`);
  let appDir;
  let executable;

  if (process.platform === 'darwin') {
    // macOS: runtime là một gói .app; phần của app nằm trong Contents/Resources.
    const bundle = path.resolve(exeDir, '..', '..');
    executable = path.join(target, `${slug}.app`);
    await fsp.mkdir(target, { recursive: true });
    await fsp.cp(bundle, executable, {
      recursive: true,
      verbatimSymlinks: true,
      filter: (src) => {
        const parts = path.relative(bundle, src).split(path.sep);
        return !(parts.length === 3 && parts[0] === 'Contents' && parts[1] === 'Resources' && STUDIO_RESOURCES.has(parts[2]));
      },
    });
    appDir = path.join(executable, 'Contents', 'Resources', 'app');
  } else {
    await fsp.cp(exeDir, target, {
      recursive: true,
      verbatimSymlinks: true,
      filter: (src) => {
        const parts = path.relative(exeDir, src).split(path.sep);
        return !(parts.length === 2 && parts[0] === 'resources' && STUDIO_RESOURCES.has(parts[1]));
      },
    });
    appDir = path.join(target, 'resources', 'app');
    executable = path.join(target, slug + (process.platform === 'win32' ? '.exe' : ''));
    await fsp.rename(path.join(target, path.basename(process.execPath)), executable);
  }

  await fsp.mkdir(appDir, { recursive: true });
  await fsp.copyFile(resourcePath('player', 'main.cjs'), path.join(appDir, 'main.cjs'));
  await fsp.writeFile(
    path.join(appDir, 'package.json'),
    JSON.stringify({ name: slug, productName: meta.name, version: '1.0.0', main: 'main.cjs' }, null, 2),
  );
  await copyTree(projectDir(id), path.join(appDir, 'game'), (rel) => isExportable(rel));
  const credits = await buildCredits(projectDir(id));
  if (credits) await fsp.writeFile(path.join(target, 'CREDITS.txt'), credits);
  return { kind: 'desktop', path: target, executable };
}
