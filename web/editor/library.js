// Tab "📚 Thư viện": xem toàn bộ nhân vật / quái có sẵn, phụ kiện ghép nhân vật, nhân vật ghép mẫu, bộ chủ đề.
// Bấm để dùng ngay cho nhân vật chính / kẻ địch, hoặc mở trong Xưởng nhân vật để sửa.
import { LIBRARY } from '../runtime/library.js';
import { PARTS, PARTS_IMAGE, PART_ORDER } from '../runtime/parts.js';
import { THEMES } from '../runtime/themes.js';
import { animCanvas } from './assets.js';
import { themePreview } from './forms.js';
import { openRecipeInStudio, randomRecipe } from './sprite.js';
import { h } from './ui.js';

const TAGS = { hero: 'Nhân vật chính', enemy: 'Kẻ địch', ground: 'Mặt đất', heavy: 'Nặng', ranged: 'Bắn xa', flying: 'Bay', boss: 'Hợp làm trùm', npc: 'Dân làng' };
const FILTERS = { all: 'Tất cả', hero: 'Nhân vật chính', enemy: 'Kẻ địch', flying: 'Bay', boss: 'Trùm' };
const partsImage = new Image();
partsImage.src = PARTS_IMAGE;
let filter = 'all';
let partTab = 'torso';
let showcaseSeed = 1;

/** Ô 16x16 của một phụ kiện. */
function partCanvas(cell, size = 32) {
  const c = h('canvas', { width: 16, height: 16, class: 'lib-part', style: `width:${size}px;height:${size}px` });
  const draw = () => c.getContext('2d').drawImage(partsImage, cell[0] * 17, cell[1] * 17, 16, 16, 0, 0, 16, 16);
  if (partsImage.complete) draw();
  else partsImage.addEventListener('load', draw, { once: true });
  return c;
}
/** Nhân vật ghép từ công thức phụ kiện. */
function recipeCanvas(recipe, size = 64) {
  const c = h('canvas', { width: 16, height: 16, class: 'lib-part', style: `width:${size}px;height:${size}px` });
  const draw = () => {
    const ctx = c.getContext('2d');
    for (const k of PART_ORDER) if (recipe[k]) ctx.drawImage(partsImage, recipe[k][0] * 17, recipe[k][1] * 17, 16, 16, 0, 0, 16, 16);
  };
  if (partsImage.complete) draw();
  else partsImage.addEventListener('load', draw, { once: true });
  return c;
}

