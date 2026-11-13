// Trình biên tập TG Studio Web: trang bắt đầu, các tab chỉnh sửa, tài nguyên, kiểm tra, chơi thử, xuất game, hướng dẫn.
import { assetsPanel } from './assets.js';
import { clearCodeRuntime, codeIssues, codeMessage, codePanel } from './code.js';
import { checkProject, summary } from './check.js';
import { buildGameZip, slugify } from './export.js';
import { biomesPanel, enemiesPanel, heroPanel, upgradesPanel, weaponsPanel } from './forms.js';
import { guidePanel, sectionsForTab, visualStep } from './guide.js';
import { visualForTab, VISUAL_STEPS } from './guide-steps.js';
import { endTour, openPalette, startTour, tourDone } from './tour.js';
import { spritePanel } from './sprite.js';
import { campaignPanel } from './campaign.js';
import { wizardPanel } from './wizard.js';
import { libraryPanel } from './library.js';
import { homePanel } from './home.js';
import { rulesPanel } from './rules.js';
import { projectsPanel } from './projects.js';
import { aiPanel, prefillAI } from './ai-panel.js';
import { aiReady, checkServerAI } from './ai.js';
import { createRoomEditor } from './rooms.js';
import { mapPanel } from './mapdraw.js';
import { heroStudio, testArena } from './studio.js';
import { genreHeader } from './genre.js';
import { download, store } from './store.js';
import { h } from './ui.js';
import { themePreview } from './forms.js';
import { deflateSync, strToU8 } from '../vendor/fflate.js';

