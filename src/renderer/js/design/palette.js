// Cột bên trái trình thiết kế: kho vật thể mẫu (kéo thả vào màn chơi), ảnh / nhân vật / model của người dùng,
// danh sách màn chơi và danh sách vật thể trong màn.
import { BEHAVIORS, PRESETS } from '/tg-runtime/catalog.js';
import { h } from '../util.js';
import { drawPreview } from './draw2d.js';

const IMAGE_EXT = /\.(png|jpe?g|webp|gif|svg|avif|bmp)$/i;
const SOUND_EXT = /\.(mp3|ogg|wav|m4a|flac)$/i;
const MODEL_EXT = /\.(glb|gltf)$/i;

/** Phân loại file trong assets/ thành ảnh, nhân vật tự vẽ, âm thanh, model. */
export async function scanAssets(api, projectId) {
  const files = await api.files.list(projectId);
  const assets = { images: [], sprites: [], sounds: [], models: [] };
  const claimed = new Set();
  const dirOf = (p) => p.slice(0, p.lastIndexOf('/') + 1);
  // Nhân vật vẽ trong trình vẽ pixel: x.png + x.sprite.json
  for (const file of files.filter((f) => f.path.startsWith('assets/') && f.path.endsWith('.sprite.json'))) {
    const image = file.path.replace(/\.sprite\.json$/, '.png');
    if (!files.some((f) => f.path === image)) continue;
    try {
      const meta = JSON.parse(await api.files.read(projectId, file.path));
      assets.sprites.push({ kind: 'pixel', path: image, name: meta.name || image.split('/').pop().replace(/\.png$/, ''), frameWidth: meta.width, frameHeight: meta.height, frames: meta.frames?.length ?? 1, startFrame: 0, fps: meta.fps ?? 8 });
      claimed.add(image);
    } catch {
      // file hỏng - coi như ảnh thường
    }
  }
  // Spritesheet nhập từ ngoài: ảnh + x.sheet.json
  for (const file of files.filter((f) => f.path.startsWith('assets/') && f.path.endsWith('.sheet.json'))) {
    try {
      const meta = JSON.parse(await api.files.read(projectId, file.path));
      const image = dirOf(file.path) + meta.image;
      if (!files.some((f) => f.path === image)) continue;
      assets.sprites.push({ kind: 'sheet', path: image, name: meta.name || meta.image, frameWidth: meta.frameWidth, frameHeight: meta.frameHeight, frames: meta.frames ?? 1, startFrame: meta.startFrame ?? 0, fps: meta.fps ?? 8, directions: meta.directions, credit: meta.credit });
      claimed.add(image);
    } catch {
      // bỏ qua
    }
  }
  for (const file of files) {
    if (!file.path.startsWith('assets/') || claimed.has(file.path)) continue;
    if (IMAGE_EXT.test(file.path)) assets.images.push({ path: file.path });
    else if (SOUND_EXT.test(file.path)) assets.sounds.push({ path: file.path });
    else if (MODEL_EXT.test(file.path)) assets.models.push({ path: file.path });
  }
  return assets;
}

/** Ô xem trước khung đầu tiên của một nhân vật (spritesheet có thể rất dài). */
function spriteThumb(url, sprite) {
  const canvas = h('canvas', { width: 40, height: 40 });
  const img = new Image();
  img.onload = () => {
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    const cols = Math.max(1, Math.floor(img.naturalWidth / sprite.frameWidth));
    const index = sprite.startFrame ?? 0;
    const k = Math.min(40 / sprite.frameWidth, 40 / sprite.frameHeight);
    const w = sprite.frameWidth * k;
    const hgt = sprite.frameHeight * k;
    ctx.drawImage(img, (index % cols) * sprite.frameWidth, Math.floor(index / cols) * sprite.frameHeight, sprite.frameWidth, sprite.frameHeight, (40 - w) / 2, (40 - hgt) / 2, w, hgt);
  };
  img.src = url;
  return canvas;
}

export const RESOURCE_SITES = [
  { label: 'OpenGameArt', url: 'https://opengameart.org/art-search-advanced?field_art_type_tid%5B%5D=9', note: 'Rất nhiều nhân vật, ô nền 2D. Xem giấy phép từng bộ.' },
  { label: 'Kenney', url: 'https://kenney.nl/assets', note: 'Bộ tài nguyên đẹp, giấy phép CC0 (dùng tự do).' },
  { label: 'itch.io (miễn phí)', url: 'https://itch.io/game-assets/free/tag-sprites', note: 'Nhiều gói nhân vật pixel miễn phí.' },
  { label: 'Kaggle', url: 'https://www.kaggle.com/datasets?search=pixel+art+sprites', note: 'Bộ dữ liệu sprite (cần đăng nhập để tải).' },
];

