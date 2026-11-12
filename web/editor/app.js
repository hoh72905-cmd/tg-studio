// Trình biên tập TG Studio Web: chọn dự án, các tab chỉnh sửa, chơi thử, xuất game.
import { buildGameZip, slugify } from './export.js';
import { biomesPanel, enemiesPanel, heroPanel, upgradesPanel, weaponsPanel } from './forms.js';
import { createRoomEditor } from './rooms.js';
import { download, store } from './store.js';
import { h } from './ui.js';

const TABS = [
  ['project', '🎮 Game & nhân vật'],
  ['rooms', '🧱 Phòng chơi'],
  ['biomes', '🌋 Vùng đất'],
  ['enemies', '👹 Kẻ địch'],
  ['weapons', '⚔ Vũ khí & kỹ năng'],
  ['upgrades', '⚒ Lò Rèn'],
  ['play', '▶ Chơi thử'],
  ['export', '⬇ Xuất game'],
];

const $ = (s) => document.querySelector(s);
const nav = $('#tabs');
const panes = $('#panes');
const status = $('#save-status');
const projectSelect = $('#project-select');
let tab = localStorage.getItem('tg-web.tab') || 'project';
let playOverride = null;

const paneEls = Object.fromEntries(TABS.map(([id]) => [id, h('div', { class: `pane pane-${id}`, hidden: true })]));
panes.append(...Object.values(paneEls));
nav.replaceChildren(...TABS.map(([id, label]) => h('button', { type: 'button', class: 'tab', 'data-tab': id, onclick: () => show(id) }, label)));

const changed = (reason) => store.changed(reason);
let roomsBuilt = false;
const makeRoomEditor = () => createRoomEditor(paneEls.rooms, {
  getProject: () => store.project,
  onChange: () => changed('rooms'),
  onPlayRoom: (room) => {
    playOverride = testProjectForRoom(room);
    show('play');
  },
});
let roomEditor = null;

/** Dự án tạm để chơi thử một phòng: phòng cùng loại chỉ còn phòng này, màn ngắn. */
function testProjectForRoom(room) {
  const p = structuredClone(store.project);
  p.rooms = p.rooms.filter((r) => r.kind !== room.kind || r.id === room.id).map((r) => (r.id === room.id ? { ...r, biomes: 'all' } : r));
  if (room.kind === 'boss') {
    const bossBiome = p.biomes.find((b) => b.boss) ?? { ...p.biomes[0], boss: Object.keys(p.enemies).find((k) => p.enemies[k].archetype === 'warden') ?? null };
    p.biomes = [{ ...bossBiome, cols: 3 }];
  } else {
    p.biomes = [{ ...p.biomes[0], cols: room.kind === 'combat' ? 3 : 4, boss: null }];
  }
  return p;
}

function show(id) {
  tab = id;
  localStorage.setItem('tg-web.tab', id);
  for (const button of nav.children) button.classList.toggle('active', button.dataset.tab === id);
  for (const [key, el] of Object.entries(paneEls)) el.hidden = key !== id;
  render(id);
}

function render(id) {
  const p = store.project;
  const el = paneEls[id];
  if (id === 'project') heroPanel(el, p, (r) => {
    changed(r);
    if (r === 'name') renderProjects();
  });
  else if (id === 'rooms') {
    if (p.genre === 'topdown') {
      el.replaceChildren(h('section', { class: 'main wide' }, h('section', { class: 'card' },
        h('h3', {}, 'Hầm ngục tạo tự động'),
        h('p', {}, 'Thể loại nhìn từ trên tạo hầm ngục mới mỗi lần chơi bằng thư viện mã nguồn mở rot.js: phòng nối với nhau bằng hành lang, quái vật, rương, thùng gỗ và bệ vũ khí được rải ngẫu nhiên, phòng xa nhất có cửa xuống tầng (hoặc trùm ở tầng cuối).'),
        h('p', { class: 'muted' }, 'Chỉnh độ rộng hầm ngục, mật độ quái và trùm ở tab Vùng đất. Muốn tự vẽ từng phòng, hãy tạo dự án thể loại màn hình ngang.'),
      )));
      roomsBuilt = false;
    } else {
      if (!roomsBuilt) {
        roomEditor = makeRoomEditor();
        roomsBuilt = true;
      }
      roomEditor.refresh();
    }
  }
  else if (id === 'biomes') biomesPanel(el, p, changed);
  else if (id === 'enemies') enemiesPanel(el, p, changed);
  else if (id === 'weapons') weaponsPanel(el, p, changed);
  else if (id === 'upgrades') upgradesPanel(el, p, changed);
  else if (id === 'play') renderPlay(el);
  else if (id === 'export') renderExport(el);
}

