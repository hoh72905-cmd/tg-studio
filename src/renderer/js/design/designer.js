// Trình thiết kế kéo thả: ghép kho vật thể, khung màn chơi, bảng thuộc tính và trình vẽ nhân vật.
import { $, api, attempt, h, toast } from '../util.js';
import { createCanvas2D } from './canvas2d.js';
import { createInspector } from './inspector.js';
import { createPalette, scanAssets } from './palette.js';
import { createLibraryUI } from './library-ui.js';
import { composeAndSave, createSheetImporter } from './sheet-importer.js';
import { createSpriteEditor } from './sprite-editor.js';
import { createStore } from './store.js';

const PREFS_KEY = 'tg.designPrefs';

function loadPrefs() {
  const defaults = { '2d': { grid: 32, snap: true, showGrid: true }, '3d': { grid: 1, snap: true, showGrid: true } };
  try {
    const stored = JSON.parse(localStorage.getItem(PREFS_KEY) ?? '{}');
    return { '2d': { ...defaults['2d'], ...stored['2d'] }, '3d': { ...defaults['3d'], ...stored['3d'] } };
  } catch {
    return defaults;
  }
}

const isEditable = (el) => el && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName));

export function initDesigner({ getPreviewUrl, isActive, onAskAI, onImport }) {
  const store = createStore();
  const allPrefs = loadPrefs();
  const viewport = $('#design-viewport');
  const empty = $('#design-empty');
  const lockOverlay = $('#design-lock');
  const zoomLabel = $('#design-zoom');
  const spriteEditor = createSpriteEditor();
  const sheetImporter = createSheetImporter();
  let assets = { images: [], sprites: [], sounds: [], models: [] };
  let view = null;
  let viewDim = null;
  let needsFit = true;
  let clipboard = null;

  const prefs = () => allPrefs[store.dim];
  const savePrefs = () => {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(allPrefs));
    } catch {
      // không lưu được tuỳ chọn - không sao
    }
  };
  const assetUrl = (path) => `${getPreviewUrl()}${path.split('/').map(encodeURIComponent).join('/')}?v=${store.assetVersion}`;

  async function refreshAssets() {
    if (!store.projectId) return;
    assets = (await attempt(() => scanAssets(api, store.projectId))) ?? assets;
    store.bumpAssets();
    view?.clearImages?.();
  }

  const existingPaths = () => new Set([...assets.images, ...assets.sprites, ...assets.sounds, ...assets.models].map((a) => a.path));

  /** Lưu xong một nhân vật (vẽ hoặc nhập): cập nhật mọi vật thể dùng nó; gắn cho vật thể / thêm vào màn. */
  async function applySprite(saved, { entityId = null, addToScene = false } = {}) {
    await refreshAssets();
    const look = { kind: 'sprite', asset: saved.path, frameWidth: saved.frameWidth, frameHeight: saved.frameHeight, frames: saved.frames, startFrame: saved.startFrame ?? 0, fps: saved.fps, ...(saved.directions ? { directions: saved.directions } : {}) };
    store.mutate((doc) => {
      for (const scene of doc.scenes) {
        for (const e of scene.entities) {
          if (e.look?.kind === 'sprite' && e.look.asset === saved.path) e.look = { ...e.look, ...look };
          if (e.id === entityId) {
            e.look = { ...look, animate: e.look?.animate ?? 'moving' };
            e.width = Math.round((e.height * saved.frameWidth) / saved.frameHeight);
          }
        }
      }
    });
    if (addToScene) {
      const center = view?.center() ?? { x: 100, y: 100 };
      const k = Math.max(1, Math.round(64 / Math.max(saved.frameWidth, saved.frameHeight)));
      store.addEntity({ name: saved.name, width: saved.frameWidth * k, height: saved.frameHeight * k, look: { ...look, animate: 'moving' }, body: 'none' }, center.x, center.y);
      toast('Đã thêm nhân vật vào màn chơi. Thêm hành vi ở bảng bên phải để nó cử động (ví dụ “Đi & nhảy”).', { ms: 7000 });
    }
  }

  async function editSprite(path, entityId) {
    if (store.locked) return;
    await store.flush();
    const asset = path ? assets.sprites.find((s) => s.path === path) : null;
    const saved = asset?.kind === 'sheet'
      ? await sheetImporter.open({ projectId: store.projectId, assetUrl, editPath: path, existing: existingPaths() })
      : await spriteEditor.open({ projectId: store.projectId, path, existing: existingPaths() });
    if (saved) await applySprite(saved, { entityId, addToScene: !path && !entityId });
  }

  async function importSheet() {
    if (store.locked) return;
    await store.flush();
    const imported = await onImport();
    if (!imported?.length) return;
    await refreshAssets();
    const saved = await sheetImporter.open({ projectId: store.projectId, assetUrl, images: imported, existing: existingPaths() });
    if (saved) await applySprite(saved, { entityId: store.selected()?.look?.kind === 'sprite' && !store.selected().look.asset ? store.selectedId : null, addToScene: true });
    else await refreshAssets();
  }

  // ---------- thư viện tài nguyên ----------
  /** Đặt các vật thể mới thành một hàng quanh giữa khung nhìn. */
  function placeRow(count, spacing) {
    const center = view?.center() ?? { x: 100, y: 100 };
    return Array.from({ length: count }, (_, i) => ({ x: center.x + (i - (count - 1) / 2) * spacing, y: center.y }));
  }
  const library = createLibraryUI({
    getProjectId: () => store.projectId,
    assetUrl,
    async onUseSingle(paths) {
      await refreshAssets();
      const spots = placeRow(paths.length, 80);
      for (const [i, p] of paths.entries()) {
        const img = await new Promise((resolve) => {
          const probe = new Image();
          probe.onload = () => resolve(probe);
          probe.onerror = () => resolve(null);
          probe.src = assetUrl(p);
        });
        const w = img?.naturalWidth || 64;
        const hgt = img?.naturalHeight || 64;
        const k = Math.min(1, 96 / Math.max(w, hgt));
        store.addEntity({ name: p.split('/').pop().replace(/\.[^.]+$/, '').slice(0, 24), width: Math.round(w * k), height: Math.round(hgt * k), look: { kind: 'image', asset: p }, body: 'none' }, spots[i].x, spots[i].y);
      }
      toast(`Đã thêm ${paths.length} ảnh vào màn chơi.`);
    },
    async onUseDirectional(characters, credit) {
      const existing = existingPaths();
      const spots = placeRow(characters.length, 90);
      for (const [i, c] of characters.entries()) {
        const saved = await composeAndSave({ projectId: store.projectId, assetUrl, paths: c.paths, name: c.name, credit, directions: { up: 0, left: 1, down: 2, right: 3 }, existing });
        store.addEntity({
          name: c.name,
          width: saved.frameWidth,
          height: saved.frameHeight,
          look: { kind: 'sprite', asset: saved.path, frameWidth: saved.frameWidth, frameHeight: saved.frameHeight, frames: 1, startFrame: saved.startFrame, fps: 8, directions: saved.directions },
          body: 'none',
        }, spots[i].x, spots[i].y);
      }
      await refreshAssets();
      toast(`Đã thêm ${characters.length} nhân vật 4 hướng. Thêm hành vi “Đi 8 hướng” để điều khiển - nhân vật tự quay mặt theo hướng đi.`, { ms: 8000 });
    },
    async onCompose(paths, credit) {
      await refreshAssets();
      const saved = await sheetImporter.open({ projectId: store.projectId, assetUrl, images: paths, existing: existingPaths(), credit });
      if (saved) await applySprite(saved, { addToScene: true });
      else await refreshAssets();
    },
  });

  const actions = {
    editSprite,
    importSheet,
    openLibrary: () => library.open(),
    askAI: onAskAI,
    importAssets: async () => {
      const imported = await onImport();
      if (imported?.length) await refreshAssets();
    },
  };

  const palette = createPalette({ host: $('#design-palette'), store, getView: () => view, getAssets: () => assets, assetUrl, actions, openExternal: (url) => attempt(() => api.app.openExternal(url)) });
  createInspector({ host: $('#design-inspector'), store, getAssets: () => assets, actions });

  async function buildView() {
    if (view && viewDim === store.dim) return;
    viewport.querySelector('.design-canvas')?.remove();
    view?.dispose?.();
    viewDim = store.dim;
    if (store.dim === '3d') {
      const { createCanvas3D } = await import('./canvas3d.js');
      view = createCanvas3D({ host: viewport, store, assetUrl, prefs: prefs() });
    } else {
      view = createCanvas2D({ host: viewport, store, assetUrl, prefs: prefs() });
    }
    view.onZoom?.((z) => (zoomLabel.textContent = `${Math.round(z * 100)}%`));
    syncToolbar();
  }

  function syncToolbar() {
    const p = prefs();
    $('#design-grid-toggle').checked = p.showGrid;
    $('#design-snap-toggle').checked = p.snap;
    const gridSelect = $('#design-grid-size');
    const options = store.dim === '3d' ? [0.25, 0.5, 1, 2] : [8, 16, 32, 64];
    gridSelect.replaceChildren(...options.map((v) => h('option', { value: v }, store.dim === '3d' ? `${v} m` : `${v} px`)));
    gridSelect.value = String(p.grid);
    zoomLabel.hidden = store.dim === '3d';
    $('#design-zoom-in').hidden = $('#design-zoom-out').hidden = store.dim === '3d';
    $('#design-mode-3d').hidden = store.dim !== '3d';
  }

  $('#design-grid-toggle').addEventListener('change', (e) => {
    prefs().showGrid = e.target.checked;
    savePrefs();
    view?.redraw();
  });
  $('#design-snap-toggle').addEventListener('change', (e) => {
    prefs().snap = e.target.checked;
    savePrefs();
  });
  $('#design-grid-size').addEventListener('change', (e) => {
    prefs().grid = Number(e.target.value);
    savePrefs();
    view?.redraw();
  });
  $('#design-fit').addEventListener('click', () => view?.fit());
  $('#design-zoom-in').addEventListener('click', () => view?.setZoom?.(view.zoom * 1.25));
  $('#design-zoom-out').addEventListener('click', () => view?.setZoom?.(view.zoom / 1.25));
  for (const button of document.querySelectorAll('#design-mode-3d [data-mode]')) {
    button.addEventListener('click', () => view?.setMode?.(button.dataset.mode));
  }

  const undoBtn = $('#btn-undo');
  const redoBtn = $('#btn-redo');
  undoBtn.addEventListener('click', () => store.undo());
  redoBtn.addEventListener('click', () => store.redo());

  store.on((event) => {
    undoBtn.disabled = !store.canUndo();
    redoBtn.disabled = !store.canRedo();
    if (event.type === 'lock') lockOverlay.hidden = !store.locked;
    if (event.type === 'scene') needsFit = true;
    if (['change', 'select', 'scene', 'load', 'assets', 'lock'].includes(event.type)) {
      view?.redraw();
      if (event.type === 'scene' && isActive()) {
        needsFit = false;
        requestAnimationFrame(() => view?.fit());
      }
    }
  });

  // ---------- phím tắt ----------
  window.addEventListener('keydown', (event) => {
    if (!isActive() || !store.doc || document.querySelector('dialog[open]') || isEditable(event.target)) return;
    const ctrl = event.ctrlKey || event.metaKey;
    const key = event.key.toLowerCase();
    const selected = store.selected();
    if (ctrl && key === 'z') {
      event.preventDefault();
      if (event.shiftKey) store.redo();
      else store.undo();
    } else if (ctrl && key === 'y') {
      event.preventDefault();
      store.redo();
    } else if (ctrl && key === 'd' && selected) {
      event.preventDefault();
      store.duplicateEntity(selected.id);
    } else if (ctrl && key === 'c' && selected) {
      clipboard = JSON.parse(JSON.stringify(selected));
    } else if (ctrl && key === 'v' && clipboard) {
      event.preventDefault();
      const center = view?.center() ?? { x: clipboard.x, y: clipboard.y };
      const copy = JSON.parse(JSON.stringify(clipboard));
      delete copy.id;
      store.addEntity(copy, center.x, center.y, center.z ?? clipboard.z ?? 0);
    } else if ((event.key === 'Delete' || event.key === 'Backspace') && selected) {
      event.preventDefault();
      store.deleteEntity(selected.id);
    } else if (event.key === 'Escape') {
      store.select(null);
    } else if (key === 'f' && !ctrl) {
      if (selected) view?.focusEntity(selected);
      else view?.fit();
    } else if (selected && !selected.locked && event.key.startsWith('Arrow')) {
      event.preventDefault();
      const step = event.shiftKey ? prefs().grid : store.dim === '3d' ? 0.1 : 1;
      const dx = event.key === 'ArrowLeft' ? -step : event.key === 'ArrowRight' ? step : 0;
      const dy = event.key === 'ArrowUp' ? -step : event.key === 'ArrowDown' ? step : 0;
      store.mutate(() => {
        const e = store.selected();
        e.x = Math.round((e.x + dx) * 100) / 100;
        if (store.dim === '3d') e.z = Math.round(((e.z ?? 0) + dy) * 100) / 100;
        else e.y = Math.round((e.y + dy) * 100) / 100;
      }, { coalesce: `${selected.id}:nudge`, structural: false });
    } else if (store.dim === '3d' && !ctrl && ['w', 'e', 'r'].includes(key)) {
      view?.setMode?.({ w: 'translate', e: 'rotate', r: 'scale' }[key]);
    }
  });

  return {
    store,
    get assets() {
      return assets;
    },
    /** Mở dự án. Trả về true nếu là dự án kéo thả (có game.json). */
    async open(projectId) {
      const visual = await store.load(projectId);
      empty.hidden = visual;
      viewport.hidden = !visual;
      $('#design-palette').hidden = !visual;
      $('#design-inspector').hidden = !visual;
      if (!visual) return false;
      await buildView();
      syncToolbar();
      needsFit = true;
      await refreshAssets();
      palette.render();
      return true;
    },
    /** Gọi khi tab Thiết kế hiện ra. */
    async shown() {
      if (!store.doc) return;
      await store.reloadFromDisk();
      view?.redraw();
      if (needsFit) {
        needsFit = false;
        requestAnimationFrame(() => view?.fit());
      }
    },
    flush: () => store.flush(),
    refreshAssets,
    lock(value) {
      if (store.doc) store.setLocked(value);
    },
    async afterExternalChange() {
      if (!store.doc) return;
      await store.reloadFromDisk();
      await refreshAssets();
    },
    describe: () => store.describe(),
  };
}