const TABS = [
  ['home', '🏠 Trang chủ'],
  ['projects', '📁 Dự án của tôi'],
  ['wizard', '✨ Trợ lý tạo game'],
  ['ai', '🤖 Trợ lý AI (Gemini)'],
  ['project', '🧍 Nhân vật chính'],
  ['sprite', '🎨 Xưởng nhân vật'],
  ['library', '📚 Thư viện'],
  ['rooms', '🧱 Bản đồ'],
  ['biomes', '🌋 Vùng đất'],
  ['campaign', '🗺 Chiến dịch'],
  ['enemies', '👹 Kẻ địch'],
  ['weapons', '⚔ Vũ khí & kỹ năng'],
  ['upgrades', '⚒ Lò Rèn'],
  ['assets', '🖼 Tài nguyên'],
  ['code', '💻 Xưởng mã (lập trình)'],
  ['rules', '🧪 Thể loại & luật chơi'],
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
let playNote = null; // câu giải thích khi chơi thử một phần game
let drawerMode = null; // 'help' | 'check'
let guideFocus = null;

const paneEls = Object.fromEntries(TABS.map(([id]) => [id, h('div', { class: `pane pane-${id}`, hidden: true })]));
panes.append(...Object.values(paneEls));

// Giữ nguyên vị trí cuộn khi một tab vẽ lại (sau mỗi lần chọn / sửa) - không nhảy về đầu trang.
const SCROLLERS = '.main, .side, .px-main, .px-stage, .room-main, .canvas-wrap, .lib-parts, .part-grid';
for (const el of Object.values(paneEls)) {
  const replace = el.replaceChildren.bind(el);
  el.replaceChildren = (...nodes) => {
    const saved = [...el.querySelectorAll(SCROLLERS)].map((n, i) => ({ key: `${n.className}|${i}`, top: n.scrollTop, left: n.scrollLeft }));
    replace(...nodes);
    if (!saved.length) return;
    const restore = () => [...el.querySelectorAll(SCROLLERS)].forEach((n, i) => {
      const s = saved.find((x) => x.key === `${n.className}|${i}`) ?? saved[i];
      if (s && (s.top || s.left)) {
        n.scrollTop = s.top;
        n.scrollLeft = s.left;
      }
    });
    restore();
    requestAnimationFrame(restore); // sau khi ảnh / canvas có kích thước thật
  };
}
// thanh điều hướng chia nhóm theo các bước làm game
const GROUPS = [
  ['Bắt đầu', ['home', 'projects', 'wizard', 'ai']],
  ['① Thể loại', ['rules']],
  ['② Nhân vật', ['project', 'sprite', 'library']],
  ['③ Bản đồ', ['rooms', 'biomes']],
  ['④ Kẻ địch', ['enemies']],
  ['⑤ Nội dung', ['campaign', 'weapons', 'upgrades']],
  ['⑥ Hoàn thiện', ['play', 'export', 'guide']],
  ['⑦ Lập trình', ['code']],
  ['Nâng cao', ['assets']],
];
/** Các bước làm game (thanh bước dưới thanh "Đang làm game"). */
const STEPS = [
  { id: 'rules', label: 'Thể loại & luật', tabs: ['rules'] },
  { id: 'project', label: 'Nhân vật', tabs: ['project', 'sprite', 'library'] },
  { id: 'rooms', label: 'Bản đồ', tabs: ['rooms', 'biomes'] },
  { id: 'enemies', label: 'Kẻ địch', tabs: ['enemies'] },
  { id: 'campaign', label: 'Nội dung', tabs: ['campaign', 'weapons', 'upgrades'] },
  { id: 'play', label: 'Chơi thử & xuất bản', tabs: ['play', 'export'] },
];
nav.replaceChildren(...GROUPS.flatMap(([title, ids]) => [
  h('div', { class: 'nav-group', 'data-group': title }, title),
  ...ids.map((id) => h('button', { type: 'button', class: 'tab', 'data-tab': id, onclick: () => show(id) }, TAB_NAMES[id])),
]));
const tabButtons = () => [...nav.querySelectorAll('.tab')];

const changed = (reason) => store.changed(reason);
let roomsBuilt = false;
let mapMode = localStorage.getItem('tg-web.mapMode') || 'rooms';
const roomsBar = h('div', { class: 'map-modes' });
const roomsBody = h('div', { class: 'pane-body' });
const makeRoomEditor = () => createRoomEditor(roomsBody, {
  getProject: () => store.project,
  onChange: () => changed('rooms'),
  onPlayRoom: (room) => {
    playOverride = testProjectForRoom(room);
    playNote = null;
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

/** Chơi thử một phần game (sân tập, một vùng, một kẻ địch...) kèm câu giải thích. */
function playTest(project, note) {
  playOverride = project;
  playNote = note;
  show('play');
}
function testHero() {
  playTest(testArena(store.project), `Sân tập: đang thử nhân vật "${store.project.hero.name}" (màn ngắn, ít kẻ địch). `);
}
function testGenre() {
  const t = structuredClone(store.project);
  t.campaign.enabled = false;
  playTest(t, `Đang thử cách chơi${store.project.meta?.genreName ? ` "${store.project.meta.genreName}"` : ''} (chơi tự do qua các vùng). `);
}
/** Nút "Thử ngay" theo bước đang làm. */
function testCurrent() {
  const p = store.project;
  if (tab === 'rules') return testGenre();
  if (['project', 'sprite', 'library'].includes(tab)) return testHero();
  if (tab === 'rooms' || tab === 'biomes') return playTest(testArena(p, { keepMap: true }), `Đang thử vùng "${p.biomes[0].name}". `);
  if (tab === 'enemies') return playTest(testArena(p), 'Sân tập: thử các kẻ địch của vùng 1. ');
  playOverride = null;
  playNote = null;
  show('play');
}

function show(id) {
  // rời tab Chơi thử: tắt hẳn game (không chạy ngầm, không phát nhạc)
  if (id !== 'play' && frame) {
    paneEls.play.replaceChildren();
    frame = null;
  }
  tab = id;
  syncDock();
  // ghi nhớ các bước đã ghé (cho thanh bước)
  const step = STEPS.find((st) => st.tabs.includes(id));
  if (step && store.project && !store.project.meta?.visited?.[step.id]) {
    store.project.meta = { ...store.project.meta, visited: { ...store.project.meta?.visited, [step.id]: true } };
    store.saveNow();
  }
  localStorage.setItem('tg-web.tab', id);
  for (const button of tabButtons()) button.classList.toggle('active', button.dataset.tab === id);
  document.body.dataset.tab = id;
  for (const [key, el] of Object.entries(paneEls)) el.hidden = key !== id;
  render(id);
  renderContext();
  if (drawerMode === 'help') openHelp();
}

function render(id) {
  const p = store.project;
  const el = paneEls[id];
  if (id === 'home') renderHome(el);
  else if (id === 'project') heroStudio(el, p, (r) => {
    changed(r);
    if (r === 'name') renderProjects();
  }, { onTest: testHero, go: show });
  else if (id === 'rooms') {
    // tab Bản đồ: (màn hình ngang) phòng ghép ngẫu nhiên hoặc vẽ cả bản đồ; (nhìn từ trên) vẽ cả bản đồ
    const td = p.genre === 'topdown';
    const hand = td || mapMode === 'hand';
    roomsBar.replaceChildren(
      ...(td ? [h('span', { class: 'muted small' }, 'Hầm ngục nhìn từ trên: mặc định tạo tự động mỗi lần chơi - hoặc vẽ cả bản đồ cho từng vùng dưới đây.')] : [
        h('button', { type: 'button', class: `seg${hand ? '' : ' active'}`, 'data-map-mode': 'rooms', onclick: () => ((mapMode = 'rooms'), localStorage.setItem('tg-web.mapMode', 'rooms'), render('rooms')) }, '🧩 Phòng ghép ngẫu nhiên'),
        h('button', { type: 'button', class: `seg${hand ? ' active' : ''}`, 'data-map-mode': 'hand', onclick: () => ((mapMode = 'hand'), localStorage.setItem('tg-web.mapMode', 'hand'), render('rooms')) }, '🗺 Vẽ cả bản đồ'),
        h('span', { class: 'muted small' }, hand ? 'Tự vẽ toàn bộ màn chơi của một vùng đất.' : 'Vẽ các mẫu phòng 24×14 - game ghép ngẫu nhiên thành bản đồ mới mỗi lần chơi.'),
      ]),
    );
    el.replaceChildren(roomsBar, roomsBody);
    if (hand) {
      roomsBuilt = false;
      mapPanel(roomsBody, p, changed, { go: show, onPlay: (bi) => {
        const t = structuredClone(p);
        t.biomes = [{ ...t.biomes[bi], useMap: true }];
        t.campaign.enabled = false;
        playOverride = t;
        playNote = `Đang chơi thử bản đồ vẽ tay của vùng "${p.biomes[bi].name}". `;
        show('play');
      } });
    } else {
      if (!roomsBuilt) {
        roomEditor = makeRoomEditor();
        roomsBuilt = true;
      }
      roomEditor.refresh();
    }
  }
  else if (id === 'biomes') biomesPanel(el, p, changed);
  else if (id === 'enemies') enemiesPanel(el, p, changed, { onTest: (eid) => playTest(testArena(p, { enemyId: eid }), `Sân tập: đang thử đánh "${p.enemies[eid]?.name}". `) });
  else if (id === 'weapons') weaponsPanel(el, p, changed);
  else if (id === 'upgrades') upgradesPanel(el, p, changed);
  else if (id === 'assets') assetsPanel(el, p, changed);
  else if (id === 'code') {
    const open = codeOpen;
    codeOpen = null;
    codePanel(el, p, changed, { go: show, open, onPlay: () => ((playOverride = null), (playNote = null), show('play')) });
  }
  else if (id === 'sprite') spritePanel(el, p, changed);
  else if (id === 'rules') rulesPanel(el, p, changed, { header: (redraw) => genreHeader(p, { replace: (q) => store.replace(q), changed, onTest: testGenre, redraw, go: show }) });
  else if (id === 'projects') projectsPanel(el, { store, actions: homeActions, onChange: renderProjects });
  else if (id === 'ai') aiPanel(el, { store, changed, show, adopt: (project) => (store.adopt(project), renderProjects(), show(project.campaign?.enabled ? 'campaign' : 'project')) });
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
    guidePanel(el, show, guideFocus, { onTour: runTour });
    guideFocus = null;
  }
}

// ---------------------------------------------------------------- trang bắt đầu
const homeActions = {
  create(name, templateId) {
    store.create(name, templateId);
    renderProjects();
    // game trống: làm từng bước từ bước 1 (thể loại); mẫu có chiến dịch: mở chiến dịch; mẫu khác: nhân vật
    show(String(templateId).startsWith('blank') ? 'rules' : store.project.campaign?.enabled ? 'campaign' : 'project');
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
    render(tab);
  },
  remove(id) {
    const entry = store.list().find((p) => p.id === id);
    if (!confirm(`Xoá dự án "${entry?.name ?? id}" khỏi trình duyệt này? Không hoàn tác được (nên lưu file .json trước).`)) return;
    removeProject(id);
    render(tab);
  },
  importFile: () => $('#import-file').click(),
  go: (t) => show(t),
  /** Trang chủ: gõ ý tưởng -> mở Trợ lý AI và tạo game ngay. */
  aiIdea(text) {
    prefillAI('game', text);
    show('ai');
    requestAnimationFrame(() => {
      const card = document.querySelector('[data-ai="game"]');
      card?.scrollIntoView({ block: 'center' });
      if (aiReady()) card?.querySelector('[data-ai-run="game"]')?.click();
    });
  },
  /** Tiếp tục: mở bước đầu tiên chưa làm. */
  resume() {
    const p = store.project;
    const st = STEPS.find((x) => !(x.id === 'play' ? p.meta?.playtested : p.meta?.visited?.[x.id]));
    show(st?.id ?? 'play');
  },
  guide(id) {
    guideFocus = `v:${id}`;
    show('guide');
  },
};
function renderHome(el) {
  const p = store.project;
  const steps = progressSteps(p);
  const art = themePreview(p.genre === 'topdown' ? 'dungeon' : p.biomes[0]?.theme ?? 'dungeon', 160, 90);
  art.classList.add('continue-art');
  homePanel(el, { list: store.list(), currentId: p.id, actions: homeActions, current: { name: p.name, done: steps.filter((x) => x[1]).length, total: steps.length, next: steps.find((x) => !x[1])?.[0].replace(/^Đã /, ''), art } });
}
function removeProject(id) {
  store.remove(id);
  if (store.project.id === id && !store.reopen()) store.create('Game mới của tôi', 'platformer');
  renderProjects();
}

// ---------------------------------------------------------------- kiểm tra logic
const LEVEL = { error: '❌', warn: '⚠', tip: '💡' };
let checkTimer = null;
const issues = () => [...checkProject(store.project), ...codeIssues(store.project)];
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
  const vis = visualForTab(tab);
  $('#drawer-title').textContent = `Trợ giúp: ${plainName(tab)}`;
  $('#drawer-body').replaceChildren(
    ...(vis ? [visualStep(vis, { compact: true })] : []),
    h('button', { type: 'button', class: 'btn small', onclick: () => (closeDrawer(), runTour()) }, '🎓 Hướng dẫn nhanh trên giao diện'),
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
  if (!store.project.meta?.playtested) {
    store.project.meta = { ...store.project.meta, playtested: true }; // đánh dấu tự động: không tạo bước hoàn tác
    renderContext();
  }
  store.saveNow();
  const s = summary(issues());
  const note = playOverride ? h('div', { class: 'banner' }, playNote ?? 'Đang chơi thử một phòng (màn rút gọn). ', h('button', { class: 'btn small', type: 'button', onclick: () => ((playOverride = null), (playNote = null), renderPlay(el)) }, 'Chơi cả game')) : null;
  const errorNote = s.errors ? h('div', { class: 'banner bad' }, `Game có ${s.errors} lỗi có thể làm hỏng lượt chơi. `, h('button', { class: 'btn small', type: 'button', onclick: openCheck }, 'Xem lỗi')) : null;
  const stageQuery = playStage ? `&stage=${encodeURIComponent(playStage)}` : '';
  playStage = null;
  clearCodeRuntime(); // lỗi mã của lần chơi trước
  frame = h('iframe', { class: 'play-frame', src: `play.html?embed=1${stageQuery}&t=${Date.now()}`, title: 'Chơi thử', allow: 'fullscreen; gamepad; autoplay' });
  frame.addEventListener('load', () => frame.contentWindow?.focus());
  el.replaceChildren(
    h('div', { class: 'play-bar' },
      h('strong', {}, store.project.name),
      h('span', { class: 'muted' }, store.project.genre === 'topdown'
        ? 'Bấm vào khung game: WASD đi, chuột ngắm, J/chuột trái chém, K/chuột phải bắn, Space lướt, Q bình máu, E tương tác, Esc tạm dừng.'
        : 'Bấm vào khung game rồi dùng bàn phím: A/D đi, Space nhảy, giữ S (↓) nhảy xuống bục, J chém, K kỹ năng, L lăn, Q bình máu, E lấy đồ / tương tác, Esc tạm dừng.'),
      h('span', { class: 'spacer' }),
      h('button', { class: 'btn', type: 'button', onclick: () => renderPlay(el) }, '↻ Chơi lại'),
      h('button', { class: 'btn', type: 'button', onclick: () => frame.requestFullscreen?.() }, '⛶ Toàn màn hình'),
    ),
    ...[note, errorNote].filter(Boolean),
    h('div', { class: 'play-wrap' }, frame),
  );
}
// lỡ bấm ra ngoài khung game (nút, thanh công cụ): phím chơi vẫn điều khiển game, không cuộn trang / bấm lại nút "Chơi lại"
const GAME_KEYS = /^(Arrow|Key[ADWSZXCJKLVQHEFP]$|Space$|Shift)/;
for (const type of ['keydown', 'keyup']) {
  document.addEventListener(type, (e) => {
    if (tab !== 'play' || !frame?.contentWindow || !GAME_KEYS.test(e.code) || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target.closest?.('input, textarea, select, [contenteditable]') || drawerMode) return;
    e.preventDefault();
    frame.contentWindow.dispatchEvent(new KeyboardEvent(type, { code: e.code, key: e.key, repeat: e.repeat }));
    if (type === 'keydown') frame.focus();
  });
}
// mở Xưởng mã tại một file (nút "</> Mã" ở các tab khác)
let codeOpen = null;
window.addEventListener('tg-open-code', (e) => {
  codeOpen = e.detail;
  show('code');
});
// lỗi mã / tg.log gửi về từ khung chơi thử
window.addEventListener('message', (e) => {
  if (e.data?.type !== 'tg-code' || (e.source !== frame?.contentWindow && e.source !== dockFrame?.contentWindow)) return;
  codeMessage(e.data);
  if (e.data.kind === 'error' && tab === 'play' && !paneEls.play.querySelector('.code-error-banner')) {
    paneEls.play.querySelector('.play-bar')?.after(h('div', { class: 'banner bad code-error-banner' },
      `⚠ Mã ${e.data.path}${e.data.line ? ` dòng ${e.data.line}` : ''} bị lỗi khi chạy: ${e.data.message} `,
      h('button', { class: 'btn small', type: 'button', onclick: () => ((codeOpen = e.data.path), show('code')) }, 'Mở Xưởng mã')));
  }
});
window.addEventListener('message', (e) => {
  if (e.data?.type !== 'tg-ready') return;
  if (frame && e.source === frame.contentWindow) frame.contentWindow.postMessage({ type: 'tg-project', project: playOverride ?? store.project }, '*');
  else if (dockFrame && e.source === dockFrame.contentWindow) dockFrame.contentWindow.postMessage({ type: 'tg-project', project: store.project }, '*');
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
          store.project.meta = { ...store.project.meta, exported: true };
          store.saveNow();
          renderContext();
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
// menu "⋯" của dự án: tự đóng sau khi chọn
const projectMenu = $('#project-menu');
projectMenu.addEventListener('click', (e) => e.target.closest('.menu-list button') && projectMenu.removeAttribute('open'));
document.addEventListener('click', (e) => !e.target.closest('#project-menu') && projectMenu.removeAttribute('open'));
const saveJson = () => download(`${slugify(store.project.name)}.tgproject.json`, JSON.stringify(store.project, null, 2), 'application/json');
$('#btn-save-json').addEventListener('click', saveJson);
$('#btn-open-json').addEventListener('click', () => $('#import-file').click());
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
    renderProjects(); // ô chọn dự án luôn khớp dự án đang mở
  } else if (reason === 'history') {
    render(tab);
    renderProjects();
  } else status.textContent = 'Đang lưu…';
  if (reason !== 'saved') {
    clearTimeout(checkTimer);
    checkTimer = setTimeout(updateCheckBadge, reason === 'open' ? 0 : 350);
  }
});

// ---------------------------------------------------------------- hướng dẫn nhanh + tìm nhanh (Ctrl+K)
function runTour() {
  closeDrawer();
  startTour({ beforeStep: (st) => {
    if (st.sel === '.paths' && tab !== 'home') show('home');
    if (['#stepper', '.ctx-progress', '#btn-check', '#btn-undo'].includes(st.sel) && !STEPS.some((x) => x.tabs.includes(tab))) show('project');
  } });
}
$('#btn-tour').addEventListener('click', runTour);
const groupOf = (id) => GROUPS.find(([, ids]) => ids.includes(id))?.[0] ?? '';
function paletteItems() {
  return [
    ...TABS.map(([id, label]) => ({ label, hint: `${groupOf(id)} · mở tab`, run: () => show(id) })),
    { label: '▶ Thử ngay phần đang làm', hint: 'chơi thử', run: testCurrent },
    { label: '🧍 Thử nhân vật trong sân tập', hint: 'chơi thử nhân vật', run: testHero },
    { label: '🧪 Thử cách chơi (thể loại)', hint: 'chơi thử thể loại luật', run: testGenre },
    { label: '⇆ Chia đôi màn hình (vừa sửa vừa xem)', hint: 'xem trước', run: toggleDock },
    { label: '📱 Chơi thử trên điện thoại', hint: 'link điện thoại', run: openPhone },
    { label: '✅ Kiểm tra lỗi logic', hint: 'soát lỗi', run: openCheck },
    { label: '📋 Các bước hoàn thiện game', hint: 'tiến độ', run: openProgress },
    { label: '↶ Hoàn tác', hint: 'Ctrl+Z', run: () => store.undo() },
    { label: '💾 Lưu file dự án (.json)', hint: 'tải về sao lưu', run: saveJson },
    { label: '⤓ Mở file dự án (.json)', hint: 'nhập', run: () => $('#import-file').click() },
    { label: '⧉ Nhân bản dự án', hint: 'bản sao', run: () => (store.duplicate(), renderProjects()) },
    { label: '＋ Game trống mới (màn hình ngang)', hint: 'tạo mới', run: () => homeActions.create('Game của tôi', 'blank-platformer') },
    { label: '＋ Game trống mới (nhìn từ trên)', hint: 'tạo mới', run: () => homeActions.create('Game của tôi', 'blank-topdown') },
    { label: '🎓 Hướng dẫn nhanh trên giao diện', hint: 'tour', run: runTour },
    ...VISUAL_STEPS.map((s) => ({ label: `🖼 Hướng dẫn bằng hình: ${s.title}`, hint: 'hướng dẫn', run: () => homeActions.guide(s.id) })),
  ];
}
$('#btn-search').addEventListener('click', () => openPalette(paletteItems()));
document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    if (document.querySelector('#palette')) document.querySelector('#palette').remove();
    else openPalette(paletteItems());
  }
  if (e.key === 'Escape' && document.querySelector('#tour')) endTour();
});

