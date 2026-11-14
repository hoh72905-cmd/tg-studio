// Điều hướng cấu trúc game cho dự án lớn (10, 100 chương, mỗi chương nhiều màn / bản đồ):
// ◀ [Chương › Màn ▾] ▶ - danh sách có ô tìm, nhóm theo chương, trạng thái từng bản đồ; mở bất kỳ bản đồ nào để chỉnh.
import { h } from './ui.js';

const norm = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();

/**
 * Thứ tự các bản đồ theo cấu trúc game: chiến dịch (chương → màn → vùng đất của màn) hoặc danh sách vùng đất.
 * Mỗi mục: { biome (chỉ số vùng), stage (mã màn | null), chapter (chỉ số chương | null), label, sub }.
 */
export function gameStructure(p) {
  const items = [];
  const used = new Set();
  if (p.campaign?.enabled) {
    p.campaign.chapters.forEach((ch, ci) => ch.stages.forEach((st, si) => {
      const bi = p.biomes.findIndex((b) => b.id === st.biome);
      if (bi < 0) return;
      used.add(bi);
      items.push({ biome: bi, stage: st.id, chapter: ci, chapterName: ch.name, label: `Màn ${si + 1}: ${st.name}`, sub: p.biomes[bi].name, short: `C${ci + 1}·M${si + 1}` });
    }));
  }
  p.biomes.forEach((b, bi) => {
    if (used.has(bi)) return;
    items.push({ biome: bi, stage: null, chapter: null, chapterName: p.campaign?.enabled ? 'Vùng chưa thuộc màn nào' : null, label: `Vùng ${bi + 1}: ${b.name}`, sub: '', short: `V${bi + 1}` });
  });
  return items;
}

/** Biểu tượng trạng thái của một vùng đất. */
const marks = (b) => `${b.useMap && b.map ? '🗺' : '🎲'}${b.boss ? '☠' : ''}`;

/**
 * Thanh điều hướng: ◀ tiêu đề ▾ ▶. current = { biome, stage }. onPick(item) khi chọn bản đồ khác.
 */
export function mapNavigator(p, current, onPick) {
  const items = gameStructure(p);
  let idx = items.findIndex((x) => x.biome === current.biome && (!current.stage || x.stage === current.stage));
  if (idx < 0) idx = items.findIndex((x) => x.biome === current.biome);
  if (idx < 0) idx = 0;
  const cur = items[idx];
  const go = (d) => {
    const it = items[idx + d];
    if (it) onPick(it);
  };
  const title = cur ? `${cur.chapter != null ? `Chương ${cur.chapter + 1} › ` : ''}${cur.label}` : 'Bản đồ';
  const pop = h('div', { class: 'nav-pop', hidden: true });
  const search = h('input', { type: 'search', placeholder: `Tìm trong ${items.length} bản đồ (tên màn, vùng, chương...)`, class: 'nav-search', id: 'map-nav-search' });
  const list = h('div', { class: 'nav-list' });
  const draw = () => {
    const q = norm(search.value.trim());
    const show = items.map((it, i) => ({ it, i })).filter(({ it }) => !q || norm(`${it.chapterName ?? ''} ${it.label} ${it.sub} chuong ${(it.chapter ?? -1) + 1}`).includes(q));
    const groups = new Map();
    for (const x of show) {
      const key = x.it.chapterName != null ? `${x.it.chapter ?? 'x'}|${x.it.chapterName}` : '|';
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(x);
    }
    const many = groups.size > 8 && !q;
    list.replaceChildren(...[...groups.entries()].map(([key, xs]) => {
      const [ci, name] = key.split('|');
      const rows = xs.map(({ it, i }) => h('button', { type: 'button', class: `nav-item${i === idx ? ' active' : ''}`, 'data-nav-biome': it.biome, 'data-nav-stage': it.stage ?? '', onclick: () => ((pop.hidden = true), onPick(it)) },
        h('span', { class: 'nav-short' }, it.short), h('span', { class: 'grow' }, it.label, it.sub ? h('small', { class: 'muted' }, ` · ${it.sub}`) : null), h('span', { class: 'nav-marks' }, marks(p.biomes[it.biome]))));
      if (!name) return h('div', {}, ...rows);
      const open = !many || xs.some(({ i }) => i === idx);
      return h('details', { class: 'nav-group', open }, h('summary', {}, ci !== 'x' ? `Chương ${Number(ci) + 1}: ${name}` : name, h('small', { class: 'muted' }, ` (${xs.length})`)), ...rows);
    }), show.length ? '' : h('p', { class: 'muted small' }, 'Không tìm thấy.'));
  };
  search.addEventListener('input', draw);
  search.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') list.querySelector('.nav-item')?.click();
    if (e.key === 'Escape') pop.hidden = true;
  });
  pop.append(search, h('p', { class: 'muted small nav-legend' }, '🗺 bản đồ vẽ tay · 🎲 tạo tự động · ☠ có trùm'), list);
  const close = (e) => {
    if (!wrap.contains(e.target)) pop.hidden = true;
  };
  const toggle = () => {
    pop.hidden = !pop.hidden;
    if (!pop.hidden) {
      draw();
      search.focus();
      list.querySelector('.nav-item.active')?.scrollIntoView({ block: 'center' });
      document.addEventListener('pointerdown', close, { capture: true });
    } else document.removeEventListener('pointerdown', close, { capture: true });
  };
  const wrap = h('div', { class: 'map-nav', id: 'map-nav' },
    h('button', { type: 'button', class: 'btn small icon-btn', id: 'map-nav-prev', title: 'Bản đồ trước (theo thứ tự chương / màn)', disabled: idx <= 0, onclick: () => go(-1) }, '◀'),
    h('button', { type: 'button', class: 'nav-title', id: 'map-nav-title', title: 'Mở danh sách mọi bản đồ', onclick: toggle },
      h('span', { class: 'nav-marks' }, cur ? marks(p.biomes[cur.biome]) : ''), h('strong', {}, title), cur?.sub ? h('small', { class: 'muted' }, ` · vùng ${cur.sub}`) : null, ' ▾'),
    h('button', { type: 'button', class: 'btn small icon-btn', id: 'map-nav-next', title: 'Bản đồ sau', disabled: idx >= items.length - 1, onclick: () => go(1) }, '▶'),
    h('span', { class: 'muted small nav-count' }, `${idx + 1}/${items.length}`),
    pop);
  return wrap;
}
