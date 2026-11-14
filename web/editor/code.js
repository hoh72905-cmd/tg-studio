// Xưởng mã: viết / sửa mã cho từng phần của game (game, nhân vật, vùng đất, kẻ địch, kỹ năng, ô cơ chế, hiệu ứng, thông số lõi).
// Trình soạn CodeMirror (tô màu, gợi ý lệnh tg, báo lỗi cú pháp theo dòng), lỗi khi chơi gửi về từ khung chơi thử, AI viết / sửa / giải thích mã.
import { askAI, aiReady } from './ai.js';
import { API, EXAMPLES, HOOK_DOCS, KINDS, TILE_DEFAULT, apiForAI, starterCode } from './code-api.js';
import { kindOf } from '../runtime/scripting.js';
import { CUSTOM_TILES, MECHANICS, mechFor } from '../runtime/mapmech.js';
import { CODE_PATH } from '../runtime/project.js';
import { field, h, selectFirstSlot, slotKeys, slotsOk } from './ui.js';

const state = { path: null, problems: [], logs: [], prompt: '', aiBusy: false, aiMsg: '', aiResult: null, apiFilter: '', bottom: 'problems' };
let live = null; // giao diện đang mở: { refreshProblems, setDiagnostics }
let cmLib = null;
let cmLoading = null;
const loadCM = () => (cmLib ? Promise.resolve(cmLib) : (cmLoading ??= import('../vendor/codemirror.js').then((m) => (cmLib = m)).catch(() => null)));

const OVERRIDABLE_TILES = Object.keys(TILE_DEFAULT).join('');
const SKILL_ICONS = { bow: 'Cung', knives: 'Dao', bomb: 'Bom' };
const TILE_COLORS = ['#8affc1', '#7ae0ff', '#ffd166', '#ff7ad9', '#bfe6ff', '#ff9a5a', '#b07aff', '#9fe3c0', '#ff5470'];

// ---------------------------------------------------------------- lỗi cú pháp / giải thích lỗi
/** Lỗi cú pháp kèm số dòng (null nếu không lỗi). Không chạy mã. */
export function syntaxCheck(code) {
  try {
    new Function('tg', 'Phaser', '__g', code);
    return null;
  } catch (e) {
    if (!(e instanceof SyntaxError)) return null;
    // lấy số dòng: trình duyệt chỉ báo dòng khi phân tích một thẻ <script> (hàm không được gọi, không chạy gì)
    let found = null;
    const onErr = (ev) => {
      found = { line: Math.max(1, ev.lineno - 1), col: ev.colno, message: String(ev.message).replace(/^Uncaught /, '') };
      ev.preventDefault();
    };
    window.addEventListener('error', onErr);
    const s = document.createElement('script');
    s.textContent = `(function (tg, Phaser) {\n${code}\n})`;
    document.head.append(s);
    s.remove();
    window.removeEventListener('error', onErr);
    return found ?? { line: null, message: `SyntaxError: ${e.message}` };
  }
}

/** Giải thích lỗi thường gặp bằng tiếng Việt. */
export function explainError(msg) {
  const m = String(msg);
  const rules = [
    [/Unexpected end of input/, 'Thiếu dấu đóng } hoặc ) ở cuối mã.'],
    [/missing \) after argument list/, 'Thiếu dấu ) khi gọi hàm.'],
    [/Invalid or unexpected token/, 'Có ký tự lạ - thường do thiếu dấu nháy \' hoặc " đóng chuỗi chữ.'],
    [/Unexpected identifier/, 'Thiếu dấu phẩy, chấm phẩy hoặc gõ sai tên ngay trước chỗ này.'],
    [/Unexpected token '?(\S+?)'?$/, (x) => `Dấu "${x[1]}" đặt sai chỗ (thừa hoặc thiếu dấu ngay trước nó).`],
    [/(\S+) is not defined/, (x) => `"${x[1]}" chưa được khai báo - gõ sai tên hoặc quên "const ${x[1]} = ...".`],
    [/Cannot read propert(?:y|ies) of (undefined|null) \(reading '(.+?)'\)/, (x) => `Đọc "${x[2]}" từ một giá trị ${x[1]} - biến phía trước chưa có giá trị (ví dụ không tìm thấy kẻ địch).`],
    [/Cannot set propert(?:y|ies) of (undefined|null)/, 'Gán vào một giá trị chưa có (undefined / null).'],
    [/(\S+) is not a function/, (x) => `"${x[1]}" không phải là hàm - kiểm tra tên lệnh trong "📚 Lệnh tg".`],
    [/Assignment to constant variable/, 'Gán lại một biến khai báo bằng const - đổi thành let.'],
    [/Vòng lặp chạy quá lâu/, 'Vòng lặp không dừng: kiểm tra điều kiện của while / for.'],
    [/Không có kẻ địch mã/, 'Mã kẻ địch sai - xem tg.level.enemyIds hoặc tab Kẻ địch.'],
  ];
  for (const [re, text] of rules) {
    const x = m.match(re);
    if (x) return typeof text === 'function' ? text(x) : text;
  }
  return '';
}

/** Lỗi mã cho mục "Kiểm tra game". */
export function codeIssues(project) {
  const out = [];
  for (const [path, f] of Object.entries(project.code?.files ?? {})) {
    if (f.on === false || !f.code?.trim()) continue;
    const err = syntaxCheck(f.code);
    if (err) out.push({ level: 'error', tab: 'code', text: `Mã ${path}: lỗi cú pháp${err.line ? ` dòng ${err.line}` : ''} - ${explainError(err.message) || err.message} File này sẽ không chạy.` });
  }
  return out;
}

