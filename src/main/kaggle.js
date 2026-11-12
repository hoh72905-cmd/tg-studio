// Thư viện tài nguyên dùng chung cho mọi game + tìm / tải bộ dữ liệu từ Kaggle.
// Không phụ thuộc Electron để scripts/fetch-library.mjs dùng lại được.
//
// Cấu trúc: <thư viện>/kaggle/<chủ>__<tên-bộ>/source.json + các ảnh giữ nguyên đường dẫn trong file zip.
import { unzip } from 'fflate';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { isInside, readJson, writeFileAtomic } from './util.js';

const API = 'https://www.kaggle.com/api/v1';
const IMAGE = /\.(png|jpe?g|gif|webp|bmp)$/i;
const TEXT_KEEP = /(^|\/)(readme|license|licence|credits?)[^/]*\.(txt|md)$/i;
const MAX_DOWNLOAD = 1024 * 1024 * 1024; // 1 GB
const MAX_FILES = 20000;
const REF = /^[a-z0-9][a-z0-9_-]*\/[a-z0-9][a-z0-9_.-]*$/i;

/** Bộ chọn sẵn: tài nguyên game thật sự, giấy phép cho phép dùng (có ghi công). */
export const CURATED = [
  {
    ref: 'volodymyrpivoshenko/pixel-characters-dataset',
    title: 'Pixel Characters - 912 nhân vật 4 hướng (64 px)',
    note: 'Mỗi nhân vật có 4 hướng nhìn, hợp với game nhìn từ trên xuống. Có cả thân người trơn để tự phối đồ.',
    license: 'CC BY-SA 3.0',
    layout: 'dir4',
  },
  {
    ref: 'ayhantasyurt/pixel-art-2dgame-charecter-sprites-idle',
    title: 'Pixel Art 2D Game Character Sprites - 7.596 nhân vật (128 px)',
    note: 'Chiến binh, kỵ sĩ, pháp sư… mỗi file một tư thế đứng. Bộ do người dùng Kaggle đăng; nên kiểm tra nguồn gốc trước khi bán game.',
    license: 'CC BY-SA 4.0',
    layout: 'single',
  },
];

// Từ khoá gợi ý bộ dữ liệu chứa nhân vật / tài sản của game thương mại (không dùng được dù nhãn giấy phép nói gì).
const IP_HINTS = /pok[eé]mon|nintendo|mario|zelda|minecraft|fortnite|sonic|duck[- ]?hunt|cryptopunk|disney|marvel|league of legends|valorant|genshin|hearthstone|counter[- ]?strike|cs:?go/i;

/** Phân loại giấy phép cho người dùng: ok (dùng tự do / ghi công), sa (ghi công + chia sẻ cùng giấy phép), nc (cấm thương mại), unknown. */
export function classifyLicense(name = '') {
  const n = name.toLowerCase();
  if (/non-?commercial|\bnc\b|no ?deriv|\bnd\b/.test(n)) return 'nc';
  if (/share-?alike|\bsa\b|gpl/.test(n)) return 'sa';
  if (/cc0|public domain|mit|apache|bsd|attribution|cc by|odbl|open database/.test(n)) return 'ok';
  return 'unknown';
}

export const datasetDirName = (ref) => ref.replace('/', '__');
const kaggleRoot = (libraryRoot) => path.join(libraryRoot, 'kaggle');

function authHeaders(credentials) {
  if (credentials?.token) return { Authorization: `Bearer ${credentials.token}` };
  if (credentials?.username && credentials?.key) {
    return { Authorization: `Basic ${Buffer.from(`${credentials.username}:${credentials.key}`).toString('base64')}` };
  }
  return {};
}

export async function searchDatasets(query, page = 1, credentials) {
  const url = `${API}/datasets/list?${new URLSearchParams({ search: String(query ?? '').slice(0, 100), page: String(Math.max(1, Math.min(50, page))) })}`;
  const response = await fetch(url, { headers: { ...authHeaders(credentials), 'User-Agent': 'TG-Studio' } });
  if (!response.ok) throw new Error(`Kaggle trả lỗi ${response.status}`);
  const items = await response.json();
  return items.map((x) => {
    const text = `${x.title ?? ''} ${x.subtitle ?? ''} ${x.ref}`;
    return {
      ref: x.ref,
      title: x.title ?? x.ref,
      subtitle: x.subtitle ?? '',
      owner: x.ownerName ?? x.ref.split('/')[0],
      license: x.licenseName ?? 'Unknown',
      licenseClass: classifyLicense(x.licenseName),
      ipWarning: IP_HINTS.test(text),
      bytes: x.totalBytes ?? 0,
      downloads: x.downloadCount ?? 0,
      url: x.url ?? `https://www.kaggle.com/datasets/${x.ref}`,
      updated: x.lastUpdated ?? null,
    };
  });
}

