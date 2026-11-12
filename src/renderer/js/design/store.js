// Kho dữ liệu của trình thiết kế: giữ nội dung game.json đang mở, lịch sử hoàn tác, tự động lưu.
// Mọi thay đổi (từ khung màn chơi, bảng thuộc tính, kho vật thể) đều đi qua đây.
import { PRESETS, newBehavior } from '/tg-runtime/catalog.js';
import { api, toast } from '../util.js';

const MAX_HISTORY = 150;
const SAVE_DELAY = 350;
const COALESCE_MS = 1200;

export const uid = (prefix = 'e') => `${prefix}-${Math.random().toString(36).slice(2, 8)}`;
const clone = (value) => JSON.parse(JSON.stringify(value));

export function getPath(obj, path) {
  return path.split('.').reduce((value, key) => (value == null ? undefined : value[key]), obj);
}
export function setPath(obj, path, value) {
  const keys = path.split('.');
  let target = obj;
  for (const key of keys.slice(0, -1)) target = target[key] ??= {};
  target[keys.at(-1)] = value;
}

function normalize(doc) {
  doc.format ??= 1;
  doc.type = doc.type === '3d' ? '3d' : '2d';
  doc.settings ??= {};
  const s = doc.settings;
  s.width ??= 960;
  s.height ??= 540;
  s.lives ??= 3;
  if (!Array.isArray(doc.scenes) || !doc.scenes.length) {
    doc.scenes = [{ id: 'scene-1', name: 'Màn 1', entities: [] }];
  }
  const ids = new Set();
  for (const scene of doc.scenes) {
    scene.id ||= uid('scene');
    scene.name ||= 'Màn chơi';
    if (!Array.isArray(scene.entities)) scene.entities = [];
    for (const e of scene.entities) {
      if (!e.id || ids.has(e.id)) e.id = uid();
      ids.add(e.id);
      e.name ||= 'Vật thể';
      e.look ??= { kind: 'shape', shape: doc.type === '3d' ? 'box' : 'rect', color: '#ffffff' };
      e.behaviors = Array.isArray(e.behaviors) ? e.behaviors.filter((b) => b && typeof b.type === 'string') : [];
      e.tags = Array.isArray(e.tags) ? e.tags.map(String) : [];
      e.body ??= 'none';
      const numeric = doc.type === '3d' ? ['x', 'y', 'z', 'width', 'height', 'depth'] : ['x', 'y', 'width', 'height'];
      const fallback = doc.type === '3d' ? 1 : 32;
      for (const key of numeric) if (typeof e[key] !== 'number' || !Number.isFinite(e[key])) e[key] = ['width', 'height', 'depth'].includes(key) ? fallback : 0;
    }
  }
  if (!doc.scenes.some((scene) => scene.id === s.startScene)) s.startScene = doc.scenes[0].id;
  return doc;
}