// ---------------------------------------------------------------- tin nhắn từ game (lỗi, tg.log)
export function codeMessage(msg) {
  if (msg.kind === 'error') {
    if (!state.problems.some((p) => p.path === msg.path && p.line === msg.line && p.message === msg.message)) state.problems.push(msg);
  } else if (msg.kind === 'log') {
    state.logs.push(msg.text);
    if (state.logs.length > 200) state.logs.shift();
  }
  live?.refreshProblems();
}
/** Gọi khi bắt đầu chơi thử lại: xoá lỗi / dòng in cũ. */
export function clearCodeRuntime() {
  state.problems = [];
  state.logs = [];
  live?.refreshProblems();
}
export const runtimeProblems = () => state.problems.slice();
/** File đang mở ở Xưởng mã (cho nút "▶ Thử phần này"). */
export const currentCodePath = () => state.path;

// ---------------------------------------------------------------- tiện ích
const slug = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || 'ma';
const stripFence = (code) => String(code ?? '').replace(/^\s*```(?:js|javascript)?\s*\n?/i, '').replace(/\n?```\s*$/i, '');

/** Cây file theo phần của game. */
function tree(project) {
  const files = project.code?.files ?? {};
  const item = (path, label, sub) => ({ path, label, sub, exists: Boolean(files[path]), on: files[path]?.on !== false });
  const gameFiles = Object.keys(files).filter((p) => p.startsWith('game/')).sort();
  const genre = project.genre === 'topdown' ? 'topdown' : 'platformer';
  const builtin = mechFor(genre).filter(([ch]) => OVERRIDABLE_TILES.includes(ch));
  return [
    ['game', '🌐 Toàn game', [...(gameFiles.length ? gameFiles : ['game/main.js']).map((p) => item(p, p.slice(5)))], { id: 'code-new-game', label: '＋ File mới', add: 'game' }],
    ['hero', '🧍 Nhân vật chính', [item('hero.js', project.hero?.name || 'Nhân vật chính'), item('core.js', '⚙ Thông số lõi', 'trọng lực, nhảy, lăn...')]],
    ['skill', '✨ Kỹ năng (phím K)', Object.entries(project.skills).map(([id, s]) => item(`skill/${id}.js`, s.name, s.kind === 'code' ? 'viết bằng mã' : 'có sẵn')), { id: 'code-new-skill', label: '＋ Kỹ năng mới bằng mã', add: 'skill' }],
    ['enemy', '👹 Kẻ địch', Object.entries(project.enemies).map(([id, e]) => item(`enemy/${id}.js`, e.name))],
    ['biome', '🌋 Vùng đất', project.biomes.map((b) => item(`biome/${b.id}.js`, b.name))],
    ['tile', '🧩 Cơ chế bản đồ', [
      ...Object.entries(project.code?.tiles ?? {}).map(([ch, t]) => item(`tile/${ch}.js`, `${ch} · ${t.name}`, 'ô tự tạo')),
      ...builtin.map(([ch, m]) => item(`tile/${ch}.js`, `${m.icon} ${m.name}`, 'có sẵn - viết lại')),
    ], { id: 'code-new-tile', label: '＋ Ô cơ chế mới', add: 'tile' }],
    ['fx', '🎆 Hiệu ứng hạt', Object.keys(files).filter((p) => p.startsWith('fx/')).map((p) => item(p, p.slice(3, -3))), { id: 'code-new-fx', label: '＋ Hiệu ứng mới', add: 'fx' }],
  ];
}