// ---------------------------------------------------------------- chơi thử
let frame = null;
function renderPlay(el) {
  store.saveNow();
  const note = playOverride ? h('div', { class: 'banner' }, 'Đang chơi thử một phòng (màn rút gọn). ', h('button', { class: 'btn small', type: 'button', onclick: () => ((playOverride = null), renderPlay(el)) }, 'Chơi cả game')) : null;
  frame = h('iframe', { class: 'play-frame', src: `play.html?embed=1&t=${Date.now()}`, title: 'Chơi thử', allow: 'fullscreen; gamepad; autoplay' });
  frame.addEventListener('load', () => frame.contentWindow?.focus());
  el.replaceChildren(
    h('div', { class: 'play-bar' },
      h('strong', {}, store.project.name),
      h('span', { class: 'muted' }, store.project.genre === 'topdown'
        ? 'Bấm vào khung game: WASD đi, chuột ngắm, J/chuột trái chém, K/chuột phải bắn, Space lướt, Q bình máu, E tương tác, Esc tạm dừng.'
        : 'Bấm vào khung game rồi dùng bàn phím: A/D đi, Space nhảy, J chém, K kỹ năng, L lăn, Q bình máu, E tương tác, Esc tạm dừng.'),
      h('span', { class: 'spacer' }),
      h('button', { class: 'btn', type: 'button', onclick: () => renderPlay(el) }, '↻ Chơi lại'),
      h('button', { class: 'btn', type: 'button', onclick: () => frame.requestFullscreen?.() }, '⛶ Toàn màn hình'),
    ),
    ...(note ? [note] : []),
    h('div', { class: 'play-wrap' }, frame),
  );
}
window.addEventListener('message', (e) => {
  if (!frame || e.source !== frame.contentWindow || e.data?.type !== 'tg-ready') return;
  frame.contentWindow.postMessage({ type: 'tg-project', project: playOverride ?? store.project }, '*');
});

// ---------------------------------------------------------------- xuất game
function renderExport(el) {
  const progress = h('div', { class: 'muted' });
  el.replaceChildren(h('section', { class: 'main wide' },
    h('section', { class: 'card' },
      h('h3', {}, 'Xuất game thành website'),
      h('p', {}, 'Tải về một file .zip chứa toàn bộ game (engine, hình ảnh, dữ liệu). Đưa lên mạng là chơi được trên máy tính và điện thoại:'),
      h('ul', {},
        h('li', {}, h('strong', {}, 'itch.io: '), 'tạo dự án loại HTML, tải file .zip lên, chọn "This file will be played in the browser".'),
        h('li', {}, h('strong', {}, 'GitHub Pages / Netlify / Vercel: '), 'giải nén rồi đưa cả thư mục lên làm trang tĩnh.'),
        h('li', {}, 'Mở thẳng index.html bằng cách bấm đúp sẽ không chạy, vì trình duyệt chặn module từ file:// .'),
      ),
      h('div', { class: 'row' },
        h('button', { class: 'btn primary', type: 'button', id: 'export-zip', onclick: async (ev) => {
          ev.target.disabled = true;
          try {
            const blob = await buildGameZip(store.project, (v) => (progress.textContent = `Đang đóng gói… ${Math.round(v * 100)}%`));
            download(`${slugify(store.project.name)}.zip`, blob);
            progress.textContent = `✓ Đã tạo ${slugify(store.project.name)}.zip (${(blob.size / 1024 / 1024).toFixed(1)} MB).`;
          } catch (err) {
            progress.textContent = `✕ ${err.message}`;
          }
          ev.target.disabled = false;
        } }, '⬇ Tải game (.zip)'),
        h('button', { class: 'btn', type: 'button', onclick: () => download(`${slugify(store.project.name)}.tgproject.json`, JSON.stringify(store.project, null, 2), 'application/json') }, 'Lưu dự án (.json) để sửa tiếp'),
      ),
      progress,
    ),
  ));
}

// ---------------------------------------------------------------- dự án
function renderProjects() {
  const list = store.list();
  projectSelect.replaceChildren(
    ...list.map((p) => h('option', { value: p.id }, p.name)),
    h('option', { value: '__new:platformer' }, '＋ Dự án mới: hành động màn hình ngang'),
    h('option', { value: '__new:topdown' }, '＋ Dự án mới: nhập vai hầm ngục nhìn từ trên'),
    h('option', { value: '__import' }, '⤓ Mở file dự án (.json)…'),
  );
  projectSelect.value = store.project.id;
}
projectSelect.addEventListener('change', () => {
  const v = projectSelect.value;
  if (v.startsWith('__new:')) {
    const name = prompt('Tên game mới:', 'Game mới của tôi');
    if (name) store.create(name, v.slice(6));
  } else if (v === '__import') {
    $('#import-file').click();
  } else store.open(v);
  renderProjects();
});
$('#import-file').addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  e.target.value = '';
  if (!file) return;
  try {
    store.adopt(JSON.parse(await file.text()));
  } catch (err) {
    alert(`File không hợp lệ: ${err.message}`);
  }
  renderProjects();
});
$('#btn-duplicate').addEventListener('click', () => {
  store.duplicate();
  renderProjects();
});
$('#btn-delete').addEventListener('click', () => {
  if (!confirm(`Xoá dự án "${store.project.name}" khỏi trình duyệt này? (Nên lưu file .json trước.)`)) return;
  store.remove(store.project.id);
  store.boot();
  renderProjects();
});

store.on((reason) => {
  if (reason === 'saved') status.textContent = `Đã lưu ${new Date().toLocaleTimeString('vi-VN')}`;
  else if (reason === 'open') {
    playOverride = null;
    render(tab);
  } else status.textContent = 'Đang lưu…';
});

store.boot();
renderProjects();
show(TABS.some(([id]) => id === tab) ? tab : 'project');
window.TG_EDITOR = { store, show };
