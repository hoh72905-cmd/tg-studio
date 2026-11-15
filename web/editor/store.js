// Lưu các dự án game trong trình duyệt. Nội dung dự án (kể cả hình / âm thanh nhập vào) nằm trong IndexedDB
// (chứa được hàng trăm MB); danh sách dự án nằm trong localStorage. Tự lưu khi sửa, nhập / xuất file .json.
import { TEMPLATES } from '../runtime/defaults.js';
import { templateById } from '../runtime/templates.js';
import { normalizeProject } from '../runtime/project.js';

const INDEX_KEY = 'tg-web.projects';
const OLD_PROJECT_KEY = (id) => `tg-web.project.${id}`; // bản cũ lưu trong localStorage
const listeners = new Set();
const cache = new Map(); // id -> dự án (đã đọc từ IndexedDB khi khởi động)
let current = null;
let saveTimer = null;
// lịch sử hoàn tác: ảnh chụp JSON của dự án trước mỗi nhóm thay đổi
const history = { past: [], future: [], last: null, lastPush: 0 };
const HISTORY_MAX = 80;
function resetHistory() {
  history.past = [];
  history.future = [];
  history.last = current ? JSON.stringify(current) : null;
}

const uid = () => `p-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

// ---------------------------------------------------------------- IndexedDB tối giản
let dbPromise = null;
function db() {
  dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open('tg-web', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('projects');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}
async function tx(mode, fn) {
  const d = await db();
  return new Promise((resolve, reject) => {
    const t = d.transaction('projects', mode);
    const out = fn(t.objectStore('projects'));
    t.oncomplete = () => resolve(out?.result);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  });
}
const idbPut = (id, value) => tx('readwrite', (s) => s.put(value, id));
const idbDelete = (id) => tx('readwrite', (s) => s.delete(id));
const idbGet = (id) => tx('readonly', (s) => s.get(id));
async function idbAll() {
  const d = await db();
  return new Promise((resolve, reject) => {
    const out = new Map();
    const req = d.transaction('projects').objectStore('projects').openCursor();
    req.onsuccess = () => {
      const cursor = req.result;
      if (!cursor) return resolve(out);
      out.set(cursor.key, cursor.value);
      cursor.continue();
    };
    req.onerror = () => reject(req.error);
  });
}

function readIndex() {
  try {
    const list = JSON.parse(localStorage.getItem(INDEX_KEY) ?? '[]');
    return Array.isArray(list) ? list.filter((p) => p && p.id) : [];
  } catch {
    return [];
  }
}
function writeIndex(list) {
  try {
    localStorage.setItem(INDEX_KEY, JSON.stringify(list));
  } catch {
    // bộ nhớ bị chặn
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
  /** Danh sách dự án (mới sửa trước), kèm thể loại. */
  list() {
    return readIndex().filter((p) => cache.has(p.id)).map((p) => ({ ...p, genre: cache.get(p.id).genre }));
  },

  open(id) {
    const data = cache.get(id);
    if (!data) return false;
    current = normalizeProject(data);
    current.id = id;
    resetHistory();
    localStorage.setItem('tg-web.last', id);
    this.emit('open');
    return true;
  },

  /** Tạo dự án mới từ một mẫu (mã mẫu trong templates.js, hoặc tên thể loại = game mẫu của thể loại đó). */
  create(name = 'Game mới của tôi', templateId = 'platformer') {
    const template = templateById(templateId);
    const project = template ? template.build() : structuredClone(TEMPLATES[templateId] ?? TEMPLATES.platformer);
    project.name = name;
    return this.adopt(project);
  },

  /** Nhận một dự án (mới tạo / nhập từ file) và lưu nó. */
  adopt(data) {
    const project = normalizeProject(data);
    project.id = uid();
    current = project;
    resetHistory();
    this.saveNow();
    localStorage.setItem('tg-web.last', project.id);
    this.emit('open');
    return project.id;
  },

  /** Lưu một dự án giữ nguyên mã (tải từ Google Drive về). Không đổi dự án đang mở, trừ khi chính là nó. */
  put(data) {
    if (!data?.id || !/^[\w-]{1,64}$/.test(data.id)) return false;
    const project = normalizeProject(data);
    project.id = data.id;
    cache.set(project.id, structuredClone(project));
    const list = readIndex().filter((p) => p.id !== project.id);
    list.push({ id: project.id, name: project.name, updated: Date.now() });
    writeIndex(list);
    idbPut(project.id, structuredClone(project)).catch(() => {});
    if (current?.id === project.id) {
      current = project;
      resetHistory();
      this.emit('open');
    }
    return true;
  },
  /** Dữ liệu của mọi dự án (để đưa lên Google Drive). */
  all() {
    return readIndex().filter((p) => cache.has(p.id)).map((p) => cache.get(p.id));
  },

  duplicate() {
    const copy = structuredClone(current);
    copy.name = `${current.name} (bản sao)`;
    return this.adopt(copy);
  },

  remove(id) {
    cache.delete(id);
    idbDelete(id).catch(() => {});
    localStorage.removeItem(`tg-web.save.${id}`);
    writeIndex(readIndex().filter((p) => p.id !== id));
  },

  /** Gọi sau mỗi thay đổi: lưu sau 400ms. */
  changed(reason = 'change') {
    // gộp các thay đổi liên tiếp (gõ chữ, kéo thanh trượt) thành một bước hoàn tác
    const now = Date.now();
    if (history.last && now - history.lastPush > 700) {
      history.past.push(history.last);
      if (history.past.length > HISTORY_MAX) history.past.shift();
      history.future = [];
    }
    history.lastPush = now;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => this.saveNow(), 400);
    this.emit(reason);
  },

  saveNow() {
    clearTimeout(saveTimer);
    if (!current) return Promise.resolve();
    const snapshot = structuredClone(current);
    history.last = JSON.stringify(current);
    cache.set(current.id, snapshot);
    const list = readIndex().filter((p) => p.id !== current.id);
    list.unshift({ id: current.id, name: current.name, updated: Date.now() });
    writeIndex(list);
    return idbPut(current.id, snapshot).then(
      () => this.emit('saved'),
      (err) => alert(`Không lưu được dự án (bộ nhớ trình duyệt đầy?): ${err?.message ?? err}`),
    );
  },

  get canUndo() {
    return history.past.length > 0;
  },
  get canRedo() {
    return history.future.length > 0;
  },
  /** Thay toàn bộ dự án đang mở (ví dụ đổi góc nhìn), giữ mã dự án, hoàn tác được. */
  replace(data) {
    clearTimeout(saveTimer);
    history.past.push(JSON.stringify(current));
    history.future = [];
    const id = current.id;
    current = normalizeProject(data);
    current.id = id;
    history.lastPush = 0;
    this.saveNow();
    this.emit('history');
  },

  /** Hoàn tác / làm lại thay đổi gần nhất của dự án (mọi tab). */
  undo(redo = false) {
    const from = redo ? history.future : history.past;
    const to = redo ? history.past : history.future;
    if (!from.length) return false;
    clearTimeout(saveTimer);
    to.push(JSON.stringify(current));
    const id = current.id;
    current = normalizeProject(JSON.parse(from.pop()));
    current.id = id;
    history.lastPush = 0;
    this.saveNow();
    this.emit('history');
    return true;
  },

  /** Xem dữ liệu một dự án (không mở). */
  peek: (id) => (current?.id === id ? current : cache.get(id) ?? null),
  /** Đổi tên dự án bất kỳ. */
  rename(id, name) {
    if (current?.id === id) {
      current.name = name;
      return this.saveNow();
    }
    const data = cache.get(id);
    if (!data) return Promise.resolve();
    data.name = name;
    writeIndex(readIndex().map((p) => (p.id === id ? { ...p, name } : p)));
    return idbPut(id, data);
  },

  /** Đọc bản đã lưu trong IndexedDB (để kiểm tra). */
  readSaved: (id) => idbGet(id),

  /** Mở dự án gần nhất, hoặc tạo hai game mẫu nếu chưa có. Lần đầu: chuyển dự án cũ từ localStorage sang. */
  async boot() {
    try {
      for (const [id, value] of await idbAll()) cache.set(id, value);
    } catch (err) {
      console.error('IndexedDB không dùng được', err);
    }
    for (const entry of readIndex()) {
      if (cache.has(entry.id)) continue;
      try {
        const old = JSON.parse(localStorage.getItem(OLD_PROJECT_KEY(entry.id)) ?? 'null');
        if (!old) continue;
        cache.set(entry.id, old);
        await idbPut(entry.id, old);
        localStorage.removeItem(OLD_PROJECT_KEY(entry.id));
      } catch {
        // bỏ qua dự án hỏng
      }
    }
    navigator.storage?.persist?.().catch(() => {});
    if (this.reopen()) return;
    this.create('Mê Cung Hiệp Sĩ (mẫu nhìn từ trên)', 'topdown');
    this.create('Hầm Ngục Tro Tàn (mẫu màn hình ngang)', 'platformer');
  },

  /** Mở lại dự án gần nhất còn tồn tại. */
  reopen() {
    const last = localStorage.getItem('tg-web.last');
    if (last && this.open(last)) return true;
    const first = this.list()[0];
    return Boolean(first && this.open(first.id));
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