async function fetchMeta(ref, credentials) {
  const [owner, slug] = ref.split('/');
  try {
    const list = await searchDatasets(slug.replace(/-/g, ' '), 1, credentials);
    return list.find((x) => x.ref.toLowerCase() === ref.toLowerCase()) ?? { ref, title: slug, owner, license: 'Unknown', licenseClass: 'unknown', url: `https://www.kaggle.com/datasets/${ref}` };
  } catch {
    return { ref, title: slug, owner, license: 'Unknown', licenseClass: 'unknown', url: `https://www.kaggle.com/datasets/${ref}` };
  }
}

/** Tải file zip của bộ dữ liệu (bộ công khai tải được không cần đăng nhập; nếu Kaggle đòi thì dùng khoá). */
async function downloadZip(ref, credentials, onProgress, signal) {
  const url = `${API}/datasets/download/${ref}`;
  let response = await fetch(url, { headers: { 'User-Agent': 'TG-Studio' }, signal, redirect: 'follow' });
  if ((response.status === 401 || response.status === 403) && Object.keys(authHeaders(credentials)).length) {
    response = await fetch(url, { headers: { ...authHeaders(credentials), 'User-Agent': 'TG-Studio' }, signal, redirect: 'follow' });
  }
  if (response.status === 401 || response.status === 403) throw new Error('Kaggle yêu cầu đăng nhập cho bộ này. Hãy nhập khoá Kaggle trong Thư viện → Tìm trên Kaggle.');
  if (response.status === 404) throw new Error('Không tìm thấy bộ dữ liệu này trên Kaggle.');
  if (!response.ok) throw new Error(`Kaggle trả lỗi ${response.status}`);
  const total = Number(response.headers.get('content-length')) || 0;
  if (total > MAX_DOWNLOAD) throw new Error(`Bộ này quá lớn (${(total / 1e9).toFixed(1)} GB, giới hạn 1 GB).`);
  const chunks = [];
  let received = 0;
  for await (const chunk of response.body) {
    received += chunk.length;
    if (received > MAX_DOWNLOAD) throw new Error('Bộ này quá lớn (giới hạn 1 GB).');
    chunks.push(chunk);
    onProgress?.({ phase: 'download', received, total });
  }
  return Buffer.concat(chunks);
}

/** Tải một bộ về thư viện: chỉ giữ ảnh + README/LICENSE, ghi source.json để ghi công khi xuất game. */
export async function downloadDataset(libraryRoot, ref, { credentials, onProgress, signal, layout } = {}) {
  if (typeof ref !== 'string' || !REF.test(ref)) throw new Error('Mã bộ dữ liệu không hợp lệ (dạng chủ/tên-bộ)');
  const meta = await fetchMeta(ref, credentials);
  const zip = await downloadZip(ref, credentials, onProgress, signal);
  onProgress?.({ phase: 'extract' });
  let count = 0;
  const files = await new Promise((resolve, reject) => {
    unzip(new Uint8Array(zip.buffer, zip.byteOffset, zip.byteLength), {
      filter: (file) => {
        if (count >= MAX_FILES || file.name.endsWith('/')) return false;
        const keep = IMAGE.test(file.name) || TEXT_KEEP.test(file.name);
        if (keep) count++;
        return keep;
      },
    }, (err, out) => (err ? reject(err) : resolve(out)));
  });
  const dir = path.join(kaggleRoot(libraryRoot), datasetDirName(ref));
  const tmp = `${dir}.part`;
  await fsp.rm(tmp, { recursive: true, force: true });
  await fsp.mkdir(tmp, { recursive: true });
  let images = 0;
  let written = 0;
  const entries = Object.entries(files);
  for (const [name, data] of entries) {
    const clean = name.replace(/\\/g, '/').split('/').filter((part) => part && part !== '.' && part !== '..').join('/');
    if (!clean) continue;
    const target = path.join(tmp, clean);
    if (!isInside(tmp, target)) continue;
    await fsp.mkdir(path.dirname(target), { recursive: true });
    await fsp.writeFile(target, data);
    if (IMAGE.test(clean)) images++;
    if (++written % 500 === 0) onProgress?.({ phase: 'write', written, total: entries.length });
  }
  const curated = CURATED.find((c) => c.ref === ref);
  const source = {
    ref,
    title: curated?.title ?? meta.title,
    author: meta.owner,
    license: meta.license,
    licenseClass: classifyLicense(meta.license),
    url: meta.url,
    layout: layout ?? curated?.layout ?? 'single',
    images,
    downloadedAt: new Date().toISOString(),
  };
  await writeFileAtomic(path.join(tmp, 'source.json'), JSON.stringify(source, null, 2));
  await fsp.rm(dir, { recursive: true, force: true });
  await fsp.rename(tmp, dir);
  onProgress?.({ phase: 'done', images });
  return { id: datasetDirName(ref), ...source };
}

