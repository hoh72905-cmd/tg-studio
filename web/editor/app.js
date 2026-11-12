// Trình biên tập TG Studio Web: trang bắt đầu, các tab chỉnh sửa, tài nguyên, kiểm tra, chơi thử, xuất game, hướng dẫn.
import { assetsPanel } from './assets.js';
import { checkProject, summary } from './check.js';
import { buildGameZip, slugify } from './export.js';
import { biomesPanel, enemiesPanel, heroPanel, upgradesPanel, weaponsPanel } from './forms.js';
import { guidePanel, sectionsForTab } from './guide.js';
import { spritePanel } from './sprite.js';
import { campaignPanel } from './campaign.js';
import { wizardPanel } from './wizard.js';
import { libraryPanel } from './library.js';
import { homePanel } from './home.js';
import { createRoomEditor } from './rooms.js';
import { download, store } from './store.js';
import { h } from './ui.js';

const TABS = [
  ['home', '🏠 Bắt đầu'],
  ['wizard', '✨ Trợ lý tạo game'],
  ['project', '🎮 Game & nhân vật'],
  ['sprite', '🎨 Xưởng nhân vật'],
  ['library', '📚 Thư viện'],
  ['rooms', '🧱 Bản đồ'],
  ['biomes', '🌋 Vùng đất'],
  ['campaign', '🗺 Chiến dịch'],
  ['enemies', '👹 Kẻ địch'],
  ['weapons', '⚔ Vũ khí & kỹ năng'],
  ['upgrades', '⚒ Lò Rèn'],
  ['assets', '🖼 Tài nguyên'],
  ['play', '▶ Chơi thử'],
  ['export', '⬇ Xuất game'],
  ['guide', '📖 Hướng dẫn'],
];
const TAB_NAMES = Object.fromEntries(TABS);
const plainName = (id) => TAB_NAMES[id]?.replace(/^\S+\s/, '') ?? '';

const $ = (s) => document.querySelector(s);
const nav = $('#tabs');
const panes = $('#panes');
const status = $('#save-status');
const projectSelect = $('#project-select');
const drawer = $('#drawer');
const checkButton = $('#btn-check');
let tab = localStorage.getItem('tg-web.tab') || 'home';
let playOverride = null;
let playStage = null; // chơi thử một màn của chiến dịch
let drawerMode = null; // 'help' | 'check'
let guideFocus = null;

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
  if (drawerMode === 'help') openHelp();
}