export function createStore() {
  const listeners = new Set();
  let projectId = null;
  let doc = null;
  let sceneId = null;
  let selectedId = null;
  let locked = false;
  let undoStack = [];
  let redoStack = [];
  let lastCoalesce = null;
  let gestureSnapshot = null;
  let saveTimer = null;
  let savedText = '';
  let savePromise = Promise.resolve();
  let assetVersion = 1;

  const emit = (event) => {
    for (const listener of listeners) listener(event);
  };
  const snapshot = () => JSON.stringify(doc);
  const serialize = () => `${JSON.stringify(doc, null, 2)}\n`;

  function pushUndo(text) {
    undoStack.push({ text, sceneId, selectedId });
    if (undoStack.length > MAX_HISTORY) undoStack.shift();
    redoStack = [];
  }

  function scheduleSave() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(save, SAVE_DELAY);
  }

  function save() {
    clearTimeout(saveTimer);
    saveTimer = null;
    if (!doc || !projectId) return savePromise;
    const text = serialize();
    if (text === savedText) return savePromise;
    const id = projectId;
    savePromise = savePromise
      .then(() => api.files.write(id, 'game.json', text))
      .then(() => {
        if (id === projectId) savedText = text;
        emit({ type: 'saved' });
      })
      .catch((err) => toast(`Không lưu được game.json: ${err.message}`, { bad: true }));
    return savePromise;
  }

  function ensureValidSelection() {
    if (!doc.scenes.some((s) => s.id === sceneId)) sceneId = doc.settings.startScene ?? doc.scenes[0].id;
    if (selectedId && !store.scene().entities.some((e) => e.id === selectedId)) selectedId = null;
  }

  const store = {
    on(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },

    /** Mở game.json của dự án. Trả về false nếu dự án không có (dự án chỉ có code). */
    async load(id) {
      await save();
      projectId = id;
      undoStack = [];
      redoStack = [];
      selectedId = null;
      lastCoalesce = null;
      let text;
      try {
        text = await api.files.read(id, 'game.json');
      } catch {
        doc = null;
        emit({ type: 'load' });
        return false;
      }
      try {
        doc = normalize(JSON.parse(text));
      } catch (err) {
        toast(`game.json bị lỗi cú pháp: ${err.message}. Hãy sửa trong tab Code hoặc nhờ Trợ lý AI.`, { bad: true, ms: 10000 });
        doc = null;
        emit({ type: 'load' });
        return false;
      }
      savedText = text;
      sceneId = doc.settings.startScene;
      emit({ type: 'load' });
      return true;
    },

    get doc() {
      return doc;
    },
    get dim() {
      return doc?.type ?? '2d';
    },
    get projectId() {
      return projectId;
    },
    get locked() {
      return locked;
    },
    get assetVersion() {
      return assetVersion;
    },
    bumpAssets() {
      assetVersion++;
      emit({ type: 'assets' });
    },
    scene() {
      return doc?.scenes.find((s) => s.id === sceneId) ?? doc?.scenes[0] ?? null;
    },
    entity(id) {
      return store.scene()?.entities.find((e) => e.id === id) ?? null;
    },
    selected() {
      return selectedId ? store.entity(selectedId) : null;
    },
    get selectedId() {
      return selectedId;
    },
    select(id) {
      if (id === selectedId) return;
      selectedId = id && store.entity(id) ? id : null;
      lastCoalesce = null;
      emit({ type: 'select' });
    },
    setScene(id) {
      if (!doc?.scenes.some((s) => s.id === id)) return;
      sceneId = id;
      selectedId = null;
      emit({ type: 'scene' });
    },
    setLocked(value) {
      locked = value;
      emit({ type: 'lock' });
    },

    /**
     * Thay đổi tài liệu. `coalesce`: các thay đổi liên tiếp cùng khoá được gộp thành một bước hoàn tác
     * (ví dụ gõ số vào ô). `structural`: thay đổi cấu trúc khiến bảng thuộc tính phải dựng lại.
     */
    mutate(fn, { coalesce = null, structural = true } = {}) {
      if (!doc || locked) return;
      const now = Date.now();
      const merge = coalesce && lastCoalesce && lastCoalesce.key === coalesce && now - lastCoalesce.at < COALESCE_MS;
      const before = snapshot();
      fn(doc);
      if (snapshot() === before) return;
      if (!merge) pushUndo(before);
      lastCoalesce = coalesce ? { key: coalesce, at: now } : null;
      ensureValidSelection();
      scheduleSave();
      emit({ type: 'change', structural });
    },

    /** Kéo thả trên khung màn chơi: thay đổi liên tục, chỉ tạo một bước hoàn tác khi thả chuột. */
    beginGesture() {
      if (!doc || locked) return false;
      gestureSnapshot = snapshot();
      return true;
    },
    live(fn) {
      if (!doc || gestureSnapshot === null) return;
      fn(doc);
      emit({ type: 'change', structural: false, live: true });
    },
    endGesture() {
      if (gestureSnapshot === null) return;
      if (snapshot() !== gestureSnapshot) {
        pushUndo(gestureSnapshot);
        lastCoalesce = null;
        scheduleSave();
        emit({ type: 'change', structural: false });
      }
      gestureSnapshot = null;
    },

    canUndo: () => undoStack.length > 0 && !locked,
    canRedo: () => redoStack.length > 0 && !locked,
    undo() {
      if (!store.canUndo()) return;
      const entry = undoStack.pop();
      redoStack.push({ text: snapshot(), sceneId, selectedId });
      doc = JSON.parse(entry.text);
      sceneId = entry.sceneId;
      selectedId = entry.selectedId;
      lastCoalesce = null;
      ensureValidSelection();
      scheduleSave();
      emit({ type: 'change', structural: true, history: true });
    },
    redo() {
      if (!store.canRedo()) return;
      const entry = redoStack.pop();
      undoStack.push({ text: snapshot(), sceneId, selectedId });
      doc = JSON.parse(entry.text);
      sceneId = entry.sceneId;
      selectedId = entry.selectedId;
      lastCoalesce = null;
      ensureValidSelection();
      scheduleSave();
      emit({ type: 'change', structural: true, history: true });
    },

    /** Lưu ngay (trước khi chơi thử, trước khi AI làm việc). */
    flush: () => save(),

    /** Đọc lại game.json sau khi AI (hoặc tab Code) sửa nó. Thay đổi đó có thể hoàn tác. */
    async reloadFromDisk() {
      if (!projectId) return;
      await save();
      let text;
      try {
        text = await api.files.read(projectId, 'game.json');
      } catch {
        return;
      }
      if (text === savedText && doc) return;
      let parsed;
      try {
        parsed = normalize(JSON.parse(text));
      } catch (err) {
        toast(`game.json vừa bị sửa thành nội dung lỗi (${err.message}). Trình thiết kế giữ bản trước đó.`, { bad: true, ms: 10000 });
        return;
      }
      if (doc) pushUndo(snapshot());
      doc = parsed;
      savedText = text;
      ensureValidSelection();
      emit({ type: 'change', structural: true, external: true });
    },

    // ---------- thao tác thường dùng ----------
    addFromPreset(presetKey, x, y, z = 0) {
      const preset = PRESETS.find((p) => p.key === presetKey);
      if (!preset) return null;
      return store.addEntity(clone(preset.entity), x, y, z);
    },
    addEntity(partial, x, y, z = 0) {
      if (!doc || locked) return null;
      const scene = store.scene();
      const id = uid();
      const names = new Set(scene.entities.map((e) => e.name));
      let name = partial.name || 'Vật thể';
      for (let n = 2; names.has(name); n++) name = `${partial.name || 'Vật thể'} ${n}`;
      const entity = {
        id,
        name,
        x: Math.round(x * 100) / 100,
        y: Math.round(y * 100) / 100,
        ...(doc.type === '3d' ? { z: Math.round(z * 100) / 100 } : {}),
        width: 32,
        height: 32,
        rotation: 0,
        body: 'none',
        tags: [],
        ...partial,
        behaviors: (partial.behaviors ?? []).map((behavior) => ({ ...newBehavior(behavior.type, doc.type), ...behavior })),
      };
      entity.id = id;
      entity.name = name;
      entity.x = Math.round(x * 100) / 100;
      entity.y = Math.round(y * 100) / 100;
      if (doc.type === '3d') entity.z = Math.round(z * 100) / 100;
      store.mutate((d) => {
        d.scenes.find((s) => s.id === scene.id).entities.push(entity);
      });
      selectedId = id;
      emit({ type: 'select' });
      return id;
    },
    deleteEntity(id) {
      const target = store.entity(id);
      if (!target) return;
      store.mutate(() => {
        const scene = store.scene();
        scene.entities = scene.entities.filter((e) => e.id !== id);
      });
    },
    duplicateEntity(id, offset = doc?.type === '3d' ? 1 : 24) {
      const source = store.entity(id);
      if (!source) return null;
      const copy = clone(source);
      delete copy.id;
      copy.name = source.name.replace(/\s\d+$/, '');
      return store.addEntity(copy, source.x + offset, source.y + (doc.type === '3d' ? 0 : offset), (source.z ?? 0) + (doc.type === '3d' ? offset : 0));
    },
    moveLayer(id, direction) {
      store.mutate(() => {
        const list = store.scene().entities;
        const index = list.findIndex((e) => e.id === id);
        if (index < 0) return;
        const [item] = list.splice(index, 1);
        const target = direction === 'top' ? list.length : direction === 'bottom' ? 0 : Math.max(0, Math.min(list.length, index + direction));
        list.splice(target, 0, item);
      });
    },
    addScene() {
      const id = uid('scene');
      store.mutate((d) => {
        const base = store.scene();
        d.scenes.push({
          id,
          name: `Màn ${d.scenes.length + 1}`,
          width: base?.width ?? d.settings.width,
          height: base?.height ?? d.settings.height,
          ...(d.type === '3d' ? {} : { gravity: base?.gravity ?? 1100 }),
          background: base?.background ?? '#0b1020',
          cameraFollow: 'auto',
          entities: [],
        });
      });
      store.setScene(id);
    },
    duplicateScene(id) {
      const source = doc?.scenes.find((s) => s.id === id);
      if (!source) return;
      const copy = clone(source);
      copy.id = uid('scene');
      copy.name = `${source.name} (bản sao)`;
      for (const e of copy.entities) e.id = uid();
      store.mutate((d) => d.scenes.splice(d.scenes.indexOf(d.scenes.find((s) => s.id === id)) + 1, 0, copy));
      store.setScene(copy.id);
    },
    deleteScene(id) {
      if (!doc || doc.scenes.length <= 1) return;
      store.mutate((d) => {
        d.scenes = d.scenes.filter((s) => s.id !== id);
        if (d.settings.startScene === id) d.settings.startScene = d.scenes[0].id;
      });
      store.setScene(doc.scenes[0].id);
    },

    /** Mô tả ngắn trạng thái trình thiết kế để gửi kèm tin nhắn cho Trợ lý AI. */
    describe() {
      if (!doc) return '';
      const scene = store.scene();
      const parts = [`The user is editing scene "${scene.name}" (id ${scene.id}) in the visual designer.`];
      const selected = store.selected();
      if (selected) parts.push(`Selected entity: "${selected.name}" (id ${selected.id}).`);
      return parts.join(' ');
    },
  };
  return store;
}
