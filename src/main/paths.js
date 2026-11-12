import { app } from 'electron';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

/** Thư mục gốc của mã nguồn app (chứa package.json). */
export const APP_ROOT = path.resolve(here, '..', '..');
export const RENDERER_DIR = path.join(APP_ROOT, 'src', 'renderer');

/** File tĩnh đi kèm app (engine, template, player). Khi đóng gói chúng nằm cạnh app.asar. */
export function resourcePath(...parts) {
  const base = app.isPackaged ? process.resourcesPath : path.join(APP_ROOT, 'resources');
  return path.join(base, ...parts);
}

/** Nơi chứa dự án game và bản build của người dùng. TG_STUDIO_DATA dùng cho kiểm thử tự động. */
export function workspaceRoot() {
  return process.env.TG_STUDIO_DATA || path.join(app.getPath('documents'), 'TG Studio');
}
export const projectsRoot = () => path.join(workspaceRoot(), 'projects');
export const buildsRoot = () => path.join(workspaceRoot(), 'builds');
/** Thư viện tài nguyên dùng chung cho mọi game (bộ tải từ Kaggle...). */
export const libraryRoot = () => path.join(workspaceRoot(), 'library');
