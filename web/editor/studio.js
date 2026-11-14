// Bước ② Nhân vật - bố cục hai bên: trái là sân khấu xem nhân vật + kho hình (mặc định / thư viện / của tôi / AI),
// phải là thông số. Kèm "sân tập" để thử ngay nhân vật / kẻ địch / bản đồ.
import { abilityAssignBox, skillKeysBox } from './forge.js';
import { ARCHETYPES, TD_CHARACTERS } from '../runtime/defaults.js';
import { HERO_SCALE_DEFAULT } from '../runtime/actor.js';
import { LIBRARY } from '../runtime/library.js';
import { aiReady } from './ai.js';
import { aiCharacter } from './ai-gen.js';
import { assetFromFrames, walkFrames } from './ai-panel.js';
import { animCanvas, assetInfo, importFiles, LIBRARY_DND } from './assets.js';
import { themePreview } from './forms.js';
import { composeRecipe, openAssetInStudio } from './sprite.js';
import { bound, card, field, h, row, slotKeys, slotsOk } from './ui.js';

const uid = () => `a${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
const ICON = { sword: '🗡', spear: '🔱', daggers: '⚔', hammer: '🔨', bow: '🏹', knives: '🔪', bomb: '💣' };
let galleryTab = 'default';
let aiBusy = false;
let aiMsg = '';

/** Dự án thu gọn để thử nhanh: sân tập 3 phòng, ít kẻ địch, không trùm (hoặc chỉ một kẻ địch / trùm cần thử). */
export function testArena(p, { biomeIndex = 0, enemyId = null, keepMap = false } = {}) {
  const t = structuredClone(p);
  const b = { ...t.biomes[biomeIndex] };
  b.cols = keepMap ? b.cols : 3;
  b.useMap = keepMap && b.useMap;
  b.boss = keepMap ? b.boss : null;
  b.density = keepMap ? b.density : 0.35;
  if (enemyId) {
    if (ARCHETYPES[t.enemies[enemyId]?.archetype]?.role === 'boss') b.boss = enemyId;
    else {
      b.enemies = { [enemyId]: 1 };
      b.density = 0.7;
    }
  }
  t.biomes = [b];
  t.campaign.enabled = false;
  return t;
}

/** Thông tin hình của nhân vật chính để xem trước. */
function heroLook(p) {
  const a = assetInfo(p, p.hero.asset);
  if (a) return a;
  if (Number.isInteger(p.hero.sprite)) return { tile: p.hero.sprite };
  return { src: 'assets/knight/run.png', frameW: 22, frameH: 24, frames: 6, start: 0, fps: 10 };
}
function tileCanvas(index, size) {
  const c = h('canvas', { width: 16, height: 16, class: 'studio-tile', style: `width:${size}px;height:${size}px` });
  const img = new Image();
  img.onload = () => c.getContext('2d').drawImage(img, (index % 12) * 16, Math.floor(index / 12) * 16, 16, 16, 0, 0, 16, 16);
  img.src = 'assets/tiles/tinydungeon.png';
  return c;
}
/**
 * Vùng thả kéo-thả: nhận hình kéo từ kho (mã hình) hoặc file ảnh kéo từ máy tính.
 * onDrop(assetId) được gọi với mã hình (thư viện "lib:..." hoặc tài nguyên của dự án).
 */
export function dropZone(el, p, changed, onDrop) {
  el.classList.add('drop-zone');
  el.addEventListener('dragover', (e) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    el.classList.add('over');
  });
  el.addEventListener('dragleave', () => el.classList.remove('over'));
  el.addEventListener('drop', async (e) => {
    e.preventDefault();
    el.classList.remove('over');
    const id = e.dataTransfer.getData(LIBRARY_DND);
    if (id) return onDrop(id);
    const files = [...(e.dataTransfer.files ?? [])].filter((f) => f.type.startsWith('image/'));
    if (!files.length) return;
    const before = new Set(Object.keys(p.assets ?? {}));
    const errors = await importFiles(p, files);
    if (errors.length) alert(errors.join('\n'));
    const added = Object.keys(p.assets).find((k) => !before.has(k));
    if (added) {
      changed('assets');
      onDrop(added);
    }
  });
  return el;
}
/** Làm một ô trong kho hình kéo được (kéo thả vào sân khấu / ô hình kẻ địch). */
export const draggable = (el, assetId) => {
  el.draggable = true;
  el.addEventListener('dragstart', (e) => {
    e.dataTransfer.setData(LIBRARY_DND, assetId);
    e.dataTransfer.effectAllowed = 'copy';
  });
  return el;
};

/** Sân khấu: nền chủ đề của game + nhân vật chuyển động. */
export function stage(p, look, label) {
  const bg = themePreview(p.genre === 'topdown' ? 'dungeon' : p.biomes[0]?.theme ?? 'dungeon', 320, 180);
  const actor = look.tile != null ? tileCanvas(look.tile, 96) : animCanvas(look, 120);
  actor.classList.add('stage-actor');
  return h('div', { class: 'stage' }, bg, actor, label ? h('span', { class: 'stage-label' }, label) : null, h('span', { class: 'drop-hint' }, '⤓ Thả vào đây để thay nhân vật'));
}

/** Thanh kéo + ô số cho một thông số. */
function stat(label, obj, key, { min, max, step = 1, hint, onChange }) {
  const num = h('input', { type: 'number', min, max, step, value: obj[key], class: 'num' });
  const range = h('input', { type: 'range', min, max, step, value: obj[key] });
  const set = (v) => {
    obj[key] = Math.max(min, Math.min(max, Number(v) || min));
    num.value = obj[key];
    range.value = obj[key];
    onChange();
  };
  num.addEventListener('change', () => set(num.value));
  range.addEventListener('input', () => set(range.value));
  return h('label', { class: 'stat' }, h('span', { class: 'stat-label' }, label), range, num, hint ? h('small', { class: 'muted' }, hint) : null);
}

let lastProject = null;
export function heroStudio(host, p, changed, { onTest, go } = {}) {
  const redraw = () => heroStudio(host, p, changed, { onTest, go });
  const hero = p.hero;
  // mở dự án khác: kho hình mở đúng thẻ của nhân vật hiện tại
  if (lastProject !== p.id) {
    lastProject = p.id;
    galleryTab = !hero.asset ? 'default' : String(hero.asset).startsWith('lib:') ? 'library' : 'mine';
  }
  const td = p.genre === 'topdown';
  const pick = (asset, sprite) => {
    hero.asset = asset;
    if (sprite != null) hero.sprite = sprite;
    changed('hero');
    redraw();
  };
  const option = (content, label, active, onclick, attrs = {}, dragId = null) => {
    const b = h('button', { type: 'button', class: `pick${active ? ' active' : ''}`, title: dragId ? `${label} - bấm hoặc kéo thả vào sân khấu` : label, onclick, ...attrs }, content, h('small', {}, label));
    return dragId ? draggable(b, dragId) : b;
  };

  // ---------------------------------------------------------------- kho hình
  const mine = Object.entries(p.assets ?? {}).filter(([, a]) => a.kind === 'image');
  const libs = [...LIBRARY].sort((a, b) => Number(b.tags.includes('hero')) - Number(a.tags.includes('hero')));
  const tabs = { default: td ? '⭐ Kenney' : '⭐ Hiệp sĩ', library: `📚 Thư viện (${LIBRARY.length})`, mine: `🎨 Của tôi (${mine.length})` };
  let gallery;
  if (galleryTab === 'default') {
    gallery = td
      ? h('div', { class: 'tile-picker' },
        option(animCanvas({ src: 'assets/knight/run.png', frameW: 22, frameH: 24, frames: 6, start: 0, fps: 10 }, 32), '⭐ Hiệp sĩ có hoạt ảnh (chạy, chém, lăn)', !hero.asset && !Number.isInteger(hero.sprite), () => pick(null, 'knight'), { 'data-hero-knight': '1' }),
        ...Object.entries(TD_CHARACTERS).map(([i, label]) => option(tileCanvas(Number(i), 32), label, !hero.asset && Number(i) === hero.sprite, () => pick(null, Number(i)))))
      : h('div', { class: 'tile-picker' }, option(animCanvas({ src: 'assets/knight/combat-ready-idle.png', frameW: 22, frameH: 24, frames: 5, start: 0, fps: 6 }, 40), 'Hiệp sĩ (11 động tác)', !hero.asset && !Number.isInteger(hero.sprite), () => pick(null, 'knight')));
  } else if (galleryTab === 'library') {
    gallery = h('div', { class: 'tile-picker' }, ...libs.map((e) => option(animCanvas({ src: e.file, frameW: e.frameW, frameH: e.frameH, frames: e.frames, start: 0, fps: e.fps }, 40), e.name, hero.asset === `lib:${e.id}`, () => pick(`lib:${e.id}`), { 'data-hero-lib': e.id }, `lib:${e.id}`)));
  } else {
    gallery = mine.length
      ? h('div', { class: 'tile-picker' }, ...mine.map(([id, a]) => option(animCanvas(a, 40), a.name, hero.asset === id, () => pick(id), {}, id)))
      : h('p', { class: 'muted small' }, 'Chưa có hình nào - vẽ ở Xưởng nhân vật, nhập ở Tài nguyên hoặc nhờ AI tạo bên dưới.');
  }

  // ---------------------------------------------------------------- AI tạo nhân vật chính
  const aiInput = slotKeys(h('input', { type: 'text', placeholder: 'Ví dụ: nữ hiệp sĩ tóc đỏ, giáp bạc, cầm kiếm', class: 'grow', id: 'hero-ai-desc' }));
  const aiBox = h('div', { class: 'studio-ai' },
    h('strong', {}, '🤖 AI tạo nhân vật chính'),
    h('div', { class: 'chips' }, ...['Hiệp sĩ [màu] giáp [chất liệu], cầm [vũ khí]', 'Pháp sư [màu áo] râu dài, cầm gậy [phép]', 'Vẽ pixel: ninja [màu] đeo mặt nạ [con vật]'].map((t) => h('button', { type: 'button', class: 'chip', title: 'Dùng mẫu câu này rồi thay chữ trong [ngoặc]', onclick: () => {
      aiInput.value = t;
      aiInput.focus();
      const i = t.indexOf('[');
      aiInput.setSelectionRange(i, t.indexOf(']', i) + 1);
    } }, t.replace(/\[[^\]]*\]/g, '…')))),
    h('div', { class: 'row tight-row' }, aiInput, h('button', { type: 'button', class: 'btn primary small', disabled: aiBusy, onclick: async () => {
      if (!aiReady()) return go?.('ai');
      if (!aiInput.value.trim()) return aiInput.focus();
      if (!slotsOk(aiInput.value)) return;
      aiBusy = true;
      aiMsg = '';
      redraw();
      try {
        const r = await aiCharacter(aiInput.value.trim(), /vẽ pixel|pixel mới/i.test(aiInput.value) ? 'pixel' : 'parts', p);
        const frames = r.recipe ? walkFrames(composeRecipe(r.recipe, 16, 16)) : [r.image];
        const id = uid();
        p.assets[id] = assetFromFrames(frames, r.name, r.recipe ? { recipe: r.recipe } : {});
        hero.asset = id;
        hero.name = r.name;
        galleryTab = 'mine';
        aiMsg = `✓ ${r.name}: ${r.bio}`;
        changed('hero');
      } catch (err) {
        aiMsg = `✕ ${err.message}`;
      }
      aiBusy = false;
      redraw();
    } }, aiBusy ? '⏳ Đang tạo…' : '✨ Tạo')),
    aiMsg ? h('small', { class: aiMsg.startsWith('✓') ? 'ok-line' : 'warn' }, aiMsg, aiMsg.startsWith('✓') ? ' Bấm "✏ Sửa tay hình này" để vẽ đè / tẩy.' : '') : h('small', { class: 'muted' }, 'Thêm "vẽ pixel" để AI vẽ mới thay vì ghép phụ kiện. Kết quả sửa tay được trong Xưởng.'),
  );

  const weapons = Object.fromEntries(Object.entries(p.weapons).map(([id, w]) => [id, `${ICON[w.icon] ?? '🗡'} ${w.name}`]));
  const skills = Object.fromEntries(Object.entries(p.skills).map(([id, sk]) => [id, `${ICON[sk.kind] ?? '✨'} ${sk.name}`]));
  const c = (r) => changed(r ?? 'hero');
  host.replaceChildren(h('section', { class: 'main wide studio-page' },
    h('div', { class: 'studio' },
      h('div', { class: 'studio-visual' },
        dropZone(stage(p, heroLook(p), hero.name), p, changed, (id) => pick(id)),
        h('p', { class: 'muted small drag-tip' }, '✋ Kéo một hình bên dưới (hoặc file ảnh từ máy tính) thả vào sân khấu để thay nhân vật - hoặc bấm vào hình.'),
        h('div', { class: 'row tight-row' },
          h('button', { type: 'button', class: 'btn primary', id: 'hero-test', onclick: () => onTest?.() }, '▶ Thử nhân vật này'),
          h('button', { type: 'button', class: 'btn', onclick: () => go?.('sprite') }, '🎨 Vẽ nhân vật mới'),
          h('button', { type: 'button', class: 'btn', 'data-open-code': 'hero.js', title: 'Viết mã cho nhân vật: giáp, kỹ năng bị động, chiêu đặc biệt... (AI viết giúp)', onclick: () => window.dispatchEvent(new CustomEvent('tg-open-code', { detail: 'hero.js' })) }, p.code?.files?.['hero.js'] ? '</> Sửa mã nhân vật' : '</> Viết mã nhân vật'),
          hero.asset ? h('button', { type: 'button', class: 'btn', id: 'hero-edit-art', title: 'Mở hình nhân vật trong Xưởng để vẽ đè, tẩy, thêm khung', onclick: async () => (await openAssetInStudio(p, hero.asset)) && go?.('sprite') }, '✏ Sửa tay hình này') : null,
        ),
        h('h3', {}, 'Đổi hình nhân vật'),
        h('div', { class: 'chips' }, ...Object.entries(tabs).map(([k, l]) => h('button', { type: 'button', class: `chip${galleryTab === k ? ' active' : ''}`, 'data-hero-tab': k, onclick: () => ((galleryTab = k), redraw()) }, l))),
        gallery,
        aiBox,
        hero.asset && !td ? h('p', { class: 'muted small' }, 'Hình tuỳ chọn ở màn hình ngang: chạy dùng hoạt ảnh của hình, đòn chém có vệt chém và vũ khí trên tay, lăn né thì lộn vòng.') : null,
        td ? h('p', { class: 'muted small' }, 'Bản đồ đi tự do: hình đứng yên (Kenney, hình 1 khung) được game tự làm sống động - nhún bước, lắc lư khi đi, lao người khi chém. Muốn đủ hoạt ảnh thật thì chọn "⭐ Hiệp sĩ có hoạt ảnh" hoặc hình nhiều khung.') : null,
      ),
      h('div', { class: 'studio-props' },
        card('Thông tin game',
          field('Tên game', bound(p, 'name', () => c('name'))),
          field('Mô tả / cốt truyện (hiện ở màn hình chính)', bound(p, 'description', c, { type: 'textarea' })),
        ),
        card('Chỉ số nhân vật chính',
          field('Tên nhân vật', bound(hero, 'name', c)),
          (() => { hero.scale ??= HERO_SCALE_DEFAULT; return stat('📏 Kích thước nhân vật (×)', hero, 'scale', { min: 0.6, max: 2.5, step: 0.05, hint: '1 = cỡ hình gốc; 1.25 = to hơn một chút cho dễ nhìn. Tầm chém to theo.', onChange: c }); })(),
          stat('❤ Máu', hero, 'hp', { min: 10, max: 500, step: 5, hint: 'Kẻ địch thường gây 8-20 sát thương → 100 máu chịu ~6-10 đòn.', onChange: c }),
          stat('🧪 Bình máu', hero, 'flasks', { min: 0, max: 9, hint: 'Mỗi bình hồi gần nửa thanh máu (phím Q).', onChange: c }),
          stat('🏃 Tốc độ chạy', hero, 'speed', { min: 60, max: 300, step: 5, hint: 'Mặc định 140-150.', onChange: c }),
          td ? null : stat('⤒ Lực nhảy', hero, 'jump', { min: 200, max: 600, step: 10, hint: '360 ≈ nhảy cao 4 ô. Bục cao 3 ô cần ≥ 330.', onChange: c }),
          td ? null : field('Nhảy đôi (nhảy thêm lần nữa trên không)', bound(hero, 'doubleJump', c, { type: 'checkbox' })),
          stat('💨 Tốc độ lăn / lướt né', hero, 'rollSpeed', { min: 100, max: 500, step: 10, hint: 'Lăn né bất tử trong chốc lát.', onChange: c }),
        ),
        card('Trang bị ban đầu',
          row(
            field('Vũ khí (J)', bound(hero, 'startWeapon', c, { options: weapons })),
            field('Kỹ năng (K)', bound(hero, 'startSkill', c, { options: skills })),
          ),
          h('button', { type: 'button', class: 'btn small', onclick: () => go?.('weapons') }, 'Chỉnh vũ khí & kỹ năng →'),
        ),
        skillKeysBox(p, (r) => c(r)),
        abilityAssignBox(p, 'hero', (r) => c(r)),
      ),
    ),
  ));
}
