// Trình biên tập TG Studio Web: trang bắt đầu, các tab chỉnh sửa, tài nguyên, kiểm tra, chơi thử, xuất game, hướng dẫn.
import { assetsPanel, syncPartAssets } from './assets.js';
import { clearCodeRuntime, codeIssues, codeMessage, codePanel, currentCodePath } from './code.js';
import { focusAbility, forgePanel, forgeTestTarget } from './forge.js';
import { selection } from './selection.js';
import { advisorPanel, bindAdvisor, stopBot } from './advisor.js';
import { labPanel, labRefresh } from './lab.js';
import { heroesPanel } from './heroes.js';
import { mountAccount } from './account.js';
import { checkProject, summary } from './check.js';
import { buildGameZip, slugify } from './export.js';
import { biomesPanel, enemiesPanel, heroPanel, upgradesPanel, weaponsPanel } from './forms.js';
import { guidePanel, sectionsForTab, visualStep } from './guide.js';
import { visualForTab, VISUAL_STEPS } from './guide-steps.js';
import { endTour, openPalette, startTour, tourDone } from './tour.js';
import { openAssetInStudio, spritePanel } from './sprite.js';
import { campaignPanel } from './campaign.js';
import { wizardPanel } from './wizard.js';
import { libraryPanel } from './library.js';
import { homePanel } from './home.js';
import { rulesPanel } from './rules.js';
import { projectsPanel } from './projects.js';
import { aiPanel, prefillAI } from './ai-panel.js';
import { aiReady, checkServerAI } from './ai.js';
import { createRoomEditor } from './rooms.js';
import { mapPanel, setMapBiome } from './mapdraw.js';
import { heroStudio, testArena } from './studio.js';
import { genreHeader } from './genre.js';
import { download, store } from './store.js';
import { field, h } from './ui.js';
import { biomeGenre } from '../runtime/project.js';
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
  ['forge', '⚗ Xưởng kỹ năng'],
  ['heroes', '🦸 Thư viện tướng'],
  ['lab', '🧪 Sàn thử kỹ năng'],
  ['upgrades', '⚒ Lò Rèn'],
  ['assets', '🖼 Tài nguyên'],
  ['code', '💻 Xưởng mã (lập trình)'],
  ['rules', '🧪 Thể loại & luật chơi'],
  ['play', '▶ Chơi thử'],
  ['advisor', '🧠 Cố vấn AI'],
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
let returnTab = null; // trang đang chỉnh trước khi bấm chơi thử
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
    attachResizers(el);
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
/**
 * Thanh kéo giữa các cột của mỗi trang (cột trái / phải - danh sách, bảng thông số, hộp đồ nghề...):
 * kéo để đổi độ rộng theo màn hình, nhớ độ rộng theo trang. Bấm đúp để về mặc định.
 */
