// Lưu các dự án game trong trình duyệt (localStorage), tự lưu khi sửa, nhập / xuất file .json.
import { TEMPLATES } from '../runtime/defaults.js';
import { normalizeProject } from '../runtime/project.js';

const INDEX_KEY = 'tg-web.projects';
const PROJECT_KEY = (id) => `tg-web.project.${id}`;
const listeners = new Set();
let current = null;
let saveTimer = null;

const uid = () => `p-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

function readIndex() {
  try {
    const list = JSON.parse(localStorage.getItem(INDEX_KEY) ?? '[]');
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}
function writeIndex(list) {
  try {
    localStorage.setItem(INDEX_KEY, JSON.stringify(list));
  } catch {
    // bộ nhớ đầy / bị chặn
  }
}

export const store = {
  on(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
  emit(reason) {
    for (const fn of listeners) fn(reason);
  },
  get project() {
    return current;
  },
  list: readIndex,

  open(id) {
    let data = null;
    try {
      data = JSON.parse(localStorage.getItem(PROJECT_KEY(id)) ?? 'null');
    } catch {
      data = null;
    }
    if (!data) return false;
    current = normalizeProject(data);
    current.id = id;
    localStorage.setItem('tg-web.last', id);
    this.emit('open');
    return true;
  },

  /** Tạo dự án mới từ game mẫu. */
  create(name = 'Game mới của tôi', genre = 'platformer') {
    const project = structuredClone(TEMPLATES[genre] ?? TEMPLATES.platformer);
    project.id = uid();
    project.name = name;
    this.adopt(project);
    return project.id;
  },

  /** Nhận một dự án (mới tạo / nhập từ file) và lưu nó. */
  adopt(data) {
    const project = normalizeProject(data);
    project.id = uid();
    current = project;
    this.saveNow();
    localStorage.setItem('tg-web.last', project.id);
    this.emit('open');
    return project.id;
  },

  duplicate() {
    const copy = structuredClone(current);
    copy.name = `${current.name} (bản sao)`;
    return this.adopt(copy);
  },

  remove(id) {
    localStorage.removeItem(PROJECT_KEY(id));
    localStorage.removeItem(`tg-web.save.${id}`);
    writeIndex(readIndex().filter((p) => p.id !== id));
  },

  /** Gọi sau mỗi thay đổi: lưu sau 400ms. */
  changed(reason = 'change') {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => this.saveNow(), 400);
    this.emit(reason);
  },

  saveNow() {
    clearTimeout(saveTimer);
    if (!current) return;
    try {
      localStorage.setItem(PROJECT_KEY(current.id), JSON.stringify(current));
      const list = readIndex().filter((p) => p.id !== current.id);
      list.unshift({ id: current.id, name: current.name, updated: Date.now() });
      writeIndex(list);
      this.emit('saved');
    } catch (err) {
      alert(`Không lưu được dự án (bộ nhớ trình duyệt đầy?): ${err.message}`);
    }
  },

  /** Mở dự án gần nhất, hoặc tạo dự án từ game mẫu nếu chưa có. */
  boot() {
    const last = localStorage.getItem('tg-web.last');
    if (last && this.open(last)) return;
    const first = readIndex()[0];
    if (first && this.open(first.id)) return;
    this.create('Mê Cung Hiệp Sĩ (mẫu nhìn từ trên)', 'topdown');
    this.create('Hầm Ngục Tro Tàn (mẫu màn hình ngang)', 'platformer');
  },
};

export function download(filename, data, type = 'application/octet-stream') {
  const blob = data instanceof Blob ? data : new Blob([data], { type });
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: filename });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