export async function listLibrary(libraryRoot) {
  const root = kaggleRoot(libraryRoot);
  let entries = [];
  try {
    entries = await fsp.readdir(root, { withFileTypes: true });
  } catch {
    return [];
  }
  const sets = [];
  for (const entry of entries) {
    if (!entry.isDirectory() || entry.name.endsWith('.part')) continue;
    const source = await readJson(path.join(root, entry.name, 'source.json'), null);
    if (source) sets.push({ id: entry.name, ...source });
  }
  return sets.sort((a, b) => a.title.localeCompare(b.title));
}

export function setDir(libraryRoot, id) {
  if (typeof id !== 'string' || !/^[a-z0-9][a-z0-9_.-]*__[a-z0-9][a-z0-9_.-]*$/i.test(id)) throw new Error('Bộ thư viện không hợp lệ');
  return path.join(kaggleRoot(libraryRoot), id);
}

const indexCache = new Map();
async function imageIndex(dir) {
  if (indexCache.has(dir)) return indexCache.get(dir);
  const list = [];
  async function walk(sub) {
    for (const entry of await fsp.readdir(path.join(dir, sub), { withFileTypes: true })) {
      const rel = sub ? `${sub}/${entry.name}` : entry.name;
      if (entry.isDirectory()) await walk(rel);
      else if (IMAGE.test(entry.name)) list.push(rel);
    }
  }
  await walk('');
  list.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  indexCache.set(dir, list);
  return list;
}

/**
 * Danh sách mục trong một bộ, theo trang. layout "dir4": mỗi mục là một nhân vật gồm 4 ảnh hướng
 * (thư mục 0..3, cùng tên file); "single": mỗi ảnh là một mục.
 */
export async function listItems(libraryRoot, id, { offset = 0, limit = 120, filter = '' } = {}) {
  const dir = setDir(libraryRoot, id);
  const source = await readJson(path.join(dir, 'source.json'), {});
  const images = await imageIndex(dir);
  let items;
  if (source.layout === 'dir4') {
    const byName = new Map();
    for (const rel of images) {
      const m = rel.match(/^(.*\/)?([0-3])\/([^/]+)$/);
      if (!m) continue;
      const key = `${m[1] ?? ''}${m[3]}`;
      const entry = byName.get(key) ?? { key, frames: [] };
      entry.frames[Number(m[2])] = rel;
      byName.set(key, entry);
    }
    items = [...byName.values()].filter((e) => e.frames.filter(Boolean).length === 4).map((e) => ({ key: e.key, thumb: e.frames[2], frames: e.frames }));
    items.sort((a, b) => a.key.localeCompare(b.key, undefined, { numeric: true }));
  } else {
    items = images.map((rel) => ({ key: rel, thumb: rel, frames: [rel] }));
  }
  const q = String(filter).trim().toLowerCase();
  if (q) items = items.filter((item) => item.key.toLowerCase().includes(q));
  return { total: items.length, layout: source.layout ?? 'single', items: items.slice(offset, offset + limit) };
}

/** Chép các ảnh đã chọn từ thư viện vào assets/library/<bộ>/ của dự án; ghi credit.json để ghi công. */
export async function importItems(libraryRoot, id, rels, projectAssetsDir) {
  const dir = setDir(libraryRoot, id);
  const source = await readJson(path.join(dir, 'source.json'), {});
  const targetDir = path.join(projectAssetsDir, 'library', id);
  const copied = [];
  for (const rel of rels.slice(0, 200)) {
    const from = path.join(dir, rel);
    if (!isInside(dir, from) || !IMAGE.test(rel)) continue;
    const flat = rel.replace(/[^a-zA-Z0-9._-]+/g, '_');
    const to = path.join(targetDir, flat);
    await fsp.mkdir(targetDir, { recursive: true });
    await fsp.copyFile(from, to);
    copied.push(`assets/library/${id}/${flat}`);
  }
  await writeFileAtomic(
    path.join(targetDir, 'credit.json'),
    JSON.stringify({ name: source.title, credit: { author: source.author ?? '', license: source.license ?? '', source: source.url ?? '' } }, null, 2),
  );
  return { paths: copied, credit: { author: source.author ?? '', license: source.license ?? '', source: source.url ?? '' }, layout: source.layout ?? 'single' };
}