function attachResizers(pane) {
  const sides = [...pane.querySelectorAll('.side')].filter((x) => x.closest('.pane') === pane && !x.parentElement.closest('.side'));
  sides.forEach((side, i) => {
    if (side.nextElementSibling?.classList.contains('col-resizer') || side.previousElementSibling?.classList.contains('col-resizer')) return;
    const right = side.classList.contains('right');
    const key = `tg-web.w.${pane.className.replace(/\s+/g, '.')}.${i}`;
    const saved = Number(localStorage.getItem(key));
    if (saved > 120) side.style.width = `${saved}px`;
    const bar = h('div', { class: 'col-resizer', title: 'Kéo để đổi độ rộng · bấm đúp để về mặc định' });
    if (right) side.before(bar);
    else side.after(bar);
    bar.addEventListener('dblclick', () => ((side.style.width = ''), localStorage.removeItem(key)));
    bar.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      bar.setPointerCapture(e.pointerId);
      const x0 = e.clientX;
      const w0 = side.getBoundingClientRect().width;
      document.body.classList.add('resizing');
      const move = (ev) => (side.style.width = `${Math.max(150, Math.min(720, w0 + (right ? -1 : 1) * (ev.clientX - x0)))}px`);
      bar.addEventListener('pointermove', move);
      bar.addEventListener('pointerup', () => {
        bar.removeEventListener('pointermove', move);
        document.body.classList.remove('resizing');
        localStorage.setItem(key, String(Math.round(side.getBoundingClientRect().width)));
      }, { once: true });
    });
  });
}
// ---- cấu trúc trình biên tập: cột trái 8 phần (theo thứ tự làm game) → mỗi phần có các trang con (thẻ trên đầu trang)
const SECTIONS = [
  { id: 'start', icon: '🏠', label: 'Bắt đầu', tabs: ['home', 'projects', 'wizard', 'ai', 'guide'] },
  { id: 'rules', icon: '🧪', label: 'Thể loại & luật', step: 1, tabs: ['rules'] },
  { id: 'project', icon: '🧍', label: 'Nhân vật', step: 2, tabs: ['project', 'sprite', 'library', 'assets'] },
  { id: 'rooms', icon: '🧱', label: 'Bản đồ', step: 3, tabs: ['rooms', 'biomes'] },
  { id: 'enemies', icon: '👹', label: 'Kẻ địch', step: 4, tabs: ['enemies'] },
  { id: 'forge', icon: '✨', label: 'Kỹ năng & cơ chế', step: 5, tabs: ['forge', 'heroes', 'lab', 'weapons', 'code'] },
  { id: 'campaign', icon: '🗺', label: 'Nội dung', step: 6, tabs: ['campaign', 'upgrades'] },
  { id: 'play', icon: '🚀', label: 'Chơi & xuất bản', step: 7, tabs: ['play', 'advisor', 'export'] },
];
const STEPS = SECTIONS.filter((x) => x.step);
const sectionOf = (id) => SECTIONS.find((x) => x.tabs.includes(id)) ?? SECTIONS[0];
/** Trang con: [tên ngắn trên thẻ, tiêu đề, mô tả một dòng]. */
const TAB_INFO = {
  home: ['Trang chủ', 'Trang chủ', 'Chọn cách bắt đầu: AI tạo từ một câu ý tưởng, sửa từ mẫu có sẵn, hoặc làm từ trống theo từng bước.'],
  projects: ['Dự án', 'Dự án của tôi', 'Mở, nhân bản, xoá các game bạn đã làm (lưu trong trình duyệt này).'],
  wizard: ['Trợ lý', 'Trợ lý tạo game', 'Trả lời vài câu hỏi - trợ lý dựng cả game có chiến dịch, sửa tiếp tuỳ ý.'],
  ai: ['AI', 'Trợ lý AI (Gemini)', 'Mô tả bằng lời: AI tạo game, nhân vật, bản đồ, luật chơi, cốt truyện và góp ý thiết kế.'],
  guide: ['Hướng dẫn', 'Hướng dẫn', 'Hướng dẫn bằng hình và hướng dẫn chi tiết cho từng phần.'],
  rules: ['Thể loại & luật', 'Thể loại & luật chơi', 'Chọn kiểu game, mục tiêu mỗi màn và luật chơi (trọng lực, máu, quy tắc "Khi… thì…").'],
  project: ['Nhân vật chính', 'Nhân vật chính', 'Chọn hình, chỉ số, vũ khí và kỹ năng ban đầu của nhân vật.'],
  sprite: ['Xưởng vẽ', 'Xưởng vẽ nhân vật', 'Vẽ pixel, ghép và tự vẽ phụ kiện, làm hoạt ảnh - AI vẽ giúp, sửa tay mọi thứ.'],
  library: ['Thư viện', 'Thư viện hình', 'Hình miễn phí có sẵn: nhân vật, quái, đồ vật - bấm để dùng.'],
  assets: ['Tài nguyên', 'Tài nguyên nhập', 'Nhập hình và âm thanh của riêng bạn (kéo thả file).'],
  rooms: ['Bản đồ', 'Bản đồ', 'Vẽ phòng ghép ngẫu nhiên hoặc cả bản đồ; đặt cơ chế, kẻ địch, đồ vật, trang trí.'],
  biomes: ['Vùng đất', 'Vùng đất', 'Thứ tự các vùng, hình nền, kẻ địch xuất hiện, trùm cuối, nhạc.'],
  enemies: ['Kẻ địch', 'Kẻ địch', 'Hình, chỉ số và kiểu hành vi của từng loại kẻ địch / trùm.'],
  forge: ['Xưởng kỹ năng', 'Xưởng kỹ năng', 'Hộp đồ nghề: lắp các dụng cụ (bắn, nổ, tia, sét, choáng, đốt, hồi máu, chờ, lặp, nếu...) lồng vào nhau thành kỹ năng mới cho nhân vật, kẻ địch, môi trường.'],
  heroes: ['Thư viện tướng', 'Thư viện tướng', '126 bộ kỹ năng có sẵn (21 hệ × 6 vai trò): xem chiêu chạy trực tiếp, lấy cả bộ cho nhân vật, lấy chiêu lẻ về sửa, ghép chiêu của nhiều tướng thành bộ của bạn.'],
  lab: ['Sàn thử kỹ năng', 'Sàn thử kỹ năng', 'Bấm một kỹ năng là xem ngay: nhân vật bất tử tự tung chiêu vào hình nộm; sửa ở Xưởng kỹ năng thì cập nhật ngay.'],
  weapons: ['Vũ khí & kỹ năng', 'Vũ khí & kỹ năng có sẵn', 'Chuỗi đòn của vũ khí (phím J) và các kỹ năng (phím K).'],
  code: ['Xưởng mã', 'Xưởng mã (lập trình)', 'Viết mã cho từng phần để can thiệp sâu - AI viết, sửa, giải thích mã.'],
  campaign: ['Chiến dịch', 'Chiến dịch & cốt truyện', 'Chương, màn, mục tiêu và lời thoại trước / sau mỗi màn.'],
  upgrades: ['Lò Rèn', 'Lò Rèn (nâng cấp)', 'Nâng cấp vĩnh viễn mua bằng Tro giữa các lượt chơi.'],
  play: ['Chơi thử', 'Chơi thử', 'Chơi thử cả game hoặc đúng phần vừa làm.'],
  advisor: ['Cố vấn AI', 'Cố vấn AI: độ khó & phá đảo thử', 'Bảng độ khó theo màn, bot tự chơi phá đảo thử, AI phân tích và đề xuất chỉnh (áp dụng bằng một nút).'],
  export: ['Xuất game', 'Xuất bản game', 'Đóng gói game thành website (.zip) để đưa lên itch.io, GitHub Pages...'],
};
const lastTab = {}; // trang con mở gần nhất của mỗi phần
const tabButtons = () => [...document.querySelectorAll('[data-tab]')];