// ---------------------------------------------------------------- chế độ đơn giản / nâng cao
const SIMPLE_TABS = new Set(['home', 'projects', 'wizard', 'ai', 'rules', 'project', 'sprite', 'library', 'rooms', 'biomes', 'campaign', 'enemies', 'play', 'export', 'guide', 'code']);
let mode = localStorage.getItem('tg-web.mode') || 'simple';
const modeButton = $('#btn-mode');
function applyMode() {
  for (const b of tabButtons()) b.hidden = mode === 'simple' && !SIMPLE_TABS.has(b.dataset.tab);
  // nhóm "Nâng cao" trong chế độ đơn giản: hiện một nút mở khoá thay cho các tab
  for (const g of nav.querySelectorAll('.nav-group')) {
    const ids = GROUPS.find(([t]) => t === g.dataset.group)[1];
    const allHidden = ids.every((id) => mode === 'simple' && !SIMPLE_TABS.has(id));
    g.classList.toggle('locked', allHidden);
    g.textContent = allHidden ? `🔒 ${g.dataset.group} - bấm để mở` : g.dataset.group;
    g.onclick = allHidden ? () => modeButton.click() : null;
  }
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

// ---------------------------------------------------------------- thanh "đang làm game": tiến độ + thao tác nhanh
const context = $('#context');
/** Danh sách việc để hoàn thiện một game (tiêu chí thật, tự cập nhật). */
function progressSteps(p) {
  const defaultName = /^(game trống|game mới|game của tôi)/i.test(p.name);
  const kinds = Object.values(p.enemies).filter((e) => !String(e.archetype).includes('boss') && e.archetype !== 'warden').length;
  const stages = p.campaign?.enabled ? p.campaign.chapters.reduce((n, c) => n + c.stages.length, 0) : 0;
  return [
    ['Đặt tên và cốt truyện', !defaultName && (p.description ?? '').length > 15, 'project'],
    ['Nhân vật có hình riêng', Boolean(p.hero.asset) || Object.values(p.assets ?? {}).some((a) => a.drawn) || Object.values(p.enemies).some((e) => e.asset), 'sprite'],
    ['Ít nhất 3 loại kẻ địch', kinds >= 3, 'enemies'],
    ['Có trùm cuối', p.biomes.some((b) => b.boss), 'biomes'],
    ['Nhiều màn chơi (chiến dịch / ≥ 3 vùng)', stages >= 3 || p.biomes.length >= 3, 'campaign'],
    ['Đã chơi thử', Boolean(p.meta?.playtested), 'play'],
    ['Không còn lỗi logic', summary(issues()).errors === 0, 'check'],
    ['Đã xuất bản', Boolean(p.meta?.exported), 'export'],
  ];
}
function renderContext() {
  const p = store.project;
  if (!p) return;
  const steps = progressSteps(p);
  const done = steps.filter((x) => x[1]).length;
  const stages = p.campaign?.enabled ? p.campaign.chapters.reduce((n, c) => n + c.stages.length, 0) : 0;
  const art = themePreview(p.genre === 'topdown' ? 'dungeon' : p.biomes[0]?.theme ?? 'dungeon', 96, 54);
  const next = steps.find((x) => !x[1]);
  context.replaceChildren(
    h('button', { type: 'button', class: 'ctx-game', title: 'Sửa tên, mô tả, nhân vật chính', onclick: () => show('project') },
      art,
      h('span', { class: 'ctx-text' },
        h('small', {}, 'Đang làm game'),
        h('strong', { id: 'ctx-name' }, p.name),
        h('small', { class: 'muted' }, `${p.genre === 'topdown' ? 'Nhập vai nhìn từ trên' : 'Hành động màn hình ngang'} · ${stages ? `${stages} màn chiến dịch` : `${p.biomes.length} vùng`} · ${Object.keys(p.enemies).length} kẻ địch`),
      ),
    ),
    h('button', { type: 'button', class: 'ctx-progress', id: 'ctx-progress', title: 'Xem các bước hoàn thiện', onclick: () => (drawerMode === 'progress' ? closeDrawer() : openProgress()) },
      h('span', {}, `Hoàn thiện ${done}/${steps.length}`),
      h('span', { class: 'bar' }, h('span', { style: `width:${(done / steps.length) * 100}%` })),
      next ? h('small', { class: 'muted' }, `Tiếp theo: ${next[0]}`) : h('small', { class: 'ok-line' }, 'Game đã sẵn sàng!'),
    ),
    stepper(p),
    h('div', { class: 'ctx-actions' },
      h('button', { type: 'button', class: 'btn primary small', onclick: () => show('play') }, '▶ Chơi thử'),
      h('button', { type: 'button', class: `btn small${dockOpen ? ' on' : ''}`, id: 'btn-split', title: 'Chia đôi màn hình: vừa sửa vừa xem game chạy', onclick: toggleDock }, '⇆', h('span', { class: 'lbl' }, ' Chia đôi')),
      h('button', { type: 'button', class: 'btn small', id: 'btn-phone', title: 'Chơi thử trên điện thoại', onclick: () => (drawerMode === 'phone' ? closeDrawer() : openPhone()) }, '📱', h('span', { class: 'lbl' }, ' Điện thoại')),
    ),
  );
}
/** Thanh bước 1 → 6: bước đang làm, bước đã ghé, nút Thử ngay và Bước tiếp. */
function stepper(p) {
  const cur = STEPS.findIndex((st) => st.tabs.includes(tab));
  const done = (st) => (st.id === 'play' ? Boolean(p.meta?.playtested && p.meta?.exported) : Boolean(p.meta?.visited?.[st.id]));
  const next = STEPS[cur + 1];
  return h('div', { class: 'stepper', id: 'stepper' },
    ...STEPS.map((st, i) => h('button', { type: 'button', class: `step${i === cur ? ' current' : ''}${done(st) ? ' done' : ''}`, 'data-step': st.id, onclick: () => show(st.id) },
      h('span', { class: 'step-dot' }, done(st) && i !== cur ? '✓' : String(i + 1)), h('span', { class: 'step-label' }, st.label))),
    cur >= 0 && cur < STEPS.length - 1 ? h('button', { type: 'button', class: 'btn small', id: 'btn-test-step', onclick: testCurrent }, '▶ Thử ngay') : null,
    next ? h('button', { type: 'button', class: 'btn primary small', id: 'btn-next-step', title: `Bước ${cur + 2}: ${next.label}`, onclick: () => show(next.id) }, 'Bước tiếp →') : null,
  );
}

function openProgress() {
  drawerMode = 'progress';
  const steps = progressSteps(store.project);
  $('#drawer-title').textContent = 'Các bước hoàn thiện game';
  $('#drawer-body').replaceChildren(
    h('p', { class: 'muted small' }, 'Danh sách tự cập nhật theo nội dung game. Bấm một bước để làm ngay.'),
    h('div', { class: 'issues' }, ...steps.map(([label, ok, target], i) => h('button', { type: 'button', class: `issue ${ok ? 'done' : 'tip'}`, onclick: () => (target === 'check' ? openCheck() : show(target)) },
      h('span', {}, ok ? '✅' : `${i + 1}.`), h('span', { class: 'grow' }, label), h('small', { class: 'muted' }, ok ? 'Xong' : 'Làm ngay →')))),
  );
  drawer.hidden = false;
}

// chia đôi màn hình: khung game chạy cạnh trình biên tập, tự tải lại sau khi lưu
const dock = $('#dock');
let dockOpen = localStorage.getItem('tg-web.split') === '1';
let dockFrame = null;
let dockTimer = null;
function reloadDock() {
  if (!dockOpen) return;
  dockFrame = h('iframe', { class: 'play-frame dock-play', src: `play.html?embed=1&preview=1&t=${Date.now()}`, title: 'Xem trước', allow: 'fullscreen; gamepad; autoplay' });
  dock.querySelector('.dock-frame').replaceChildren(dockFrame);
}
// đang ở tab Chơi thử thì khung xem trước bị ẩn: dừng nó để hai game không chạy cùng lúc (gây giật)
function syncDock() {
  if (!dockOpen) return;
  if (tab === 'play') {
    if (dockFrame) dock.querySelector('.dock-frame').replaceChildren();
    dockFrame = null;
  } else if (!dockFrame) reloadDock();
}
function toggleDock() {
  dockOpen = !dockOpen;
  localStorage.setItem('tg-web.split', dockOpen ? '1' : '0');
  dock.hidden = !dockOpen;
  document.body.classList.toggle('split', dockOpen);
  if (dockOpen) syncDock();
  else {
    dock.querySelector('.dock-frame').replaceChildren();
    dockFrame = null;
  }
  renderContext();
}
$('#dock-close').addEventListener('click', toggleDock);
$('#dock-reload').addEventListener('click', reloadDock);
store.on((reason) => {
  if (reason !== 'saved' || !dockOpen || !$('#dock-auto').checked || tab === 'play') return;
  clearTimeout(dockTimer);
  dockTimer = setTimeout(reloadDock, 1200);
});

// chơi trên điện thoại: link chứa cả game (nén), mở trên điện thoại là chơi
const b64url = (bytes) => {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
function phoneLink() {
  const data = deflateSync(strToU8(JSON.stringify(store.project)), { level: 9 });
  return `${location.origin}${location.pathname.replace(/[^/]*$/, '')}play.html#p=${b64url(data)}`;
}
function openPhone() {
  drawerMode = 'phone';
  const link = phoneLink();
  const kb = Math.round(link.length / 1024);
  const local = /^(localhost|127\.)/.test(location.hostname);
  const box = h('textarea', { rows: 3, readonly: true, class: 'phone-link' });
  box.value = link;
  const msg = h('span', { class: 'muted small' });
  $('#drawer-title').textContent = 'Chơi thử trên điện thoại';
  $('#drawer-body').replaceChildren(
    h('p', {}, 'Game chạy được trên điện thoại: có cần điều khiển cảm ứng, nút đánh / nhảy / kỹ năng, tự nhắc xoay ngang màn hình.'),
    h('h4', {}, 'Cách 1 - gửi link (nhanh nhất)'),
    h('p', { class: 'small' }, 'Link dưới đây chứa toàn bộ game của bạn. Gửi qua Zalo / Messenger / email rồi mở trên điện thoại là chơi.'),
    box,
    h('div', { class: 'row tight-row' },
      h('button', { type: 'button', class: 'btn primary small', onclick: async () => {
        try {
          await navigator.clipboard.writeText(link);
          msg.textContent = '✓ Đã chép link';
        } catch {
          box.select();
          msg.textContent = 'Bấm Ctrl+C để chép';
        }
      } }, '📋 Chép link'),
      h('a', { class: 'btn small', href: link, target: '_blank', rel: 'noopener' }, '↗ Mở thử'),
      navigator.share ? h('button', { type: 'button', class: 'btn small', onclick: () => navigator.share({ title: store.project.name, url: link }).catch(() => {}) }, '📤 Chia sẻ') : null,
      msg,
    ),
    h('p', { class: 'muted small' }, `Độ dài link: ${kb} KB${kb > 60 ? ' - khá dài vì có hình tự nhập; vài ứng dụng nhắn tin có thể cắt link. Dùng cách 2 nếu không mở được.' : '.'}`),
    local ? h('p', { class: 'warn small' }, '⚠ Bạn đang chạy website trên máy (localhost) nên điện thoại không mở được link này. Dùng bản trên mạng (ví dụ tg-studio-chi.vercel.app) để tạo link.') : null,
    h('h4', {}, 'Cách 2 - xuất bản'),
    h('p', { class: 'small' }, 'Tab ⬇ Xuất game → tải .zip → đưa lên itch.io / GitHub Pages. Game xuất ra cài được như ứng dụng ("Thêm vào màn hình chính").'),
    h('button', { type: 'button', class: 'btn small', onclick: () => show('export') }, 'Mở tab Xuất game →'),
  );
  drawer.hidden = false;
}
store.on((reason) => reason !== 'saved' && setTimeout(renderContext, 0));

await store.boot();
if (dockOpen) {
  dock.hidden = false;
  document.body.classList.add('split');
}
renderContext();
applyMode();
updateUndo();
checkServerAI().then(() => tab === 'ai' && render('ai'));
renderProjects();
updateCheckBadge();
show(TABS.some(([id]) => id === tab) ? tab : 'home');
// lần đầu mở website: tự chạy hướng dẫn nhanh
if (!tourDone() && !/[?&]notour/.test(location.search)) setTimeout(() => !tourDone() && runTour(), 700);
window.TG_EDITOR = { store, show, checkProject: () => checkProject(store.project), openCheck, openHelp, runTour, endTour, openPalette: () => openPalette(paletteItems()) };