/** Mã gốc (chỉ xem) của phần có sẵn trong engine. */
async function originalSource(path, project) {
  const kind = kindOf(path);
  const id = path.replace(/^[a-z]+\//, '').replace(/\.js$/, '');
  const td = project.genre === 'topdown';
  const get = async (f) => (await fetch(`runtime/${f}`)).text();
  const method = (text, start) => {
    const i = text.indexOf(start);
    if (i < 0) return '';
    const end = text.indexOf('\n  }\n', i);
    return text.slice(i, end < 0 ? undefined : end + 4);
  };
  if (kind === 'tile') {
    const t = await get('mechanics.js');
    const q = id === '~' ? "case '~'" : `case '${id}'`;
    const i = t.indexOf(q);
    const j = t.indexOf("\n      case '", i + 5);
    const k = t.indexOf('\n      default:', i);
    const block = i < 0 ? '' : t.slice(i, Math.min(...[j, k].filter((n) => n > 0)));
    const marks = { J: '// bệ nhún', L: '// dung nham', '~': '// nước' };
    let loop = '';
    if (marks[id]) {
      const a = t.indexOf(marks[id], t.indexOf('update(dt)'));
      const b = t.indexOf('\n      // ', a + 5);
      loop = a > 0 ? `\n\n// ... phần chạy mỗi khung hình (trong update):\n      ${t.slice(a, b > 0 ? b : undefined)}` : '';
    }
    return `// runtime/mechanics.js - cơ chế "${MECHANICS[id]?.name}" có sẵn\n      ${block}${loop}`;
  }
  if (kind === 'skill') {
    const t = await get(td ? 'topdown.js' : 'game.js');
    return `// runtime/${td ? 'topdown.js' : 'game.js'} - cách kỹ năng có sẵn hoạt động (theo "kind")\n  ${method(t, 'useSkill(player, skill) {')}`;
  }
  if (kind === 'enemy') {
    const t = await get(td ? 'topdown.js' : 'enemies.js');
    const start = td ? t.indexOf('class TdEnemy') : 0;
    return `// runtime/${td ? 'topdown.js' : 'enemies.js'} - hành vi có sẵn của kẻ địch (theo kiểu "${project.enemies[id]?.archetype}")\n  ${method(t.slice(start), td ? 'update(dt, p) {' : 'update(dt, player) {') || method(t.slice(start), 'update(')}`;
  }
  if (kind === 'core' || kind === 'hero') {
    const t = await get(td ? 'topdown.js' : 'player.js');
    const core = td ? '' : (t.match(/export const CORE_DEFAULTS = .*\n/) ?? [''])[0];
    return `// runtime/${td ? 'topdown.js' : 'player.js'} - điều khiển nhân vật có sẵn\n${core}\n  ${method(t.slice(td ? t.indexOf('class TdPlayer') : 0), 'update(dt) {')}`;
  }
  return '';
}

// ---------------------------------------------------------------- giao diện
/**
 * host: phần tử tab; changed(reason): báo dự án đổi; opts.go(tab); opts.onPlay(); opts.open: đường dẫn muốn mở.
 */
export function codePanel(host, project, changed, { go, onPlay, open } = {}) {
  project.code ??= { files: {}, tiles: {} };
  project.code.files ??= {};
  project.code.tiles ??= {};
  const code = project.code;
  const redraw = (o = {}) => codePanel(host, project, changed, { go, onPlay, ...o });
  if (open === 'tile/new') return newTile();
  if (open) state.path = open;
  if (!state.path || !CODE_PATH.test(state.path)) state.path = Object.keys(code.files)[0] ?? 'game/main.js';
  const path = state.path;
  const kind = kindOf(path);
  const id = path.replace(/^[a-z]+\//, '').replace(/\.js$/, '');
  const file = code.files[path];
  let view = null;
  let textarea = null;
  let saveTimer = null;
  let pendingText = null;

  function flush() {
    clearTimeout(saveTimer);
    if (pendingText === null || !code.files[path]) return;
    code.files[path].code = pendingText;
    pendingText = null;
    changed('code');
  }
  const onEdit = (text) => {
    pendingText = text;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(flush, 700);
    syntaxBox();
  };
  const currentText = () => (view ? view.state.doc.toString() : textarea?.value ?? file?.code ?? '');
  const setText = (text) => {
    if (view) view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: text } });
    else if (textarea) textarea.value = text;
    onEdit(text);
    flush();
  };
  const insertText = (text) => {
    if (view) {
      const pos = view.state.selection.main.head;
      view.dispatch({ changes: { from: pos, insert: text }, selection: { anchor: pos + text.length } });
      view.focus();
    } else if (textarea) {
      const p = textarea.selectionStart ?? textarea.value.length;
      textarea.value = textarea.value.slice(0, p) + text + textarea.value.slice(p);
      onEdit(textarea.value);
    }
  };
  const gotoLine = (line) => {
    if (!view || !line) return;
    const l = view.state.doc.line(Math.max(1, Math.min(line, view.state.doc.lines)));
    view.dispatch({ selection: { anchor: l.from, head: l.to }, scrollIntoView: true });
    view.focus();
  };
  const selectPath = (p) => {
    flush();
    state.path = p;
    state.aiResult = null;
    state.aiMsg = '';
    redraw();
  };
  const create = (text) => {
    code.files[path] = { code: text ?? starterCode(path, project), on: true };
    changed('code');
    redraw();
  };

  // ---- tạo mới
  function newTile() {
    const ch = [...CUSTOM_TILES].find((c) => !code.tiles[c]);
    if (!ch) {
      alert(`Đã dùng hết ${CUSTOM_TILES.length} ô cơ chế tự tạo. Xoá bớt một ô để tạo ô mới.`);
      return redraw({ open: null });
    }
    const name = prompt(`Tên ô cơ chế mới (ký hiệu "${ch}" trên bản đồ):`, 'Ô băng trơn');
    if (!name?.trim()) return redraw({ open: null });
    code.tiles[ch] = { name: name.trim().slice(0, 40), color: TILE_COLORS[CUSTOM_TILES.indexOf(ch) % TILE_COLORS.length], solid: false, label: '' };
    state.path = `tile/${ch}.js`;
    code.files[state.path] = { code: starterCode(state.path, project), on: true };
    changed('code');
    return redraw({ open: null });
  }
  const addNew = (what) => {
    flush();
    if (what === 'tile') return newTile();
    if (what === 'game') {
      const name = prompt('Tên file mã mới (ví dụ: dot-quai, diem-so):', 'luat-moi');
      if (!name?.trim()) return;
      let p = `game/${slug(name)}.js`;
      for (let i = 2; code.files[p]; i++) p = `game/${slug(name)}-${i}.js`;
      state.path = p;
      code.files[p] = { code: starterCode(p, project), on: true };
    } else if (what === 'fx') {
      const name = prompt('Tên hiệu ứng (gọi bằng tg.fx("tên", x, y)):', 'lua-xanh');
      if (!name?.trim()) return;
      const p = `fx/${slug(name)}.js`;
      state.path = p;
      code.files[p] ??= { code: starterCode(p, project), on: true };
    } else if (what === 'skill') {
      const name = prompt('Tên kỹ năng mới (phím K):', 'Mưa Tên');
      if (!name?.trim()) return;
      let sid = slug(name);
      for (let i = 2; project.skills[sid]; i++) sid = `${slug(name)}-${i}`;
      project.skills[sid] = { kind: 'code', icon: 'bow', name: name.trim().slice(0, 40), desc: 'Kỹ năng viết bằng mã.', cooldown: 1, damage: 12, color: '#7ae0ff' };
      state.path = `skill/${sid}.js`;
      code.files[state.path] = { code: starterCode(state.path, project), on: true };
    }
    changed('code');
    redraw();
  };

  // ---- cột trái: cây file
  const errCount = (p) => state.problems.filter((x) => x.path === p).length + (code.files[p]?.on !== false && code.files[p]?.code && syntaxCheck(code.files[p].code) ? 1 : 0);
  const side = h('aside', { class: 'side code-tree' },
    h('h3', {}, '💻 Xưởng mã'),
    h('p', { class: 'muted small' }, 'Mỗi phần của game có một file mã. Chấm xanh = đang chạy, chấm xám = tắt. Bấm một mục để viết / sửa.'),
    ...tree(project).map(([k, title, items, add]) => h('details', { class: 'code-group', open: true, 'data-code-group': k },
      h('summary', {}, title),
      ...items.map((it) => h('button', { type: 'button', class: `code-file${it.path === path ? ' active' : ''}${it.exists ? '' : ' empty'}`, 'data-code-path': it.path, title: it.path, onclick: () => selectPath(it.path) },
        h('span', { class: `dot${it.exists ? (it.on ? ' on' : ' off') : ''}` }),
        h('span', { class: 'grow' }, it.label, it.sub ? h('small', { class: 'muted' }, ` · ${it.sub}`) : null),
        errCount(it.path) ? h('span', { class: 'code-err-badge' }, String(errCount(it.path))) : null)),
      add ? h('button', { type: 'button', class: 'btn small code-add', id: add.id, onclick: () => addNew(add.add) }, add.label) : null)),
  );

  // ---- giữa: thông tin file + trình soạn
  const k = KINDS[kind];
  const meta = [];
  if (kind === 'tile' && CUSTOM_TILES.includes(id) && code.tiles[id]) {
    const t = code.tiles[id];
    const upd = (key, v) => { t[key] = v; changed('code'); };
    const name = h('input', { value: t.name, maxlength: 40, id: 'code-tile-name', onchange: (e) => (upd('name', e.target.value.trim() || t.name), redraw()) });
    const color = h('input', { type: 'color', value: t.color, onchange: (e) => upd('color', e.target.value) });
    const solid = h('input', { type: 'checkbox', id: 'code-tile-solid' });
    solid.checked = t.solid;
    solid.addEventListener('change', () => upd('solid', solid.checked));
    const label = h('input', { value: t.label ?? '', maxlength: 40, placeholder: 'vd: Mở rương', onchange: (e) => upd('label', e.target.value.trim()) });
    meta.push(h('div', { class: 'code-meta' },
      field(`Tên ô (ký hiệu ${id})`, name), field('Màu trên bản đồ', color), field('Chữ khi đứng gần (hàm use)', label),
      h('label', { class: 'check small' }, solid, 'Ô đặc (chắn đường, đứng lên được)'),
      h('button', { type: 'button', class: 'btn small', onclick: () => (flush(), go?.('rooms')) }, '🧱 Đặt ô này trên bản đồ'),
      h('button', { type: 'button', class: 'btn small danger', onclick: () => {
        const used = project.biomes.some((b) => b.map?.rows?.some((r) => r.includes(id)));
        if (!confirm(`Xoá ô cơ chế "${t.name}"${used ? ' (đang có trên bản đồ - các ô đó sẽ thành trống)' : ''} và mã của nó?`)) return;
        delete code.tiles[id];
        delete code.files[path];
        state.path = null;
        changed('code');
        redraw();
      } }, '🗑 Xoá ô cơ chế'),
    ));
  } else if (kind === 'skill' && project.skills[id]) {
    const s = project.skills[id];
    const upd = (key, v) => { s[key] = v; changed('weapons'); };
    const num = (key, min, max, step) => h('input', { type: 'number', value: s[key], min, max, step, onchange: (e) => upd(key, Math.max(min, Math.min(max, Number(e.target.value) || min))) });
    const icon = h('select', { onchange: (e) => upd('icon', e.target.value) }, ...Object.entries(SKILL_ICONS).map(([v, l]) => h('option', { value: v }, l)));
    icon.value = s.icon ?? 'bow';
    meta.push(h('div', { class: 'code-meta' },
      field('Tên kỹ năng', h('input', { value: s.name, maxlength: 40, onchange: (e) => (upd('name', e.target.value.trim() || s.name), redraw()) })),
      field('Biểu tượng', icon), field('Sát thương (skill.damage)', num('damage', 0, 999, 1)), field('Hồi chiêu (giây)', num('cooldown', 0.1, 30, 0.05)),
      project.hero.startSkill === id ? h('span', { class: 'muted small' }, '✓ Kỹ năng khởi đầu') : h('button', { type: 'button', class: 'btn small', onclick: () => ((project.hero.startSkill = id), changed('hero'), redraw()) }, 'Dùng làm kỹ năng khởi đầu'),
      s.kind === 'code' && !file ? h('span', { class: 'muted small' }, 'Chưa có mã: kỹ năng sẽ bắn tên như mặc định.') : null,
    ));
  }
  const hasOriginal = ['tile', 'skill', 'enemy', 'core', 'hero'].includes(kind) && !(kind === 'tile' && CUSTOM_TILES.includes(id)) && !(kind === 'skill' && project.skills[id]?.kind === 'code');
  const onToggle = h('input', { type: 'checkbox', id: 'code-on' });
  onToggle.checked = file?.on !== false;
  onToggle.addEventListener('change', () => { if (file) { file.on = onToggle.checked; changed('code'); redraw(); } });
  const header = h('div', { class: 'code-head' },
    h('div', { class: 'code-title' }, h('strong', {}, `${k?.icon ?? ''} ${path}`), h('span', { class: 'muted small' }, k?.desc ?? '')),
    file ? h('div', { class: 'row code-actions' },
      h('label', { class: 'check small', title: 'Tắt để tạm không chạy file này' }, onToggle, 'Bật'),
      h('button', { type: 'button', class: 'btn small', id: 'code-check', onclick: () => { flush(); syntaxBox(true); } }, '✓ Kiểm tra lỗi'),
      h('button', { type: 'button', class: 'btn small primary', id: 'code-play', onclick: () => { flush(); onPlay?.(); } }, '▶ Chạy thử'),
      h('button', { type: 'button', class: 'btn small', onclick: () => confirm('Thay toàn bộ mã bằng mã mẫu ban đầu?') && setText(starterCode(path, project)) }, '↺ Mã mẫu'),
      hasOriginal ? h('button', { type: 'button', class: 'btn small', id: 'code-original', onclick: () => showOriginal() }, '📄 Mã gốc') : null,
      h('button', { type: 'button', class: 'btn small danger', onclick: () => {
        if (!confirm(`Xoá file ${path}? Phần này của game quay về như có sẵn.`)) return;
        delete code.files[path];
        changed('code');
        redraw();
      } }, '🗑 Xoá file'),
    ) : null,
  );

  const syntaxEl = h('div', { class: 'code-syntax', id: 'code-syntax' });
  function syntaxBox(announce = false) {
    const err = file ? syntaxCheck(currentText()) : null;
    syntaxEl.className = `code-syntax${err ? ' bad' : ''}`;
    if (err) {
      syntaxEl.replaceChildren(...[h('strong', {}, `✕ Lỗi cú pháp${err.line ? ` dòng ${err.line}` : ''}: `), explainError(err.message) || '', h('span', { class: 'muted small' }, ` (${err.message})`),
        err.line ? h('button', { type: 'button', class: 'btn small', onclick: () => gotoLine(err.line) }, 'Tới dòng') : null].filter(Boolean));
    } else syntaxEl.replaceChildren(...[announce ? h('span', {}, '✓ Không có lỗi cú pháp. Bấm ▶ Chạy thử để xem mã chạy trong game.') : ''].filter(Boolean));
    return err;
  }

  const editorHost = h('div', { class: 'code-editor', id: 'code-editor' });
  const empty = !file ? h('div', { class: 'code-empty' },
    h('h3', {}, `${k?.icon ?? ''} Chưa có mã cho phần này`),
    h('p', {}, kind === 'tile' && !CUSTOM_TILES.includes(id) ? `Cơ chế "${MECHANICS[id]?.name}" đang chạy theo cách có sẵn. Viết lại bằng mã để sửa sâu (bắt đầu từ mã tương đương, đã chạy y hệt).`
      : kind === 'skill' && project.skills[id]?.kind !== 'code' ? `Kỹ năng "${project.skills[id]?.name}" đang chạy theo kiểu có sẵn. Viết lại bằng mã để đổi hoàn toàn (bắt đầu từ mã tương đương).`
        : kind === 'enemy' ? `Kẻ địch "${project.enemies[id]?.name}" dùng hành vi có sẵn. Thêm mã để bổ sung hành vi riêng (nổi giận, phân thân, bay bắn...) hoặc tự điều khiển hoàn toàn.`
          : k?.desc),
    h('div', { class: 'row' },
      h('button', { type: 'button', class: 'btn primary', id: 'code-create', onclick: () => create() }, kind === 'tile' && OVERRIDABLE_TILES.includes(id) ? '＋ Viết lại bằng mã (từ mã tương đương)' : '＋ Tạo file với mã mẫu'),
      hasOriginal ? h('button', { type: 'button', class: 'btn', onclick: () => showOriginal() }, '📄 Xem mã gốc có sẵn') : null),
    examplesBox(true),
  ) : null;

  // ---- bảng dưới: lỗi khi chơi + dòng in ra
  const bottom = h('div', { class: 'code-bottom' });
  function refreshProblems() {
    const mine = state.problems;
    const tabs = h('div', { class: 'code-tabs' },
      h('button', { type: 'button', class: `seg${state.bottom === 'problems' ? ' active' : ''}`, onclick: () => ((state.bottom = 'problems'), refreshProblems()) }, `⚠ Lỗi khi chơi (${mine.length})`),
      h('button', { type: 'button', class: `seg${state.bottom === 'logs' ? ' active' : ''}`, id: 'code-logs-tab', onclick: () => ((state.bottom = 'logs'), refreshProblems()) }, `🖨 In ra - tg.log (${state.logs.length})`),
      h('span', { class: 'spacer' }),
      h('button', { type: 'button', class: 'btn small', onclick: () => clearCodeRuntime() }, 'Xoá'));
    const body = state.bottom === 'problems'
      ? (mine.length ? mine.map((p) => h('button', { type: 'button', class: 'code-problem', onclick: () => (p.path === path ? gotoLine(p.line) : selectPath(p.path)) },
        h('strong', {}, `${p.path}${p.line ? `:${p.line}` : ''}`), p.hook ? h('span', { class: 'muted small' }, ` (hàm ${p.hook})`) : null, ' - ', p.message,
        explainError(p.message) ? h('div', { class: 'muted small' }, `💡 ${explainError(p.message)}`) : null))
        : [h('p', { class: 'muted small' }, 'Chưa có lỗi. Lỗi xảy ra khi chơi thử sẽ hiện ở đây kèm số dòng (bấm để tới dòng đó).')])
      : (state.logs.length ? [h('pre', { class: 'code-log', id: 'code-log' }, state.logs.join('\n'))] : [h('p', { class: 'muted small' }, 'Dùng tg.log("máu", tg.player.hp) trong mã để in giá trị ra đây khi chơi thử.')]);
    bottom.replaceChildren(tabs, h('div', { class: 'code-bottom-body' }, ...body));
    live?.setDiagnostics?.();
  }

  // ---- cột phải: AI + lệnh + ví dụ
  function examplesBox(big = false) {
    const list = EXAMPLES.filter(([, kk]) => kk === kind || (kind === 'hero' && kk === 'game') || (kind === 'biome' && kk === 'game'));
    if (!list.length) return null;
    return h('div', { class: `code-examples${big ? ' big' : ''}` },
      h('h4', {}, '📦 Ví dụ dùng ngay'),
      ...list.map(([name, , desc, src]) => h('div', { class: 'code-example' },
        h('div', {}, h('strong', {}, name), h('div', { class: 'muted small' }, desc)),
        h('button', { type: 'button', class: 'btn small', 'data-code-example': name, onclick: () => {
          if (!code.files[path]) return create(src);
          if (currentText().trim() && !confirm(`Thay mã hiện tại bằng ví dụ "${name}"?`)) return;
          setText(src);
        } }, 'Dùng'))));
  }
  const aiPrompt = h('textarea', { id: 'code-ai-prompt', rows: 4, placeholder: kind === 'enemy' ? 'Ví dụ: khi còn nửa máu thì gọi thêm 2 đồng bọn và chạy nhanh hơn' : kind === 'tile' ? 'Ví dụ: ô bẫy gai thò lên thụt xuống mỗi 2 giây, chạm lúc thò lên thì mất 15 máu' : kind === 'skill' ? 'Ví dụ: ném boomerang bay ra rồi quay về, trúng quái 2 lần' : kind === 'fx' ? 'Ví dụ: tia lửa vàng bắn tung toé, rơi xuống' : 'Ví dụ: cứ hạ 10 quái thì nhân vật được tăng 10 máu tối đa' }, state.prompt);
  aiPrompt.addEventListener('input', () => (state.prompt = aiPrompt.value));
  slotKeys(aiPrompt);
  const TPL = { enemy: 'Khi [sự kiện, vd: còn nửa máu] thì kẻ địch [làm gì]', tile: 'Ô [tên] - khi người chơi [chạm / bấm E] thì [điều gì xảy ra]', skill: 'Kỹ năng [tên]: [bắn / ném / gọi...] [mô tả], sát thương [số]', fx: 'Hiệu ứng [mô tả: màu, bay lên / rơi xuống, phát sáng]', core: 'Nhân vật [nhảy cao hơn / rơi chậm / lăn lâu hơn...]' };
  const tplText = TPL[kind] ?? 'Khi [sự kiện, vd: hạ quái / bị đánh / mỗi 10 giây] thì [điều gì xảy ra]';
  const aiOut = h('div', { class: 'code-ai-out', id: 'code-ai-out' });
  const renderAiOut = () => {
    const r = state.aiResult;
    const put = (...nodes) => aiOut.replaceChildren(...nodes.filter(Boolean)); // replaceChildren không tự bỏ null
    put(
      state.aiMsg ? h('p', { class: 'small' }, state.aiMsg) : null,
      r?.explain ? h('p', { class: 'small code-ai-explain' }, `💡 ${r.explain}`) : null,
      r?.code ? h('pre', { class: 'code-ai-code' }, r.code) : null,
      r?.code ? h('div', { class: 'row' },
        h('button', { type: 'button', class: 'btn small primary', id: 'code-ai-apply', onclick: () => {
          if (!code.files[path]) create(r.code);
          else setText(r.code);
          if (r.name && kind === 'tile' && code.tiles[id]) code.tiles[id].name = r.name.slice(0, 40);
          state.aiResult = null;
          state.aiMsg = '✓ Đã thay mã. Bấm ▶ Chạy thử để xem trong game - sửa tay tiếp tuỳ ý.';
          changed('code');
          redraw();
        } }, '✔ Dùng mã này'),
        h('button', { type: 'button', class: 'btn small', onclick: () => ((state.aiResult = null), (state.aiMsg = ''), renderAiOut()) }, 'Bỏ')) : null,
    );
  };
  const runAI = async (mode) => {
    if (!aiReady()) {
      state.aiMsg = 'AI chưa sẵn sàng: mở tab "🤖 Trợ lý AI" → Cài đặt AI để dán khoá Gemini miễn phí.';
      return renderAiOut();
    }
    const text = currentText();
    const req = aiPrompt.value.trim();
    if (mode === 'write' && !req) {
      state.aiMsg = 'Gõ yêu cầu (hoặc bấm mẫu câu) rồi bấm lại.';
      return renderAiOut();
    }
    if (mode === 'write' && !slotsOk(req)) return;
    const syn = syntaxCheck(text);
    const errs = [...(syn ? [`Lỗi cú pháp${syn.line ? ` dòng ${syn.line}` : ''}: ${syn.message}`] : []), ...state.problems.filter((p) => p.path === path).map((p) => `Lỗi khi chơi${p.line ? ` dòng ${p.line}` : ''}${p.hook ? ` (hàm ${p.hook})` : ''}: ${p.message}`)];
    if (mode === 'fix' && !errs.length && !req) {
      state.aiMsg = 'File này chưa có lỗi nào được ghi nhận. Chạy thử trước, hoặc gõ mô tả lỗi bạn thấy (ví dụ "quái không nổi giận").';
      return renderAiOut();
    }
    state.aiBusy = true;
    state.aiMsg = mode === 'explain' ? '⏳ AI đang đọc mã…' : '⏳ AI đang viết mã…';
    state.aiResult = null;
    renderAiOut();
    aiButtons.forEach((b) => (b.disabled = true));
    const ctx = [
      `Thể loại game: ${project.genre === 'topdown' ? 'nhập vai nhìn từ trên xuống (topdown)' : 'đi cảnh màn hình ngang (platformer, có trọng lực)'}.`,
      `Kẻ địch trong game (mã: tên): ${Object.entries(project.enemies).map(([i, e]) => `${i}: ${e.name}`).join(', ')}.`,
      `Kỹ năng (mã: tên): ${Object.entries(project.skills).map(([i, s]) => `${i}: ${s.name}`).join(', ')}.`,
      kind === 'tile' && CUSTOM_TILES.includes(id) ? `Ô cơ chế đang viết: ký hiệu "${id}", tên "${code.tiles[id]?.name}", ô đặc: ${code.tiles[id]?.solid ? 'có' : 'không'}. Mặc định (khi không gán cell.sprite trong start) ô được vẽ thành ô vuông màu (cell.sprite là hình chữ nhật Phaser).` : '',
      kind === 'enemy' ? `Kẻ địch đang viết: mã "${id}", tên "${project.enemies[id]?.name}".` : '',
      kind === 'skill' ? `Kỹ năng đang viết: mã "${id}", tên "${project.skills[id]?.name}", sát thương ${project.skills[id]?.damage}.` : '',
    ].filter(Boolean).join('\n');
    const system = `Bạn là chuyên gia lập trình game, viết mã JavaScript cho "Xưởng mã" của TG Studio (game 2D pixel chạy Phaser 3, khung 480x270).
Quy tắc bắt buộc:
- Mã là thân của MỘT file: không import / export, không dùng fetch, document, window, localStorage, eval, setTimeout (dùng tg.after / tg.every).
- Khai báo các hàm móc sự kiện ở cấp cao nhất (ví dụ: function update(tg, dt) { ... }) - game tự gọi đúng lúc. Biến trạng thái dùng chung đặt trong tg.vars, của một kẻ địch trong e.data, của một ô trong cell.data.
- Chỉ dùng các lệnh trong danh sách (đối tượng tg) và Math. Toạ độ tính bằng điểm ảnh, 1 ô = 16 điểm ảnh, trục y hướng xuống, vận tốc điểm ảnh / giây.
- Không vòng lặp vô hạn. Mã ngắn gọn, dễ đọc, chú thích ngắn bằng tiếng Việt cho người mới học.
${ctx}

${apiForAI(kind)}`;
    const prompt = mode === 'explain'
      ? `Giải thích file mã ${path} sau cho người mới học lập trình (tiếng Việt, 2-5 câu, nói mã làm gì trong game và chỗ nào có thể sửa). Trả code = "" (chuỗi rỗng).\n\n${text}`
      : mode === 'fix'
        ? `Sửa lỗi file mã ${path}. Giữ nguyên ý định, chỉ sửa chỗ sai.\nLỗi:\n${errs.join('\n') || '(không có thông báo lỗi)'}\n${req ? `Người dùng mô tả: ${req}\n` : ''}\nMã hiện tại:\n${text}\n\nTrả về TOÀN BỘ file đã sửa trong "code" và giải thích ngắn đã sửa gì trong "explain".`
        : `File: ${path}\nYêu cầu của người làm game: ${req}\n\nMã hiện tại của file (giữ lại phần còn đúng nếu không mâu thuẫn với yêu cầu; nếu là mã mẫu trống thì viết mới):\n${text || '(trống)'}\n\nTrả về TOÀN BỘ file mới trong "code" và giải thích ngắn (1-3 câu, tiếng Việt) trong "explain".${kind === 'tile' ? ' Có thể đề xuất tên ô ngắn trong "name".' : ''}`;
    try {
      const out = await askAI({ system, prompt, temperature: mode === 'write' ? 0.6 : 0.2, schema: { type: 'object', properties: { code: { type: 'string' }, explain: { type: 'string' }, name: { type: 'string' } }, required: ['code', 'explain'] } });
      const result = { code: stripFence(out.code).trim() ? `${stripFence(out.code).trim()}\n` : '', explain: String(out.explain ?? '').trim(), name: out.name };
      const bad = result.code ? syntaxCheck(result.code) : null;
      state.aiResult = result;
      state.aiMsg = bad ? `⚠ Mã AI viết còn lỗi cú pháp${bad.line ? ` dòng ${bad.line}` : ''} - vẫn có thể dùng rồi bấm "🩺 AI sửa lỗi".` : mode === 'explain' ? '' : '✓ AI đã viết xong. Xem lại rồi bấm "✔ Dùng mã này".';
    } catch (err) {
      state.aiMsg = `✕ ${err.message}`;
    } finally {
      state.aiBusy = false;
      aiButtons.forEach((b) => (b.disabled = false));
      renderAiOut();
    }
  };
  const aiButtons = [
    h('button', { type: 'button', class: 'btn primary small', id: 'code-ai-write', onclick: () => runAI('write') }, '✨ AI viết mã'),
    h('button', { type: 'button', class: 'btn small', id: 'code-ai-fix', onclick: () => runAI('fix') }, '🩺 AI sửa lỗi'),
    h('button', { type: 'button', class: 'btn small', id: 'code-ai-explain', onclick: () => runAI('explain') }, '💡 AI giải thích'),
  ];
  aiButtons.forEach((b) => (b.disabled = state.aiBusy));
  const apiSearch = h('input', { type: 'search', placeholder: 'Tìm lệnh (vd: máu, bắn, nổ)…', value: state.apiFilter, id: 'code-api-search' });
  const apiList = h('div', { class: 'code-api-list' });
  const norm = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').toLowerCase();
  const renderApi = () => {
    const q = norm(apiSearch.value.trim());
    apiList.replaceChildren(...API.filter(([n, d]) => !q || norm(`${n} ${d}`).includes(q)).map(([n, d, ins]) => h('button', { type: 'button', class: 'code-api', title: 'Bấm để chèn vào chỗ con trỏ', onclick: () => insertText(ins) }, h('code', {}, n), h('span', { class: 'muted small' }, d))));
  };
  apiSearch.addEventListener('input', () => ((state.apiFilter = apiSearch.value), renderApi()));
  renderApi();
  const hooks = HOOK_DOCS[kind] ?? [];
  const right = h('aside', { class: 'side right code-help' },
    h('section', { class: 'card code-ai' },
      h('h3', {}, '🤖 AI hỗ trợ viết mã'),
      h('p', { class: 'muted small' }, 'Mô tả cơ chế bạn muốn - AI viết mã dùng đúng lệnh của game. Bạn xem lại, dùng, rồi sửa tay tiếp.'),
      h('div', { class: 'chips' }, h('span', { class: 'muted small' }, '📝 Mẫu câu:'), h('button', { type: 'button', class: 'chip', 'data-code-tpl': '1', onclick: () => { aiPrompt.value = tplText; state.prompt = tplText; selectFirstSlot(aiPrompt); } }, tplText.replace(/\[[^\]]*\]/g, '…'))),
      aiPrompt,
      h('div', { class: 'row' }, ...aiButtons),
      aiOut,
    ),
    hooks.length ? h('section', { class: 'card' },
      h('h3', {}, '🪝 Hàm sự kiện của file này'),
      h('p', { class: 'muted small' }, 'Khai báo hàm có tên dưới đây - game tự gọi đúng lúc. Bấm để chèn khung hàm.'),
      ...hooks.map(([n, a, d]) => h('button', { type: 'button', class: 'code-api', 'data-hook': n, onclick: () => insertText(`\nfunction ${n}(${a}) {\n  \n}\n`) }, h('code', {}, `${n}(${a})`), h('span', { class: 'muted small' }, d))),
    ) : null,
    h('section', { class: 'card' }, h('h3', {}, '📚 Lệnh tg'), apiSearch, apiList),
    file ? examplesBox() : null,
  );

  host.replaceChildren(
    side,
    h('section', { class: 'main code-main' },
      header, ...meta,
      file ? editorHost : empty,
      file ? syntaxEl : null,
      bottom,
    ),
    right,
  );
  renderAiOut();
  refreshProblems();

  // ---- trình soạn (CodeMirror, nếu không tải được thì dùng ô chữ thường)
  if (file) {
    const doc = file.code;
    const fallback = () => {
      textarea = h('textarea', { class: 'code-textarea', spellcheck: 'false' }, doc);
      textarea.addEventListener('input', () => onEdit(textarea.value));
      editorHost.replaceChildren(textarea);
    };
    if (!cmLib) editorHost.replaceChildren(h('p', { class: 'muted small' }, 'Đang mở trình soạn mã…'));
    loadCM().then((lib) => {
      if (!editorHost.isConnected || state.path !== path) return;
      if (!lib) return fallback();
      view = makeEditor(lib, editorHost, doc, { onEdit, kind, path, problems: () => state.problems.filter((p) => p.path === path) });
      syntaxBox();
    });
  }
  live = {
    refreshProblems: () => (bottom.isConnected ? refreshProblems() : (live = null)),
    setDiagnostics: () => view?.tgRelint?.(),
  };
  // rời tab (phần tử bị thay): lưu ngay
  const obs = new MutationObserver(() => {
    if (!editorHost.isConnected && !bottom.isConnected) {
      flush();
      obs.disconnect();
    }
  });
  obs.observe(host, { childList: true });

  async function showOriginal() {
    const src = await originalSource(path, project).catch(() => '');
    const dlg = h('dialog', { class: 'code-dialog', id: 'code-original-dialog' },
      h('div', { class: 'code-dialog-head' }, h('strong', {}, `📄 Mã gốc có sẵn - ${path}`), h('span', { class: 'spacer' }),
        file || !TILE_DEFAULT[id] ? null : h('button', { type: 'button', class: 'btn small primary', onclick: () => (dlg.close(), create()) }, '＋ Viết lại bằng mã'),
        h('button', { type: 'button', class: 'btn small', onclick: () => dlg.close() }, 'Đóng')),
      h('p', { class: 'muted small' }, 'Đây là mã thật của engine (chỉ xem). Để thay đổi, viết file mã cho phần này - mã của bạn chạy thay / thêm vào phần có sẵn.'),
      h('pre', { class: 'code-src' }, src || '(không tìm thấy mã gốc)'));
    document.body.append(dlg);
    dlg.addEventListener('close', () => dlg.remove());
    dlg.showModal();
  }
}