const changed = (reason) => store.changed(reason);
let roomsBuilt = false;
let mapMode = localStorage.getItem('tg-web.mapMode') || 'hand'; // mặc định: vẽ bản đồ từng vùng / màn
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

/** Dự án tạm để chơi thử một phòng: vào thẳng phòng này (phòng thành bản đồ vẽ tay), không qua chiến dịch / màn ngẫu nhiên. */
function testProjectForRoom(room) {
  const p = structuredClone(store.project);
  p.campaign.enabled = false;
  const rows = room.grid.map((r) => [...r]);
  const H = rows.length;
  const W = rows[0].length;
  const has = (ch) => rows.some((r) => r.includes(ch));
  // ô sàn (trống, bên dưới là đất / bục) đầu tiên từ trái hoặc từ phải
  const floor = (fromRight) => {
    const xs = [...Array(W - 2).keys()].map((i) => i + 1);
    for (const x of fromRight ? xs.reverse() : xs) for (let y = H - 2; y > 0; y--) if (rows[y][x] === '.' && '#='.includes(rows[y + 1]?.[x] ?? '#')) return { x, y };
    return { x: fromRight ? W - 2 : 1, y: 1 };
  };
  if (!has('P')) { const f = floor(false); rows[f.y][f.x] = 'P'; }
  if (!has('D')) { const f = floor(true); rows[f.y][f.x] = 'D'; }
  let biome = { ...p.biomes[0] };
  if (room.kind === 'boss' || has('B')) biome = { ...(p.biomes.find((b) => b.boss) ?? { ...biome, boss: Object.keys(p.enemies).find((k) => ['warden', 'td-boss'].includes(p.enemies[k].archetype)) ?? null }) };
  biome.map = { rows: rows.map((r) => r.join('')) };
  biome.useMap = true;
  p.biomes = [biome];
  return p;
}
/** Chơi thử bản đồ vẽ tay của một vùng (vào thẳng vùng đó). */
function testProjectForMap(bi) {
  const t = structuredClone(store.project);
  t.biomes = [{ ...t.biomes[bi], useMap: Boolean(t.biomes[bi].map) }];
  // "📍 Thử từ ô đang chọn": dời điểm xuất phát (P) tới ô đó
  const m = /^(\d+):(\d+),(\d+)$/.exec(selection.mapStart ?? '');
  const b0 = t.biomes[0];
  if (m && Number(m[1]) === bi && b0.map?.rows) {
    const [x, y] = [Number(m[2]), Number(m[3])];
    const rows = b0.map.rows.map((r) => [...r]);
    if (rows[y]?.[x] && rows[y][x] !== '#') {
      for (const r of rows) for (let i = 0; i < r.length; i++) if (r[i] === 'P') r[i] = '.';
      rows[y][x] = 'P';
      b0.map = { ...b0.map, rows: rows.map((r) => r.join('')) };
    }
  }
  t.campaign.enabled = false;
  return t;
}

