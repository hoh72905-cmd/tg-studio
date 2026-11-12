// Tab "📁 Dự án của tôi": quản lý mọi game - ảnh thu nhỏ, tìm kiếm, sắp xếp, lọc, mở, đổi tên, nhân bản, tải về, xoá.
import { GENRES } from '../runtime/defaults.js';
import { themePreview } from './forms.js';
import { download } from './store.js';
import { h } from './ui.js';

const view = { q: '', sort: 'updated', genre: 'all' };
const ago = (t) => {
  const s = Math.round((Date.now() - (t || 0)) / 1000);
  if (s < 60) return 'vừa xong';
  if (s < 3600) return `${Math.round(s / 60)} phút trước`;
  if (s < 86400) return `${Math.round(s / 3600)} giờ trước`;
  return `${Math.round(s / 86400)} ngày trước`;
};
const slug = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[đĐ]/g, 'd').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'game';

/** Thống kê ngắn của một dự án. */
function stats(p) {
  const stages = p.campaign?.enabled ? p.campaign.chapters.reduce((n, c) => n + c.stages.length, 0) : 0;
  return [
    stages ? `🗺 ${stages} màn` : `🌋 ${p.biomes.length} vùng`,
    `👹 ${Object.keys(p.enemies).length} kẻ địch`,
    `🎨 ${Object.values(p.assets ?? {}).filter((a) => a.kind === 'image').length} hình`,
    p.rules && (p.rules.goal !== 'exit' || p.rules.triggers?.length) ? '🧪 luật riêng' : null,
  ].filter(Boolean);
}

export function projectsPanel(host, { store, actions, onChange }) {
  const redraw = () => projectsPanel(host, { store, actions, onChange });
  const q = view.q.trim().toLowerCase();
  let list = store.list().filter((e) => (view.genre === 'all' || e.genre === view.genre) && (!q || e.name.toLowerCase().includes(q)));
  list = view.sort === 'name' ? list.sort((a, b) => a.name.localeCompare(b.name, 'vi')) : list.sort((a, b) => (b.updated ?? 0) - (a.updated ?? 0));
  const search = h('input', { type: 'search', placeholder: '🔍 Tìm theo tên game…', value: view.q, class: 'grow' });
  search.addEventListener('input', () => {
    view.q = search.value;
    clearTimeout(search.t);
    search.t = setTimeout(() => {
      redraw();
      const again = host.querySelector('input[type=search]');
      again?.focus();
      again?.setSelectionRange(again.value.length, again.value.length);
    }, 250);
  });
  const select = (key, options) => {
    const el = h('select', {}, ...Object.entries(options).map(([v, l]) => h('option', { value: v }, l)));
    el.value = view[key];
    el.addEventListener('change', () => ((view[key] = el.value), redraw()));
    return el;
  };
  const card = (e) => {
    const p = store.peek(e.id);
    if (!p) return null;
    const current = store.project?.id === e.id;
    const art = p.genre === 'topdown' ? themePreview('dungeon', 240, 120) : themePreview(p.biomes[0]?.theme ?? 'dungeon', 240, 120);
    return h('article', { class: `proj-card${current ? ' current' : ''}`, 'data-project': e.id },
      h('div', { class: 'proj-media' }, art, current ? h('span', { class: 'tpl-badge' }, '● Đang mở') : null, h('span', { class: 'tpl-badge right' }, GENRES[p.genre]?.split(' (')[0] ?? p.genre)),
      h('div', { class: 'proj-body' },
        h('h3', {}, p.name),
        h('p', { class: 'muted small' }, p.description?.slice(0, 110) ?? ''),
        h('div', { class: 'proj-stats' }, ...stats(p).map((t) => h('span', {}, t))),
        h('small', { class: 'muted' }, `Sửa ${ago(e.updated)}`),
        h('div', { class: 'row tight-row' },
          current ? h('button', { type: 'button', class: 'btn small primary', onclick: () => actions.go('project') }, '✎ Tiếp tục sửa') : h('button', { type: 'button', class: 'btn small primary', onclick: () => actions.open(e.id) }, '📂 Mở'),
          h('button', { type: 'button', class: 'btn small', onclick: async () => {
            const name = prompt('Tên mới cho game:', p.name);
            if (!name?.trim()) return;
            await store.rename(e.id, name.trim());
            onChange?.();
            redraw();
          } }, '✏ Đổi tên'),
          h('button', { type: 'button', class: 'btn small', onclick: () => actions.duplicate(e.id) }, '⧉ Nhân bản'),
          h('button', { type: 'button', class: 'btn small', title: 'Tải dự án (.json) để sao lưu / chuyển máy', onclick: () => download(`${slug(p.name)}.tgproject.json`, JSON.stringify(p, null, 2), 'application/json') }, '⬇ .json'),
          h('button', { type: 'button', class: 'btn small danger', onclick: () => actions.remove(e.id) }, '🗑'),
        ),
      ),
    );
  };
  const all = store.list();
  host.replaceChildren(h('section', { class: 'main wide' },
    h('div', { class: 'section-head' },
      h('h2', {}, `📁 Dự án của tôi (${all.length})`),
      h('div', { class: 'row tight-row' },
        h('button', { type: 'button', class: 'btn primary', onclick: () => actions.go('wizard') }, '✨ Game mới bằng trợ lý'),
        h('button', { type: 'button', class: 'btn', onclick: () => actions.go('home') }, '＋ Từ mẫu'),
        h('button', { type: 'button', class: 'btn', onclick: () => actions.importFile() }, '⤓ Mở file .json'),
      ),
    ),
    h('div', { class: 'row proj-tools' }, search,
      select('sort', { updated: 'Mới sửa trước', name: 'Tên A → Z' }),
      select('genre', { all: 'Mọi thể loại', ...Object.fromEntries(Object.entries(GENRES).map(([k, v]) => [k, v.split(' (')[0]])) }),
    ),
    list.length ? h('div', { class: 'proj-grid' }, ...list.map(card).filter(Boolean)) : h('p', { class: 'muted' }, q ? 'Không tìm thấy game nào.' : 'Chưa có game nào.'),
    h('p', { class: 'muted small' }, 'Dự án lưu trong trình duyệt này (IndexedDB). Nên tải ".json" định kỳ để sao lưu hoặc chuyển sang máy khác.'),
  ));
}