export function libraryPanel(host, project, changed, { go } = {}) {
  const redraw = () => libraryPanel(host, project, changed, { go });
  const assign = (id, target) => {
    if (target === '__hero') project.hero.asset = id;
    else project.enemies[target].asset = id;
    changed('assets');
  };
  const targets = () => ({
    '': 'Dùng cho…',
    ...(project.genre === 'topdown' ? { __hero: `Nhân vật chính (${project.hero.name})` } : {}),
    ...Object.fromEntries(Object.entries(project.enemies).map(([id, e]) => [id, `Kẻ địch: ${e.name}`])),
  });

  // ---- nhân vật / quái có hoạt ảnh
  const chars = LIBRARY.filter((e) => filter === 'all' || e.tags.includes(filter));
  const charCard = (e) => {
    const sel = h('select', { class: 'lib-use' }, ...Object.entries(targets()).map(([v, l]) => h('option', { value: v }, l)));
    const users = [project.hero.asset === `lib:${e.id}` ? 'Nhân vật chính' : null, ...Object.values(project.enemies).filter((x) => x.asset === `lib:${e.id}`).map((x) => x.name)].filter(Boolean);
    sel.addEventListener('change', () => {
      if (!sel.value) return;
      assign(`lib:${e.id}`, sel.value);
      redraw();
    });
    return h('article', { class: 'lib-card', 'data-lib': e.id },
      h('div', { class: 'lib-stage' }, animCanvas({ src: e.file, frameW: e.frameW, frameH: e.frameH, frames: e.frames, start: 0, fps: e.fps }, 88)),
      h('strong', {}, e.name),
      h('div', { class: 'lib-tags' }, ...e.tags.map((t) => h('span', {}, TAGS[t] ?? t))),
      h('small', { class: 'muted' }, `${e.frameW}×${e.frameH} px · ${e.frames} khung · ${e.credit.split(' - ')[0]}`),
      users.length ? h('small', { class: 'lib-used' }, `Đang dùng: ${users.join(', ')}`) : null,
      sel,
    );
  };

  // ---- phụ kiện
  const total = PART_ORDER.reduce((n, k) => n + PARTS[k].items.length, 0);
  const partTabs = h('div', { class: 'chips' }, ...PART_ORDER.map((k) => h('button', { type: 'button', class: `chip${k === partTab ? ' active' : ''}`, onclick: () => ((partTab = k), redraw()) }, `${PARTS[k].name} (${PARTS[k].items.length})`)));

  // ---- nhân vật ghép mẫu (đa dạng thiết kế)
  let seed = showcaseSeed;
  const seeded = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const showcase = Array.from({ length: 24 }, () => {
    const r = randomRecipe(seeded);
    r.body ??= PARTS.body.items[0];
    return r;
  });

  host.replaceChildren(h('section', { class: 'main wide library' },
    h('section', { class: 'hero-banner small' },
      h('div', { class: 'hero-text' },
        h('span', { class: 'eyebrow' }, 'Thư viện'),
        h('h1', {}, 'Nhân vật, phụ kiện và ', h('span', { class: 'grad' }, 'bộ chủ đề')),
        h('p', {}, `${LIBRARY.length} nhân vật / quái có hoạt ảnh · ${total} phụ kiện ghép nhân vật (hàng triệu cách phối) · ${Object.keys(THEMES).length} bộ chủ đề. Tất cả miễn phí (CC0), dùng được cho game thương mại.`),
      ),
    ),
    h('div', { class: 'section-head' }, h('h2', {}, `Nhân vật & quái có hoạt ảnh (${chars.length})`),
      h('div', { class: 'chips' }, ...Object.entries(FILTERS).map(([k, l]) => h('button', { type: 'button', class: `chip${k === filter ? ' active' : ''}`, onclick: () => ((filter = k), redraw()) }, l)))),
    h('p', { class: 'muted small' }, project.genre === 'topdown' ? 'Chọn "Dùng cho…" để gán làm nhân vật chính hoặc một kẻ địch của game đang mở.' : 'Chọn "Dùng cho…" để gán cho một kẻ địch / trùm. Thể loại màn hình ngang giữ hiệp sĩ làm nhân vật chính.'),
    h('div', { class: 'lib-grid' }, ...chars.map(charCard)),

    h('div', { class: 'section-head' }, h('h2', {}, 'Nhân vật ghép mẫu - sự đa dạng thiết kế'),
      h('button', { type: 'button', class: 'btn', onclick: () => ((showcaseSeed = Math.floor(Math.random() * 1e6) + 1), redraw()) }, '🎲 Ghép bộ khác')),
    h('p', { class: 'muted small' }, 'Mỗi nhân vật dưới đây ghép ngẫu nhiên từ thân, quần, giày, áo, tóc, râu, mũ, khiên, vũ khí. Bấm một nhân vật để mở trong 🎨 Xưởng nhân vật, sửa tiếp rồi lưu.'),
    h('div', { class: 'showcase' }, ...showcase.map((r, i) => h('button', { type: 'button', class: 'showcase-item', title: 'Mở trong Xưởng nhân vật', 'data-showcase': i, onclick: () => {
      openRecipeInStudio(r, `Nhân vật ghép ${i + 1}`);
      go?.('sprite');
    } }, recipeCanvas(r, 64)))),

    h('div', { class: 'section-head' }, h('h2', {}, `Phụ kiện ghép nhân vật (${total})`), partTabs),
    h('div', { class: 'lib-parts' }, ...PARTS[partTab].items.map((cell) => partCanvas(cell, 40))),
    h('p', { class: 'muted small' }, 'Nguồn: Roguelike Characters - Kenney (CC0). Ghép trong 🎨 Xưởng nhân vật → khung "Ghép phụ kiện".'),

    h('h2', {}, `Bộ chủ đề (${Object.keys(THEMES).length})`),
    h('div', { class: 'theme-grid wide' }, ...Object.entries(THEMES).map(([id, t]) => h('div', { class: 'theme-card static' }, themePreview(id, 240, 135), h('strong', {}, t.name), h('small', {}, t.desc), h('small', {}, t.credit)))),
    h('p', { class: 'muted small' }, 'Chọn chủ đề cho từng vùng đất ở tab 🌋 Vùng đất.'),
  ));
}