/** Chơi thử một phần game (sân tập, một vùng, một kẻ địch...) kèm câu giải thích. project = null: chơi cả game. */
function playTest(project, note) {
  playOverride = project;
  playNote = project ? note : null;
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
/** Thử với vũ khí / kỹ năng ban đầu đổi thành mục đang chọn. */
function testWith(kind, id) {
  const t = testArena(store.project);
  if (kind === 'weapon' && t.weapons[id]) t.hero.startWeapon = id;
  if (kind === 'skill' && t.skills[id]) t.hero.startSkill = id;
  return t;
}
/**
 * Phần đang làm ở trang hiện tại → { label, build() → dự án để chơi thử (null = cả game), note, stage }.
 * Dùng cho nút "▶ Thử…" và khung xem song song (luôn hiện đúng phần đang chỉnh).
 */
function targetOf() {
  const p = store.project;
  const td = p.genre === 'topdown';
  const whole = { label: 'Chơi cả game', build: () => null };
  const biomeT = (i) => {
    const b = p.biomes[i] ?? p.biomes[0];
    return { label: `Thử vùng "${b.name}"`, build: () => testArena(p, { biomeIndex: Math.max(0, p.biomes.indexOf(b)), keepMap: true }), note: `Đang thử vùng "${b.name}". ` };
  };
  const enemyT = (id) => {
    const e = p.enemies[id];
    return e ? { label: `Thử kẻ địch "${e.name}"`, build: () => testArena(p, { enemyId: id }), note: `Sân tập: đang thử kẻ địch "${e.name}". ` } : whole;
  };
  const heroT = { label: 'Thử nhân vật', build: () => testArena(p), note: `Sân tập: đang thử nhân vật "${p.hero.name}" (màn ngắn, ít kẻ địch). ` };
  const genreT = { label: 'Thử cách chơi', build: () => { const t = structuredClone(p); t.campaign.enabled = false; return t; }, note: `Đang thử cách chơi${p.meta?.genreName ? ` "${p.meta.genreName}"` : ''} (chơi tự do qua các vùng). ` };
  switch (tab) {
    case 'rules':
    case 'upgrades':
      return genreT;
    case 'project':
    case 'sprite':
    case 'library':
    case 'assets':
      return heroT;
    case 'rooms': {
      if (td || mapMode === 'hand' || biomeGenre(p, selection.mapBiome ?? 0) === 'topdown') {
        const i = Math.min(selection.mapBiome ?? 0, p.biomes.length - 1);
        const b = p.biomes[i];
        return { label: `Thử bản đồ "${b.name}"`, build: () => testProjectForMap(i), note: b.map ? `Đang thử bản đồ vẽ tay của vùng "${b.name}". ` : `Vùng "${b.name}" chưa có bản đồ vẽ tay - đang chơi màn tạo tự động. ` };
      }
      const r = p.rooms[Math.min(selection.room ?? 0, p.rooms.length - 1)];
      return r ? { label: `Thử phòng "${r.name}"`, build: () => testProjectForRoom(r), note: `Đang thử phòng "${r.name}" - vào thẳng phòng này. ` } : whole;
    }
    case 'biomes':
      return biomeT(selection.biome ?? 0);
    case 'enemies':
      return enemyT(selection.enemy ?? Object.keys(p.enemies)[0]);
    case 'weapons': {
      const [kind, id] = String(selection.weapon ?? '').split(':');
      const def = kind === 'weapon' ? p.weapons[id] : p.skills[id];
      return def ? { label: `Thử "${def.name}"`, build: () => testWith(kind, id), note: `Sân tập: đang thử ${kind === 'weapon' ? 'vũ khí' : 'kỹ năng'} "${def.name}". ` } : heroT;
    }
    case 'forge':
      return forgeTestTarget(p, { testArena, enemyT }) ?? heroT;
    case 'heroes':
      return { ...heroT, label: 'Thử nhân vật với bộ kỹ năng' };
    case 'campaign': {
      const stages = p.campaign?.enabled ? p.campaign.chapters.flatMap((c) => c.stages) : [];
      const st = stages.find((x) => x.id === selection.stage) ?? stages[0];
      return st ? { label: `Thử màn "${st.name}"`, build: () => null, stage: st.id } : whole;
    }
    case 'code': {
      const path = currentCodePath() ?? '';
      const id = path.replace(/^[a-z]+\//, '').replace(/\.js$/, '');
      if (path.startsWith('enemy/')) return enemyT(id);
      if (path.startsWith('biome/')) return biomeT(Math.max(0, p.biomes.findIndex((b) => b.id === id)));
      if (path.startsWith('skill/') && p.skills[id]) return { label: `Thử kỹ năng "${p.skills[id].name}"`, build: () => testWith('skill', id), note: `Sân tập: đang thử kỹ năng "${p.skills[id].name}" (phím K). ` };
      if (path.startsWith('tile/')) {
        const i = p.biomes.findIndex((b) => b.map?.rows?.some((r) => r.includes(id)));
        if (i >= 0) return { label: `Thử bản đồ có ô "${id}"`, build: () => testProjectForMap(i), note: `Đang thử bản đồ "${p.biomes[i].name}" (có ô cơ chế "${id}"). ` };
      }
      return { ...genreT, label: 'Thử mã (chơi tự do)' };
    }
    default:
      return whole;
  }
}
function testTarget() {
  const t = targetOf();
  return { label: t.label, run: () => {
    if (t.stage) {
      playStage = t.stage;
      return playTest(null);
    }
    playTest(t.build(), t.note);
  } };
}
const testCurrent = () => testTarget().run();

function show(id) {
  // rời tab Chơi thử: tắt hẳn game (không chạy ngầm, không phát nhạc)
  if (id !== 'play' && frame) {
    paneEls.play.replaceChildren();
    frame = null;
  }
  if (id !== 'advisor' && stopBot()) paneEls.advisor.replaceChildren(); // rời Cố vấn khi bot đang chơi: tắt bot
  if (id !== 'lab' && tab === 'lab') paneEls.lab.replaceChildren(); // rời Sàn thử: tắt game thử (không chạy ngầm)
  if (id !== 'forge' && tab === 'forge') paneEls.forge?.querySelector('.fs-stage')?.replaceChildren(); // rời Xưởng kỹ năng: tắt khung xem
  if (id !== 'heroes' && tab === 'heroes') paneEls.heroes?.querySelector('.fs-stage')?.replaceChildren();
  if (id === 'play' && tab !== 'play') returnTab = tab;
  if (backTo && id === backTo) backTo = null; // nút "← Quay lại chỗ đang chỉnh" sau khi chơi thử
  tab = id;
  syncDock();
  // ghi nhớ các bước đã ghé (cho thanh bước)
  const step = STEPS.find((st) => st.tabs.includes(id));
  if (step && store.project && !store.project.meta?.visited?.[step.id]) {
    store.project.meta = { ...store.project.meta, visited: { ...store.project.meta?.visited, [step.id]: true } };
    store.saveNow();
  }
  localStorage.setItem('tg-web.tab', id);
  lastTab[sectionOf(id).id] = id;
  document.body.dataset.tab = id;
  for (const [key, el] of Object.entries(paneEls)) el.hidden = key !== id;
  render(id);
  renderContext();
  if (drawerMode === 'help') openHelp();
}

function render(id) {
  const p = store.project;
  syncPartAssets(p); // phụ kiện tự vẽ dùng được như hình ở mọi trang
  const el = paneEls[id];
  if (id === 'home') renderHome(el);
  else if (id === 'project') heroStudio(el, p, (r) => {
    changed(r);
    if (r === 'name') renderProjects();
  }, { onTest: testHero, go: show });
  else if (id === 'rooms') {
    // tab Bản đồ: (màn hình ngang) phòng ghép ngẫu nhiên hoặc vẽ cả bản đồ; (nhìn từ trên) vẽ cả bản đồ
    const td = p.genre === 'topdown';
    const hand = td || mapMode === 'hand' || biomeGenre(p, selection.mapBiome ?? 0) === 'topdown';
    roomsBar.replaceChildren(
      ...(td ? [h('span', { class: 'muted small' }, 'Hầm ngục nhìn từ trên: mặc định tạo tự động mỗi lần chơi - hoặc vẽ cả bản đồ cho từng vùng dưới đây.')] : [
        h('button', { type: 'button', class: `seg${hand ? ' active' : ''}`, 'data-map-mode': 'hand', onclick: () => ((mapMode = 'hand'), localStorage.setItem('tg-web.mapMode', 'hand'), render('rooms')) }, '🗺 Vẽ bản đồ từng màn'),
        h('button', { type: 'button', class: `seg${hand ? '' : ' active'}`, 'data-map-mode': 'rooms', onclick: () => ((mapMode = 'rooms'), localStorage.setItem('tg-web.mapMode', 'rooms'), render('rooms')) }, '🧩 Mẫu phòng ghép ngẫu nhiên'),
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
  else if (id === 'advisor') advisorPanel(el, p, changed, { go: show });
  else if (id === 'lab') labPanel(el, p, changed, { go: show });
  else if (id === 'heroes') heroesPanel(el, p, changed, { go: show });
  else if (id === 'forge') forgePanel(el, p, changed, { go: show, onTest: () => testCurrent() });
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
let playArena = false; // trang Chơi thử đang mở Đấu trường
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
  const arenaQuery = playArena ? '&arena=1' : '';
  playArena = false;
  frame = h('iframe', { class: 'play-frame', src: `play.html?embed=1${stageQuery}${arenaQuery}&t=${Date.now()}`, title: 'Chơi thử', allow: 'fullscreen; gamepad; autoplay' });
  frame.addEventListener('load', () => frame.contentWindow?.focus());
  el.replaceChildren(
    h('div', { class: 'play-bar' },
      h('strong', {}, store.project.name),
      h('span', { class: 'muted' }, store.project.genre === 'topdown'
        ? 'Bấm vào khung game: WASD đi, chuột ngắm, J/chuột trái chém, K/chuột phải bắn, U I O kỹ năng thêm, Space lướt, Q bình máu, E tương tác, Esc tạm dừng.'
        : 'Bấm vào khung game rồi dùng bàn phím: A/D đi, Space nhảy, giữ S (↓) nhảy xuống bục, J chém, K kỹ năng, L lăn, U I O kỹ năng thêm (tổ hợp: giữ nút này bấm nút kia), Q bình máu, E tương tác, Esc tạm dừng.'),
      h('span', { class: 'spacer' }),
      returnTab && returnTab !== 'play' ? h('button', { class: 'btn primary', type: 'button', id: 'play-back', title: 'Về đúng trang đang chỉnh', onclick: () => show(returnTab) }, `← Quay lại: ${TAB_INFO[returnTab]?.[1] ?? plainName(returnTab)}`) : null,
      h('button', { class: 'btn', type: 'button', onclick: () => renderPlay(el) }, '↻ Chơi lại'),
      h('button', { class: 'btn', type: 'button', id: 'play-arena', title: 'Đấu trường: chọn tướng, đổi chiêu, đấu với máy hoặc online 2 người', onclick: () => ((playArena = true), (playOverride = null), renderPlay(el)) }, '⚔ Thử Đấu trường'),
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
// mở trình vẽ bản đồ tại một vùng / màn (nút "🧱 Bản đồ" ở trang Chiến dịch...)
window.addEventListener('tg-open-map', (e) => {
  const { biome, stage } = e.detail ?? {};
  if (biome == null || biome < 0) return;
  mapMode = 'hand';
  localStorage.setItem('tg-web.mapMode', 'hand');
  setMapBiome(biome, store.project.id);
  if (stage) selection.stage = stage;
  show('rooms');
});
// vẽ / sửa một hình cho kỹ năng (nút "✏ Vẽ mới / Sửa" ở Xưởng kỹ năng): mở Xưởng vẽ, có nút quay lại đúng chỗ
let backTo = null;
window.addEventListener('tg-draw-asset', async (e) => {
  const { id, back } = e.detail ?? {};
  if (!id) return;
  store.saveNow();
  if (await openAssetInStudio(store.project, id)) {
    backTo = back ?? tab;
    show('sprite');
  }
});
// mở Xưởng kỹ năng tại một kỹ năng (ô "✨ Kỹ năng" ở trang nhân vật / kẻ địch)
window.addEventListener('tg-open-forge', (e) => {
  if (e.detail) focusAbility(e.detail);
  show('forge');
});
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
  else if (dockFrame && e.source === dockFrame.contentWindow) dockFrame.contentWindow.postMessage({ type: 'tg-project', project: dockTarget ?? store.project }, '*');
});

// ---------------------------------------------------------------- xuất game
/** Thẻ "© Bản quyền": tên tác giả, năm, chữ tự đặt, chỗ hiện dấu bản quyền trong game. */
function copyrightCard() {
  const p = store.project;
  p.copyright ??= { owner: '', year: new Date().getFullYear(), text: '', mark: 'both' };
  const c = p.copyright;
  const preview = h('div', { class: 'cr-preview' });
  const paint = () => (preview.textContent = `${c.text?.trim() || `© ${c.year} ${c.owner?.trim() || p.name}. Bảo lưu mọi quyền.`} · Làm bằng TG Studio`);
  const input = (key, attrs = {}) => {
    const i = h('input', { value: c[key] ?? '', 'data-copyright': key, ...attrs });
    i.addEventListener('input', () => { c[key] = attrs.type === 'number' ? Number(i.value) || new Date().getFullYear() : i.value; paint(); });
    i.addEventListener('change', () => store.changed('copyright'));
    return i;
  };
  const where = h('select', { 'data-copyright': 'mark' }, ...Object.entries({ both: 'Góc màn hình + màn hình chính', corner: 'Chỉ góc màn hình khi chơi', title: 'Chỉ ở màn hình chính', none: 'Không hiện (chỉ ghi trong file)' }).map(([v, l]) => h('option', { value: v, selected: c.mark === v }, l)));
  where.addEventListener('change', () => { c.mark = where.value; store.changed('copyright'); });
  paint();
  return h('section', { class: 'card', id: 'copyright-card' },
    h('h3', {}, '2. © Dấu bản quyền'),
    h('p', { class: 'muted' }, 'Game xuất ra mang dấu bản quyền của bạn: hiện ở góc màn hình khi chơi và ở màn hình chính, ghi trong index.html, README.txt và file LICENSE.txt.'),
    h('div', { class: 'grid3' },
      field('Tác giả / studio', input('owner', { placeholder: p.name, maxlength: 60 })),
      field('Năm', input('year', { type: 'number', min: 1990, max: 2999 })),
      field('Hiện ở đâu', where)),
    field('Chữ bản quyền tự đặt (để trống = tự tạo)', input('text', { placeholder: '© 2026 Tên của bạn. Bảo lưu mọi quyền.', maxlength: 120 })),
    h('small', { class: 'muted' }, 'Xem trước:'), preview);
}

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
    copyrightCard(),
    h('section', { class: 'card' },
      h('h3', {}, '3. Xuất game thành website'),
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
    if (['#subtabs', '#btn-test-step', '.rail-progress'].includes(st.sel) && sectionOf(tab).id !== 'project') show('project');
  } });
}
$('#btn-tour').addEventListener('click', runTour);
$('#btn-play-all').addEventListener('click', () => playTest(null));
const groupOf = (id) => sectionOf(id).label;
function paletteItems() {
  return [
    ...TABS.map(([id, label]) => ({ label, hint: `${groupOf(id)} · mở tab`, run: () => show(id) })),
    { label: '▶ Thử phần đang làm', hint: 'chơi thử', run: testCurrent },
    { label: '▶ Chơi cả game', hint: 'chơi thử', run: () => playTest(null) },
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
/** Cột trái (8 phần, dấu ✓ phần đã làm, thẻ tiến độ) + đầu trang (tên trang, thẻ trang con, Thử phần này, Bước tiếp). */
function renderContext() {
  const p = store.project;
  if (!p) return;
  const sec = sectionOf(tab);
  const visited = (x) => (x.id === 'play' ? Boolean(p.meta?.playtested) : Boolean(p.meta?.visited?.[x.id]));
  const steps = progressSteps(p);
  const done = steps.filter((x) => x[1]).length;
  nav.replaceChildren(
    ...SECTIONS.map((x) => h('button', { type: 'button', class: `rail-item${x === sec ? ' active' : ''}${x.step && visited(x) ? ' done' : ''}`, 'data-section': x.id, title: x.tabs.map((t) => TAB_INFO[t][0]).join(' · '), onclick: () => show(lastTab[x.id] ?? x.tabs[0]) },
      h('span', { class: 'rail-icon' }, x.icon),
      h('span', { class: 'rail-label' }, x.step ? h('small', {}, `Bước ${x.step}`) : null, x.label),
      x.step && visited(x) && x !== sec ? h('span', { class: 'rail-done', title: 'Đã làm' }, '✓') : null)),
    h('button', { type: 'button', class: 'rail-toggle', title: document.body.classList.contains('rail-mini') ? 'Mở rộng cột trái' : 'Thu gọn cột trái (chỉ còn biểu tượng)', onclick: () => {
      document.body.classList.toggle('rail-mini');
      localStorage.setItem('tg-web.railMini', document.body.classList.contains('rail-mini') ? '1' : '0');
      renderContext();
    } }, document.body.classList.contains('rail-mini') ? '»' : '« Thu gọn'),
    h('button', { type: 'button', class: 'rail-progress', id: 'ctx-progress', title: 'Game còn thiếu gì? Bấm để xem', onclick: () => (drawerMode === 'progress' ? closeDrawer() : openProgress()) },
      h('strong', { id: 'ctx-name' }, p.name),
      h('small', { class: 'muted' }, p.genre === 'topdown' ? 'Nhập vai nhìn từ trên' : 'Hành động màn hình ngang'),
      h('span', {}, `Hoàn thiện ${done}/${steps.length}`),
      h('span', { class: 'bar' }, h('span', { style: `width:${(done / steps.length) * 100}%` })),
    ),
  );
  const info = TAB_INFO[tab] ?? ['', plainName(tab), ''];
  const next = sec.step ? STEPS[sec.step] : STEPS[0];
  const target = ['home', 'projects', 'wizard', 'ai', 'guide', 'play', 'advisor', 'lab', 'export'].includes(tab) ? null : testTarget();
  context.replaceChildren(
    h('div', { class: 'head-row' },
      h('div', { class: 'head-title' }, h('small', {}, sec.step ? `Bước ${sec.step}/${STEPS.length} · ${sec.label}` : sec.label), h('strong', {}, info[1])),
      sec.tabs.length > 1 ? h('div', { class: 'subtabs', id: 'subtabs', role: 'tablist' }, ...sec.tabs.map((t) => h('button', { type: 'button', role: 'tab', class: `subtab${t === tab ? ' active' : ''}`, 'data-tab': t, onclick: () => show(t) }, TAB_INFO[t][0]))) : null,
      h('span', { class: 'spacer' }),
      target ? h('button', { type: 'button', class: 'btn small test-btn', id: 'btn-test-step', title: 'Chơi thử đúng phần đang làm ở trang này', onclick: testCurrent }, `▶ ${target.label}`) : null,
      h('button', { type: 'button', class: `btn small${dockOpen ? ' on' : ''}`, id: 'btn-split', title: 'Xem song song: vừa chỉnh vừa thấy kết quả chạy ngay bên cạnh', onclick: toggleDock }, dockOpen ? '⇆ Đang xem song song' : '⇆ Xem song song'),
      h('button', { type: 'button', class: 'btn small icon-btn', id: 'btn-phone', title: 'Chơi thử trên điện thoại', onclick: () => (drawerMode === 'phone' ? closeDrawer() : openPhone()) }, '📱'),
      backTo && backTo !== tab ? h('button', { type: 'button', class: 'btn primary small', id: 'btn-back-to', title: 'Vẽ xong - lưu hình rồi bấm để quay lại', onclick: () => { const t = backTo; backTo = null; show(t); } }, `← Xong, quay lại ${TAB_INFO[backTo]?.[1] ?? ''}`) : null,
      next && sec.id !== 'play' ? h('button', { type: 'button', class: 'btn primary small', id: 'btn-next-step', title: `Bước ${next.step}: ${next.label}`, onclick: () => show(lastTab[next.id] ?? next.tabs[0]) }, sec.step ? `Bước ${next.step}: ${next.label} →` : 'Bắt đầu làm →') : null,
    ),
    info[2] ? h('p', { class: 'head-desc' }, info[2]) : null,
  );
}
// chọn mục khác (phòng, kẻ địch...) → nhãn nút "▶ Thử…" đổi theo
window.addEventListener('tg-selection', () => {
  const b = $('#btn-test-step');
  if (b) b.textContent = `▶ ${testTarget().label}`;
});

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

// ---- xem song song: khung game chạy cạnh trình biên tập, luôn hiện ĐÚNG phần đang chỉnh (bản đồ, nhân vật, kỹ năng...)
// và cập nhật nóng ngay khi sửa (không tải lại nếu hình / chủ đề không đổi). Kéo thanh dọc để đổi độ rộng.
const dock = $('#dock');
let dockOpen = localStorage.getItem('tg-web.split') ? localStorage.getItem('tg-web.split') === '1' : window.innerWidth >= 1360;
let dockFrame = null;
let dockTimer = null;
let dockSig = '';
let dockTarget = null;
/** Dự án cho khung xem song song + chữ ký (đổi chữ ký = phải tải lại vì hình / chủ đề / số vùng khác). */
function dockProject() {
  const t = targetOf();
  const p = t.build() ?? store.project;
  const sig = JSON.stringify([p.genre, p.biomes.map((b) => [b.id, b.theme, b.tint, b.boss]), Object.entries(p.assets ?? {}).map(([k, a]) => [k, a.src?.length, a.frames, a.frameW]), t.stage ?? null, Boolean(p.campaign?.enabled)]);
  return { t, p, sig };
}
function reloadDock() {
  if (!dockOpen || OWN_GAME.includes(tab)) return;
  const { t, p, sig } = dockProject();
  dockSig = sig;
  dockTarget = p;
  dock.querySelector('#dock-label').textContent = `Đang xem: ${t.label.replace(/^Thử /, '')}`;
  dockFrame = h('iframe', { class: 'play-frame dock-play', src: `play.html?embed=1&preview=1${t.stage ? `&stage=${encodeURIComponent(t.stage)}` : ''}&t=${Date.now()}`, title: 'Xem song song', allow: 'fullscreen; gamepad; autoplay' });
  dock.querySelector('.dock-frame').replaceChildren(dockFrame);
}
/** Sau mỗi lần sửa / đổi mục đang chọn: cập nhật nóng (chơi lại màn với dữ liệu mới) hoặc tải lại khung. */
function refreshDock(delay = 350) {
  if (!dockOpen || OWN_GAME.includes(tab) || !$('#dock-auto').checked) return;
  clearTimeout(dockTimer);
  dockTimer = setTimeout(() => {
    if (!dockFrame?.contentWindow) return reloadDock();
    const { t, p, sig } = dockProject();
    if (sig !== dockSig) return reloadDock();
    dockTarget = p;
    dock.querySelector('#dock-label').textContent = `Đang xem: ${t.label.replace(/^Thử /, '')}`;
    dockFrame.contentWindow.postMessage({ type: 'tg-hot', project: p }, '*');
  }, delay);
}
// đang ở tab Chơi thử thì khung xem song song bị ẩn: dừng nó để hai game không chạy cùng lúc (gây giật)
const OWN_GAME = ['play', 'lab', 'advisor', 'forge', 'heroes']; // trang đã có khung game riêng: tạm dừng khung xem song song
function syncDock() {
  document.body.classList.toggle('own-game', OWN_GAME.includes(tab));
  if (!dockOpen) return;
  if (OWN_GAME.includes(tab)) {
    if (dockFrame) dock.querySelector('.dock-frame').replaceChildren();
    dockFrame = null;
  } else if (!dockFrame) reloadDock();
  else refreshDock(60);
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
$('#dock-full').addEventListener('click', () => testCurrent());
store.on((reason) => {
  if (reason !== 'saved') return;
  refreshDock();
  if (tab === 'lab' || tab === 'forge' || tab === 'heroes') labRefresh(store.project);
});
window.addEventListener('tg-selection', () => refreshDock(150));
// thanh kéo đổi độ rộng khung xem song song
{
  const handle = $('#dock-resizer');
  const saved = Number(localStorage.getItem('tg-web.dockW'));
  if (saved > 200) dock.style.width = `${saved}px`;
  handle.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    handle.setPointerCapture(e.pointerId);
    const x0 = e.clientX;
    const w0 = dock.getBoundingClientRect().width;
    document.body.classList.add('resizing');
    const move = (ev) => (dock.style.width = `${Math.max(260, Math.min(window.innerWidth * 0.7, w0 - (ev.clientX - x0)))}px`);
    const up = () => {
      handle.removeEventListener('pointermove', move);
      document.body.classList.remove('resizing');
      localStorage.setItem('tg-web.dockW', String(Math.round(dock.getBoundingClientRect().width)));
    };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', up, { once: true });
  });
}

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

if (localStorage.getItem('tg-web.railMini') === '1') document.body.classList.add('rail-mini');
bindAdvisor({ project: () => structuredClone(store.project), refresh: () => tab === 'advisor' && render('advisor') });
await store.boot();
if (dockOpen) {
  dock.hidden = false;
  document.body.classList.add('split');
}
renderContext();
updateUndo();
checkServerAI().then(() => tab === 'ai' && render('ai'));
renderProjects();
updateCheckBadge();
show(TABS.some(([id]) => id === tab) ? tab : 'home');
// lần đầu mở website: tự chạy hướng dẫn nhanh
if (!tourDone() && !/[?&]notour/.test(location.search)) setTimeout(() => !tourDone() && runTour(), 700);
mountAccount($('#account-slot'), store);
window.TG_EDITOR = { store, show, checkProject: () => checkProject(store.project), openCheck, openHelp, runTour, endTour, openPalette: () => openPalette(paletteItems()) };