export function createPalette({ host, store, getView, getAssets, assetUrl, actions, openExternal }) {
  let ghost = null;

  /** Kéo một mục từ kho: thả vào khung màn chơi để thêm; bấm (không kéo) để thêm vào giữa khung. */
  function draggable(el, makeEntity, label) {
    el.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 || store.locked) return;
      event.preventDefault();
      const start = { x: event.clientX, y: event.clientY };
      let dragging = false;
      const move = (e) => {
        if (!dragging && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 5) {
          dragging = true;
          ghost = h('div', { class: 'drag-ghost' }, label);
          document.body.append(ghost);
        }
        if (ghost) {
          ghost.style.left = `${e.clientX + 12}px`;
          ghost.style.top = `${e.clientY + 12}px`;
          ghost.classList.toggle('over', Boolean(getView()?.dropPoint(e.clientX, e.clientY)));
        }
      };
      const up = (e) => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        ghost?.remove();
        ghost = null;
        const view = getView();
        if (!view) return;
        const point = dragging ? view.dropPoint(e.clientX, e.clientY) : view.center();
        if (!point) return;
        const id = makeEntity(point);
        if (id) view.canvas.focus();
      };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
    });
  }

  function presetTile(preset) {
    const preview = h('canvas', { width: 40, height: 40 });
    drawPreview(preview, preset.entity);
    const tile = h('div', { class: 'tile', title: `${preset.label}\nKéo vào màn chơi, hoặc bấm để thêm vào giữa khung.`, dataset: { preset: preset.key } }, preview, h('span', {}, preset.label));
    // 3D: điểm thả là mặt trên của bề mặt; đặt vật thể đứng lên trên đó.
    draggable(tile, (p) => store.addFromPreset(preset.key, p.x, store.dim === '3d' ? p.y + (preset.entity.height ?? 1) / 2 : p.y, p.z ?? 0), preset.label);
    return tile;
  }

  function assetTile(label, src, makeEntity, extra) {
    const tile = h('div', { class: 'tile asset', title: `${label}\nKéo vào màn chơi để dùng.` },
      src instanceof HTMLElement ? src : src ? h('img', { src, alt: '', draggable: false }) : h('div', { class: 'asset-icon' }, '📦'),
      h('span', {}, label),
      extra,
    );
    draggable(tile, makeEntity, label);
    return tile;
  }

  function render() {
    const doc = store.doc;
    if (!doc) {
      host.replaceChildren();
      return;
    }
    const dim = store.dim;
    const assets = getAssets();

    // kho vật thể mẫu theo nhóm
    const groups = {};
    for (const preset of PRESETS) if (preset.dim === dim) (groups[preset.group] ??= []).push(presetTile(preset));
    const library = Object.entries(groups).map(([group, tiles]) => h('div', { class: 'tile-group' }, h('h4', {}, group), h('div', { class: 'tiles' }, ...tiles)));

    // tài nguyên của người dùng
    const mine = [];
    if (dim === '2d') {
      for (const sprite of assets.sprites) {
        const k = Math.max(1, Math.round(64 / Math.max(sprite.frameWidth, sprite.frameHeight)));
        mine.push(assetTile(sprite.name, spriteThumb(assetUrl(sprite.path), sprite), (p) =>
          store.addEntity({
            name: sprite.name,
            width: sprite.frameWidth * k,
            height: sprite.frameHeight * k,
            look: { kind: 'sprite', asset: sprite.path, frameWidth: sprite.frameWidth, frameHeight: sprite.frameHeight, frames: sprite.frames, startFrame: sprite.startFrame ?? 0, fps: sprite.fps, animate: 'moving', ...(sprite.directions ? { directions: sprite.directions } : {}) },
            body: 'none',
          }, p.x, p.y),
        h('button', { class: 'tile-edit', type: 'button', title: sprite.kind === 'sheet' ? 'Sửa cách cắt khung' : 'Sửa hình', onpointerdown: (e) => e.stopPropagation(), onclick: () => actions.editSprite(sprite.path, null) }, '✏')));
      }
      for (const img of assets.images) {
        mine.push(assetTile(img.path.split('/').pop(), assetUrl(img.path), (p) => {
          const probe = new Image();
          probe.src = assetUrl(img.path);
          const w = probe.naturalWidth || 64;
          const hgt = probe.naturalHeight || 64;
          const scale = Math.min(1, 256 / Math.max(w, hgt));
          return store.addEntity({ name: img.path.split('/').pop().replace(/\.[^.]+$/, ''), width: Math.round(w * scale), height: Math.round(hgt * scale), look: { kind: 'image', asset: img.path }, body: 'none' }, p.x, p.y);
        }));
      }
    } else {
      for (const model of assets.models) {
        mine.push(assetTile(model.path.split('/').pop(), null, (p) =>
          store.addEntity({ name: model.path.split('/').pop().replace(/\.[^.]+$/, ''), width: 1, height: 1, depth: 1, look: { kind: 'model', asset: model.path }, body: 'static' }, p.x, p.y + 0.5, p.z ?? 0)));
      }
    }

    // danh sách màn
    const scenes = doc.scenes.map((scene) =>
      h('li', { class: scene.id === store.scene().id ? 'active' : '', onclick: () => store.setScene(scene.id), dataset: { scene: scene.id } },
        h('span', { class: 'grow' }, scene.name, doc.settings.startScene === scene.id ? ' ★' : ''),
        h('button', { class: 'icon-btn mini', type: 'button', title: 'Nhân bản màn', onclick: (e) => (e.stopPropagation(), store.duplicateScene(scene.id)) }, '⧉'),
        doc.scenes.length > 1 && h('button', {
          class: 'icon-btn mini',
          type: 'button',
          title: 'Xoá màn',
          onclick: (e) => {
            e.stopPropagation();
            if (confirm(`Xoá màn "${scene.name}"? (Có thể hoàn tác bằng Ctrl+Z)`)) store.deleteScene(scene.id);
          },
        }, '✕'),
      ));

    // danh sách vật thể (trên cùng ở đầu danh sách)
    const entities = [...store.scene().entities].reverse().map((e) =>
      h('li', {
        class: e.id === store.selectedId ? 'active' : '',
        dataset: { entity: e.id },
        onclick: () => store.select(e.id),
        ondblclick: () => getView()?.focusEntity(e),
      },
      h('span', { class: 'swatch', style: `background:${e.look?.kind === 'shape' ? e.look.color : 'transparent'}` }),
      h('span', { class: 'grow' }, e.name),
      h('span', { class: 'muted' }, (e.behaviors ?? []).map((b) => BEHAVIORS[b.type]?.icon ?? '').join(''), e.template ? ' mẫu' : '', e.hidden ? ' ẩn' : ''),
      ));

    const scroll = host.scrollTop;
    const openState = [...host.querySelectorAll(':scope > details')].map((d) => d.open);
    host.replaceChildren(
      h('details', { class: 'pal-section', open: true }, h('summary', {}, 'Thêm vật thể'), ...library),
      h('details', { class: 'pal-section', open: true },
        h('summary', {}, dim === '2d' ? 'Nhân vật & ảnh của bạn' : 'Model 3D của bạn'),
        h('div', { class: 'btn-row' },
          dim === '2d' && h('button', { class: 'btn small primary', type: 'button', onclick: () => actions.editSprite(null, null) }, '✏ Vẽ nhân vật'),
          dim === '2d' && h('button', { class: 'btn small', type: 'button', title: 'Hàng nghìn nhân vật đã tải từ Kaggle, và tìm / tải thêm', onclick: actions.openLibrary }, '📚 Thư viện (Kaggle)'),
          dim === '2d' && h('button', { class: 'btn small', type: 'button', title: 'Một ảnh có nhiều khung, hoặc chọn nhiều ảnh khung rời (idle_1.png, idle_2.png…)', onclick: actions.importSheet }, '⤓ Nhập nhân vật (spritesheet)'),
          h('button', { class: 'btn small', type: 'button', onclick: actions.importAssets }, dim === '2d' ? '⤓ Nhập ảnh / âm thanh' : '⤓ Nhập model .glb'),
        ),
        mine.length ? h('div', { class: 'tiles' }, ...mine) : h('p', { class: 'muted' }, dim === '2d' ? 'Tự vẽ nhân vật pixel, hoặc nhập ảnh PNG/JPG có sẵn.' : 'Nhập file .glb / .gltf để dùng model của bạn.'),
      ),
      h('details', { class: 'pal-section', open: false },
        h('summary', {}, 'Tìm tài nguyên miễn phí'),
        h('p', { class: 'muted' }, 'Tải nhân vật, ô nền, âm thanh về máy rồi bấm “Nhập…” ở trên. Luôn xem giấy phép: CC0 dùng tự do, CC-BY phải ghi tên tác giả.'),
        h('ul', { class: 'list' }, ...RESOURCE_SITES.map((site) => h('li', { title: site.note, onclick: () => openExternal(site.url) }, h('span', { class: 'grow' }, `↗ ${site.label}`), h('span', { class: 'muted' }, site.note.split('.')[0])))),
      ),
      h('details', { class: 'pal-section', open: true },
        h('summary', {}, 'Màn chơi'),
        h('ul', { class: 'list' }, ...scenes),
        h('button', { class: 'btn small', type: 'button', onclick: () => store.addScene() }, '＋ Thêm màn'),
      ),
      h('details', { class: 'pal-section', open: true },
        h('summary', {}, `Vật thể trong màn (${store.scene().entities.length})`),
        h('ul', { class: 'list entities' }, ...entities),
      ),
    );
    if (openState.length) [...host.querySelectorAll(':scope > details')].forEach((d, i) => (d.open = openState[i] ?? d.open));
    host.scrollTop = scroll;
  }

  let structuralTimer = null;
  store.on((event) => {
    if (['load', 'scene', 'assets', 'select'].includes(event.type)) render();
    else if (event.type === 'change' && !event.live) {
      clearTimeout(structuralTimer);
      structuralTimer = setTimeout(render, 60);
    }
  });
  return { render };
}
