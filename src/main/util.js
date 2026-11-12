import fsp from 'node:fs/promises';
import path from 'node:path';

/** true nếu `target` nằm bên trong `root` (so sánh đường dẫn, chưa xét symlink). */
export function isInside(root, target) {
  const rel = path.relative(root, target);
  return rel !== '' && rel !== '..' && !rel.startsWith('..' + path.sep) && !path.isAbsolute(rel);
}

/** "Bắn Máy Bay!" -> "ban-may-bay" */
export function slugify(name) {
  return String(name)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
}

export function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

/** Ghi file an toàn: ghi ra file tạm rồi đổi tên, tránh hỏng file khi app bị tắt giữa chừng. */
export async function writeFileAtomic(file, data) {
  await fsp.mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  await fsp.writeFile(tmp, data);
  await fsp.rename(tmp, file);
}

export async function readJson(file, fallback) {
  try {
    return JSON.parse(await fsp.readFile(file, 'utf8'));
  } catch (err) {
    if (err.code === 'ENOENT' || err instanceof SyntaxError) return fallback;
    throw err;
  }
}

/** Chép file hoặc cả cây thư mục. `keep(relativePath, isDirectory)` trả về false để bỏ qua. */
export async function copyTree(src, dest, keep = () => true, rel = '') {
  const stat = await fsp.stat(src);
  if (!stat.isDirectory()) {
    await fsp.mkdir(path.dirname(dest), { recursive: true });
    await fsp.copyFile(src, dest);
    return;
  }
  await fsp.mkdir(dest, { recursive: true });
  for (const entry of await fsp.readdir(src, { withFileTypes: true })) {
    const childRel = rel ? `${rel}/${entry.name}` : entry.name;
    if (!entry.isDirectory() && !entry.isFile()) continue;
    if (!keep(childRel, entry.isDirectory())) continue;
    await copyTree(path.join(src, entry.name), path.join(dest, entry.name), keep, childRel);
  }
}