function render(id) {
  const p = store.project;
  const el = paneEls[id];
  if (id === 'home') renderHome(el);
  else if (id === 'project') heroPanel(el, p, (r) => {
    changed(r);
    if (r === 'name') renderProjects();
  });
  else if (id === 'rooms') {
    if (p.genre === 'topdown') {
      el.replaceChildren(h('section', { class: 'main wide' }, h('section', { class: 'card' },
        h('h3', {}, 'Hầm ngục tạo tự động'),
        h('p', {}, 'Thể loại nhìn từ trên tạo hầm ngục mới mỗi lần chơi bằng thư viện mã nguồn mở rot.js: phòng nối với nhau bằng hành lang, quái vật, rương, thùng gỗ và bệ vũ khí được rải ngẫu nhiên, phòng xa nhất có cửa xuống tầng (hoặc trùm ở tầng cuối).'),
        h('p', { class: 'muted' }, 'Chỉnh độ rộng hầm ngục, mật độ quái và trùm ở tab Vùng đất. Muốn tự vẽ từng phòng, hãy tạo dự án thể loại màn hình ngang.'),
        h('button', { class: 'btn', type: 'button', onclick: () => show('biomes') }, 'Mở tab Vùng đất →'),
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
  else if (id === 'assets') assetsPanel(el, p, changed);
  else if (id === 'sprite') spritePanel(el, p, changed);
  else if (id === 'library') libraryPanel(el, p, changed, { go: show });
  else if (id === 'wizard') wizardPanel(el, { onCreate: (project) => {
    store.adopt(project);
    renderProjects();
    show('campaign');
  } });
  else if (id === 'campaign') campaignPanel(el, p, changed, { onPlayStage: (stageId) => {
    playStage = stageId;
    show('play');
  } });
  else if (id === 'play') renderPlay(el);
  else if (id === 'export') renderExport(el);
  else if (id === 'guide') {
    guidePanel(el, show, guideFocus);
    guideFocus = null;
  }
}

// ---------------------------------------------------------------- trang bắt đầu
const homeActions = {
  create(name, templateId) {
    store.create(name, templateId);
    renderProjects();
    show(store.project.campaign?.enabled ? 'campaign' : 'project');
  },
  open(id) {
    store.open(id);
    renderProjects();
    show('project');
  },
  duplicate(id) {
    if (id !== store.project.id) store.open(id);
    store.duplicate();
    renderProjects();
    render('home');
  },
  remove(id) {
    const entry = store.list().find((p) => p.id === id);
    if (!confirm(`Xoá dự án "${entry?.name ?? id}" khỏi trình duyệt này? Không hoàn tác được (nên lưu file .json trước).`)) return;
    removeProject(id);
    render('home');
  },
  importFile: () => $('#import-file').click(),
  go: (t) => show(t),
};
function renderHome(el) {
  homePanel(el, { list: store.list(), currentId: store.project.id, actions: homeActions });
}
function removeProject(id) {
  store.remove(id);
  if (store.project.id === id && !store.reopen()) store.create('Game mới của tôi', 'platformer');
  renderProjects();
}

// ---------------------------------------------------------------- kiểm tra logic
const LEVEL = { error: '❌', warn: '⚠', tip: '💡' };
let checkTimer = null;
const issues = () => checkProject(store.project);
function updateCheckBadge() {
  const s = summary(issues());
  checkButton.classList.toggle('bad', s.errors > 0);
  checkButton.classList.toggle('meh', !s.errors && s.warns > 0);
  checkButton.textContent = s.errors ? `❌ ${s.errors} lỗi` : s.warns ? `⚠ ${s.warns} cảnh báo` : '✅ Không có lỗi';
  if (drawerMode === 'check') openCheck();
}
function issueList(list) {
  if (!list.length) return h('p', { class: 'ok-line' }, '✓ Không tìm thấy lỗi nào. Game sẵn sàng để chơi thử và xuất bản.');
  return h('div', { class: 'issues' }, ...list.map((i) => h('button', { type: 'button', class: `issue ${i.level}`, onclick: () => show(i.tab), title: `Mở tab ${plainName(i.tab)}` },
    h('span', {}, LEVEL[i.level]),
    h('span', { class: 'grow' }, i.text),
    h('small', { class: 'muted' }, plainName(i.tab)),
  )));
}
function openCheck() {
  drawerMode = 'check';
  const list = issues();
  const s = summary(list);
  $('#drawer-title').textContent = 'Kiểm tra game';
  $('#drawer-body').replaceChildren(
    h('p', { class: 'muted small' }, `${s.errors} lỗi · ${s.warns} cảnh báo · ${s.tips} gợi ý. Bấm vào một dòng để tới chỗ sửa.`),
    issueList(['error', 'warn', 'tip'].flatMap((lv) => list.filter((i) => i.level === lv))),
  );
  drawer.hidden = false;
}

// ---------------------------------------------------------------- trợ giúp
function openHelp() {
  drawerMode = 'help';
  const sections = sectionsForTab(tab);
  $('#drawer-title').textContent = `Trợ giúp: ${plainName(tab)}`;
  $('#drawer-body').replaceChildren(
    ...sections.map((s) => h('article', { class: 'help-section' }, h('h4', {}, s.title), ...s.body())),
    ...(sections.length ? [] : [h('p', {}, 'Xem hướng dẫn đầy đủ ở tab 📖 Hướng dẫn.')]),
    h('button', { type: 'button', class: 'btn', onclick: () => {
      guideFocus = sections[0]?.id ?? null;
      closeDrawer();
      show('guide');
    } }, '📖 Mở hướng dẫn đầy đủ'),
  );
  drawer.hidden = false;
}
function closeDrawer() {
  drawerMode = null;
  drawer.hidden = true;
}
$('#drawer-body').addEventListener('click', (e) => {
  const target = e.target.closest('[data-go]');
  if (target) show(target.dataset.go);
});
$('#drawer-close').addEventListener('click', closeDrawer);
$('#btn-help').addEventListener('click', () => (drawerMode === 'help' ? closeDrawer() : openHelp()));
checkButton.addEventListener('click', () => (drawerMode === 'check' ? closeDrawer() : openCheck()));
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && drawerMode && !e.target.closest?.('input, textarea, select')) closeDrawer();
});

// ---------------------------------------------------------------- chơi thử
let frame = null;
function renderPlay(el) {
  store.saveNow();
  const s = summary(issues());
  const note = playOverride ? h('div', { class: 'banner' }, 'Đang chơi thử một phòng (màn rút gọn). ', h('button', { class: 'btn small', type: 'button', onclick: () => ((playOverride = null), renderPlay(el)) }, 'Chơi cả game')) : null;
  const errorNote = s.errors ? h('div', { class: 'banner bad' }, `Game có ${s.errors} lỗi có thể làm hỏng lượt chơi. `, h('button', { class: 'btn small', type: 'button', onclick: openCheck }, 'Xem lỗi')) : null;
  const stageQuery = playStage ? `&stage=${encodeURIComponent(playStage)}` : '';
  playStage = null;
  frame = h('iframe', { class: 'play-frame', src: `play.html?embed=1${stageQuery}&t=${Date.now()}`, title: 'Chơi thử', allow: 'fullscreen; gamepad; autoplay' });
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
    ...[note, errorNote].filter(Boolean),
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
  const list = issues();
  const s = summary(list);
  el.replaceChildren(h('section', { class: 'main wide' },
    h('section', { class: 'card' },
      h('h3', {}, '1. Kiểm tra trước khi xuất'),
      ...(s.errors || s.warns ? [h('p', {}, `Có ${s.errors} lỗi và ${s.warns} cảnh báo. Nên sửa lỗi trước khi đưa game cho người khác chơi.`)] : []),
      issueList(list.filter((i) => i.level !== 'tip')),
    ),
    h('section', { class: 'card' },
      h('h3', {}, '2. Xuất game thành website'),
      h('p', {}, 'Tải về một file .zip chứa toàn bộ game (engine, hình ảnh, âm thanh, dữ liệu và tài nguyên bạn nhập). Đưa lên mạng là chơi được trên máy tính và điện thoại:'),
      h('ul', {},
        h('li', {}, h('strong', {}, 'itch.io: '), 'tạo dự án loại HTML, tải file .zip lên, chọn "This file will be played in the browser".'),
        h('li', {}, h('strong', {}, 'GitHub Pages / Netlify / Vercel: '), 'giải nén rồi đưa cả thư mục lên làm trang tĩnh.'),
        h('li', {}, 'Mở thẳng index.html bằng cách bấm đúp sẽ không chạy, vì trình duyệt chặn module từ file:// .'),
      ),
      h('div', { class: 'row' },
        h('button', { class: 'btn primary', type: 'button', id: 'export-zip', onclick: async (ev) => {
          if (s.errors && !confirm(`Game còn ${s.errors} lỗi. Vẫn xuất?`)) return;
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
        h('button', { class: 'btn', type: 'button', onclick: () => ((guideFocus = 'export'), show('guide')) }, '📖 Hướng dẫn xuất bản'),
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
  removeProject(store.project.id);
});

store.on((reason) => {
  if (reason === 'saved') status.textContent = `Đã lưu ${new Date().toLocaleTimeString('vi-VN')}`;
  else if (reason === 'open') {
    playOverride = null;
    render(tab);
  } else if (reason === 'history') {
    render(tab);
    renderProjects();
  } else status.textContent = 'Đang lưu…';
  if (reason !== 'saved') {
    clearTimeout(checkTimer);
    checkTimer = setTimeout(updateCheckBadge, reason === 'open' ? 0 : 350);
  }
});

// ---------------------------------------------------------------- chế độ đơn giản / nâng cao
const SIMPLE_TABS = new Set(['home', 'wizard', 'project', 'sprite', 'library', 'rooms', 'biomes', 'campaign', 'enemies', 'play', 'export', 'guide']);
let mode = localStorage.getItem('tg-web.mode') || 'simple';
const modeButton = $('#btn-mode');
function applyMode() {
  for (const b of nav.children) b.hidden = mode === 'simple' && !SIMPLE_TABS.has(b.dataset.tab);
  modeButton.textContent = mode === 'simple' ? '🧭 Đơn giản' : '🛠 Nâng cao';
  modeButton.title = mode === 'simple' ? 'Đang ẩn các tab nâng cao (vũ khí, lò rèn, tài nguyên). Bấm để hiện đủ.' : 'Đang hiện mọi tab. Bấm để chỉ hiện tab cơ bản.';
}
modeButton.addEventListener('click', () => {
  mode = mode === 'simple' ? 'advanced' : 'simple';
  localStorage.setItem('tg-web.mode', mode);
  applyMode();
});

// ---------------------------------------------------------------- hoàn tác / làm lại (toàn dự án)
const undoButton = $('#btn-undo');
const redoButton = $('#btn-redo');
function updateUndo() {
  undoButton.disabled = !store.canUndo;
  redoButton.disabled = !store.canRedo;
}
undoButton.addEventListener('click', () => store.undo());
redoButton.addEventListener('click', () => store.undo(true));
document.addEventListener('keydown', (e) => {
  if (!(e.ctrlKey || e.metaKey)) return;
  const k = e.key.toLowerCase();
  if (k !== 'z' && k !== 'y') return;
  // ô nhập chữ có hoàn tác riêng; vẽ phòng và xưởng nhân vật có hoàn tác riêng trên khung vẽ
  if (e.target.closest?.('input, textarea, select, .px-canvas, .room-canvas')) return;
  if (tab === 'rooms' || tab === 'sprite') return;
  e.preventDefault();
  store.undo(k === 'y' || e.shiftKey);
});
store.on(() => setTimeout(updateUndo, 0));

await store.boot();
applyMode();
updateUndo();
renderProjects();
updateCheckBadge();
show(TABS.some(([id]) => id === tab) ? tab : 'home');
window.TG_EDITOR = { store, show, checkProject: () => checkProject(store.project), openCheck, openHelp };