/** Tạo trình soạn CodeMirror: tô màu JS, gợi ý lệnh tg, báo lỗi theo dòng. */
function makeEditor(lib, parent, doc, { onEdit, kind, problems }) {
  const { EditorView, basicSetup, EditorState, keymap, indentWithTab, javascript, javascriptLanguage, linter, lintGutter, oneDark, snippetCompletion } = lib;
  // gợi ý: tên lệnh trong tài liệu + khung hàm sự kiện
  const names = [];
  for (const [n, d, ins] of API) {
    for (const part of n.split(/\s*\/\s*|,\s*/)) {
      const label = part.replace(/\(.*$/, '').trim();
      if (/^[\w.$]+$/.test(label) && !names.some((x) => x.label === label)) names.push({ label, type: part.includes('(') ? 'function' : 'property', info: d, apply: part.includes('(') && label === n.replace(/\(.*$/, '') ? ins : label });
    }
  }
  const hookOpts = (HOOK_DOCS[kind] ?? []).map(([n, a, d]) => snippetCompletion(`function ${n}(${a}) {\n\t\${}\n}`, { label: `function ${n}`, type: 'keyword', info: d }));
  const complete = (ctx) => {
    const word = ctx.matchBefore(/[\w.$]*/);
    if (!word || (word.from === word.to && !ctx.explicit)) return null;
    return { from: word.from, options: [...names, ...hookOpts], validFor: /^[\w.$]*$/ };
  };
  const lint = (view) => {
    const text = view.state.doc.toString();
    const out = [];
    const at = (line) => view.state.doc.line(Math.max(1, Math.min(line, view.state.doc.lines)));
    const syn = syntaxCheck(text);
    if (syn?.line) {
      const l = at(syn.line);
      out.push({ from: l.from, to: l.to, severity: 'error', message: `${explainError(syn.message) || 'Lỗi cú pháp'} (${syn.message})` });
    }
    for (const p of problems()) {
      if (!p.line) continue;
      const l = at(p.line);
      out.push({ from: l.from, to: l.to, severity: 'error', message: `Khi chơi: ${p.message}${explainError(p.message) ? ` - ${explainError(p.message)}` : ''}` });
    }
    return out;
  };
  const view = new EditorView({
    parent,
    state: EditorState.create({
      doc,
      extensions: [
        basicSetup,
        keymap.of([indentWithTab]),
        javascript(),
        javascriptLanguage.data.of({ autocomplete: complete }),
        linter(lint, { delay: 500 }),
        lintGutter(),
        oneDark,
        EditorView.theme({ '&': { height: '100%', fontSize: '13px' }, '.cm-scroller': { fontFamily: 'ui-monospace, "JetBrains Mono", Menlo, Consolas, monospace' } }),
        EditorView.updateListener.of((u) => u.docChanged && onEdit(u.state.doc.toString())),
      ],
    }),
  });
  // lỗi khi chơi mới tới: gõ một thay đổi rỗng để linter chạy lại
  view.tgRelint = () => lib.forceLinting(view);
  parent.replaceChildren(view.dom);
  window.TG_CODE_VIEW = view; // cho kiểm thử tự động
  return view;
}
