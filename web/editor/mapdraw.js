// "🗺 Vẽ cả bản đồ": vẽ tự do toàn bộ màn chơi của một vùng đất (thay cho bản đồ ghép / tạo tự động).
// Dữ liệu: biome.map = { rows: [chuỗi ký tự], props: { "x,y": thông số ô } }, biome.useMap = true.
// Có cơ chế bản đồ (công tắc, cổng khoá, dịch chuyển, bệ nhún, thang, nước, dung nham...) - xem runtime/mapmech.js.
import { selection, setSelection } from './selection.js';
import { mapNavigator } from './navigator.js';
import { ARCHETYPES } from '../runtime/defaults.js';
import { generateLevel } from '../runtime/levelgen.js';
import { biomeGenre, setProject } from '../runtime/project.js';
import { generateDungeon } from '../runtime/dungeon.js';
import { THEMES } from '../runtime/themes.js';
import { LIBRARY } from '../runtime/library.js';
import { CUSTOM_TILES, CUSTOM_TILE_PROPS, ENEMY_MARKS, MECHANICS, cellProps, mechFor, propsKey } from '../runtime/mapmech.js';
import { aiReady } from './ai.js';
import { aiMap } from './ai-gen.js';
import { LIBRARY_DND, animCanvas, assetInfo, imageAssets, imageOptions } from './assets.js';
import { MAP_PRESETS, proceduralMap } from './mapgen.js';
import { bound, field, h, row, selectFirstSlot, slotKeys, slotsOk } from './ui.js';

/** Cọ cơ bản theo thể loại: [ký hiệu, tên, màu, phím tắt]. */
const BASE = {
  platformer: {
    terrain: [['#', 'Tường / đất', '#6b5a8e', '1'], ['.', 'Trống (tẩy)', null, '2'], ['=', 'Bục gỗ (nhảy xuyên)', '#c98a4b', '3'], ['^', 'Gai dưới đất', '#ff5a5a', '4'], ['v', 'Gai trên trần', '#ff5a5a', '5']],
    things: [['P', 'Điểm xuất phát', '#7dff9a'], ['D', 'Cổng ra', '#ffd166'], ['B', 'Trùm', '#ff3d6a'], ['c', 'Rương', '#f2c14e'], ['W', 'Bệ vũ khí', '#9ad0ff'], ['k', 'Thùng gỗ', '#a0703c'], ['o', 'Xu', '#ffe066'], ['S', 'Đền lửa', '#7ae0ff']],
    enemies: [['e', 'Kẻ địch mặt đất', '#ff9a5a'], ['b', 'Kẻ địch nặng', '#d9773b'], ['a', 'Kẻ địch bắn xa', '#e2a3ff'], ['f', 'Kẻ địch bay', '#7ae0ff']],
  },
  topdown: {
    terrain: [['#', 'Tường', '#4a3f63', '1'], ['.', 'Sàn (tẩy)', null, '2']],
    things: [['P', 'Điểm xuất phát', '#7dff9a'], ['D', 'Cửa xuống tầng', '#ffd166'], ['B', 'Trùm', '#ff3d6a'], ['c', 'Rương', '#f2c14e'], ['W', 'Bệ vũ khí', '#9ad0ff'], ['k', 'Thùng gỗ', '#a0703c'], ['o', 'Xu', '#ffe066']],
    enemies: [['e', 'Quái đuổi theo', '#ff9a5a'], ['b', 'Quái to khoẻ', '#d9773b'], ['a', 'Quái bắn phép', '#e2a3ff']],
  },
};
const TERRAIN_MECH = '~LHx';
/** Cơ chế có sẵn viết lại được bằng mã (có mã tương đương để bắt đầu). */
const CODE_TILES = 'JL~NhT';
const THING_MECH = 'NhA';
/** Các nhóm cọ hiện ở cột trái. */
/** Ô cơ chế tự tạo trong Xưởng mã (35 ký hiệu: 1-9 và một số chữ cái): như một cơ chế, hành vi do mã quyết định. */
const customTile = (project, ch) => {
  const t = project.code?.tiles?.[ch];
  return t && CUSTOM_TILES.includes(ch) ? { name: t.name, icon: '🧩', color: t.color, desc: `Ô cơ chế tự tạo${t.solid ? ' (ô đặc)' : ''} - hành vi viết bằng mã ở Xưởng mã (file tile/${ch}.js).`, props: CUSTOM_TILE_PROPS } : null;
};
const openCode = (path) => window.dispatchEvent(new CustomEvent('tg-open-code', { detail: path }));
function brushGroups(genre, project) {
  const b = BASE[genre];
  const mech = mechFor(genre).map(([ch, m]) => [ch, `${m.icon} ${m.name}`, m.color]);
  const custom = Object.keys(project?.code?.tiles ?? {}).map((ch) => customTile(project, ch)).filter(Boolean);
  return [
    ['🧩 Ô tự tạo (viết bằng mã)', Object.keys(project?.code?.tiles ?? {}).filter((ch) => customTile(project, ch)).map((ch, i) => [ch, `🧩 ${custom[i].name}`, custom[i].color])],
    ['Địa hình', [...b.terrain, ...mech.filter(([ch]) => TERRAIN_MECH.includes(ch))]],
    ['Cơ chế (công tắc, cổng, dịch chuyển...)', mech.filter(([ch]) => !TERRAIN_MECH.includes(ch) && !THING_MECH.includes(ch))],
    ['Đồ vật', [...b.things, ...mech.filter(([ch]) => THING_MECH.includes(ch))]],
    ['Kẻ địch', b.enemies],
  ];
}
const TOOLS = [
  ['pen', '✏ Bút'], ['pick', '👆 Chọn & sửa ô'], ['move', '✋ Di chuyển vật thể (kéo thả)'], ['select', '⬚ Chọn vùng (chép / dán / xoá)'],
  ['line', '╱ Đường thẳng'], ['rect', '▭ Tô hình chữ nhật'], ['fill', '🪣 Đổ đầy'],
];
const TERRAIN = '#.=^v~LHx';
const BRUSH_DND = 'text/x-tg-brush';
const ENEMY_DND = 'text/x-tg-enemy';
const ZOOMS = { 8: 'Nhỏ', 12: 'Vừa', 16: 'To', 22: 'Rất to' };
const ROLE_MARK = { shambler: 'e', brute: 'b', archer: 'a', bat: 'f', 'td-chaser': 'e', 'td-tank': 'b', 'td-shooter': 'a' };
const state = { biome: 0, brush: '#', tool: 'pen', zoom: 12, undo: [], redo: [], aiPrompt: '', aiBusy: false, aiMsg: '', sel: null, region: null, clip: null, openGroups: { 1: true, 2: true, 3: true, 4: true } };

/** Bản đồ trắng: khung tường, sàn ở dưới (màn hình ngang) hoặc phòng kín (nhìn từ trên), có sẵn P và D. */
/** Mở bản đồ của một vùng (từ thanh điều hướng, trang Chiến dịch...). */
export function setMapBiome(i, projectId) {
  if (projectId) state.projectId = projectId;
  if (state.biome === i) return;
  state.biome = i;
  state.undo = [];
  state.redo = [];
  state.sel = null;
  state.region = null;
}

export function blankMap(genre, w, hh) {
  return Array.from({ length: hh }, (_, y) => Array.from({ length: w }, (_, x) => {
    if (x === 0 || y === 0 || x === w - 1 || y === hh - 1) return '#';
    if (genre === 'platformer' && y >= hh - 2) return '#';
    if (x === 3 && y === (genre === 'platformer' ? hh - 3 : 3)) return 'P';
    if (x === w - 4 && y === (genre === 'platformer' ? hh - 3 : hh - 4)) return 'D';
    return '.';
  }).join(''));
}

/** Bản đồ ngẫu nhiên (dùng bộ tạo màn của game) để người dùng sửa tiếp. */
export function randomMap(project, index) {
  const p = structuredClone(project);
  p.biomes[index].useMap = false;
  setProject(p);
  const seed = Math.floor(Math.random() * 1e9);
  if (biomeGenre(project, index) === 'topdown') {
    const L = generateDungeon(index, seed);
    const g = L.grid.map((r) => [...r]);
    g[L.start.cy][L.start.cx] = 'P';
    g[L.exit.cy][L.exit.cx] = project.biomes[index].boss ? 'B' : 'D';
    if (project.biomes[index].boss) g[L.exit.cy][Math.min(L.width - 2, L.exit.cx + 2)] = 'D';
    for (const r of L.rooms) {
      if (r === L.start || r === L.exit) continue;
      for (let n = 0; n < 2; n++) {
        const x = r.x1 + Math.floor(Math.random() * (r.x2 - r.x1 + 1));
        const y = r.y1 + Math.floor(Math.random() * (r.y2 - r.y1 + 1));
        if (g[y][x] === '.') g[y][x] = Math.random() < 0.15 ? 'c' : Math.random() < 0.25 ? 'a' : 'e';
      }
    }
    return g.map((r) => r.join(''));
  }
  const L = generateLevel(index, seed);
  const g = L.grid.map((r) => [...r]);
  const ROLE = { shambler: 'e', brute: 'b', archer: 'a', bat: 'f', warden: 'B' };
  const put = (e, ch) => {
    const x = Math.floor(e.x / 16);
    const y = Math.floor((e.y - 1) / 16);
    if (g[y]?.[x] === '.') g[y][x] = ch;
  };
  for (const e of L.entities) {
    if (e.type === 'player') put(e, 'P');
    else if (e.type === 'door') put(e, 'D');
    else if (e.type === 'enemy') put(e, ROLE[project.enemies[e.kind]?.archetype] ?? 'e');
    else if (e.type === 'chest') put(e, 'c');
    else if (e.type === 'altar') put(e, 'W');
    else if (e.type === 'crate') put(e, 'k');
    else if (e.type === 'coin') put({ x: e.x, y: e.y + 6 }, 'o');
    else if (e.type === 'shrine') put(e, 'S');
  }
  return g.map((r) => r.join(''));
}

/** Kiểm tra bản đồ: điểm xuất phát, cổng, trùm, đường đi, cơ chế (kênh công tắc, cặp dịch chuyển, chìa khoá...). */
export function checkMap(project, biome) {
  const rows = biome.map?.rows ?? [];
  const props = biome.map?.props ?? {};
  const out = [];
  const all = rows.join('');
  const count = (ch) => [...all].filter((c) => c === ch).length;
  const td = (['platformer', 'topdown'].includes(biome.genre) ? biome.genre : project.genre) === 'topdown';
  if (count('P') !== 1) out.push(['error', count('P') ? `Có ${count('P')} điểm xuất phát (P) - chỉ cần 1.` : 'Chưa có điểm xuất phát (P) - game sẽ tự đặt ở bên trái.']);
  if (!count('D')) out.push(['error', 'Chưa có cổng ra (D) - game sẽ tự đặt ở chỗ xa nhất.']);
  if (biome.boss && !count('B')) out.push(['warn', 'Vùng có trùm nhưng chưa vẽ ô trùm (B) - trùm sẽ đứng cạnh cổng.']);
  if (count('B') && !biome.boss) out.push(['warn', 'Có ô trùm (B) nhưng vùng chưa chọn trùm (bảng bên phải) - ô này bỏ trống.']);
  if (!/[ebaf]/.test(all)) out.push(['warn', 'Chưa có chỗ đặt kẻ địch (e / b / a' + (td ? '' : ' / f') + ').']);
  for (const ch of CUSTOM_TILES) {
    if (!all.includes(ch)) continue;
    if (!project.code?.tiles?.[ch]) out.push(['error', `Có ô "${ch}" nhưng chưa tạo ô cơ chế ${ch} trong Xưởng mã - ô này sẽ trống.`]);
    else if (!project.code?.files?.[`tile/${ch}.js`]?.code?.trim()) out.push(['tip', `Ô "${project.code.tiles[ch].name}" chưa có mã - mới chỉ là ô màu${project.code.tiles[ch].solid ? ' đặc' : ''}. Mở Xưởng mã để viết hành vi.`]);
  }
  // cơ chế
  const cells = (ch) => rows.flatMap((r, y) => [...r].map((c, x) => (c === ch ? { x, y, p: cellProps(biome.map, x, y, ch) } : null)).filter(Boolean));
  const swCh = new Set(cells('s').map((c) => Number(c.p.ch)));
  const blockCh = new Set(cells('I').map((c) => Number(c.p.ch)));
  for (const ch of blockCh) if (!swCh.has(ch)) out.push(['error', `Khối công tắc kênh ${ch} không có công tắc nào cùng kênh - không mở được.`]);
  for (const ch of swCh) if (!blockCh.has(ch)) out.push(['warn', `Công tắc kênh ${ch} chưa nối với khối nào (đặt "Khối công tắc" cùng kênh).`]);
  const tp = {};
  for (const c of cells('T')) tp[c.p.ch] = (tp[c.p.ch] ?? 0) + 1;
  for (const [ch, n] of Object.entries(tp)) if (n < 2) out.push(['warn', `Cổng dịch chuyển kênh ${ch} chỉ có 1 cái - cần ít nhất 2 cổng cùng kênh.`]);
  // cổng khoá: các ô liền nhau là một cổng
  const gates = cells('G');
  const seenG = new Set();
  let gateGroups = 0;
  for (const g of gates) {
    if (seenG.has(`${g.x},${g.y}`)) continue;
    gateGroups++;
    const todo = [g];
    while (todo.length) {
      const c = todo.pop();
      const k = `${c.x},${c.y}`;
      if (seenG.has(k)) continue;
      seenG.add(k);
      for (const n of gates) if (Math.abs(n.x - c.x) + Math.abs(n.y - c.y) === 1) todo.push(n);
    }
  }
  if (gateGroups > count('K')) out.push(['error', `Có ${gateGroups} cổng khoá nhưng chỉ ${count('K')} chìa khoá - người chơi bị kẹt.`]);
  for (const c of cells('A')) if (!c.p.sprite) out.push(['warn', `Trang trí ở ô (${c.x}, ${c.y}) chưa chọn hình - dùng 👆 Chọn & sửa ô.`]);
  for (const k of Object.keys(props)) {
    const [x, y] = k.split(',').map(Number);
    const kind = props[k].kind;
    if (kind && !project.enemies[kind]) out.push(['warn', `Ô (${x}, ${y}) chọn kẻ địch đã bị xoá - sẽ chọn ngẫu nhiên.`]);
  }
  const p = rows.findIndex((r) => r.includes('P'));
  const d = rows.findIndex((r) => r.includes('D'));
  if (p >= 0 && d >= 0) {
    // tìm đường qua ô không phải tường (khối / cổng / gạch vỡ coi như đi qua được vì mở được)
    const start = [rows[p].indexOf('P'), p];
    const goal = `${rows[d].indexOf('D')},${d}`;
    const tele = cells('T');
    const seen = new Set([start.join()]);
    const q = [start];
    while (q.length) {
      const [x, y] = q.shift();
      if (`${x},${y}` === goal) break;
      const next = [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]];
      if (rows[y][x] === 'T') for (const t of tele) if (t.p.ch === cellProps(biome.map, x, y, 'T').ch) next.push([t.x, t.y]);
      for (const [nx, ny] of next) {
        const k = `${nx},${ny}`;
        if (seen.has(k) || rows[ny]?.[nx] === undefined || rows[ny][nx] === '#') continue;
        seen.add(k);
        q.push([nx, ny]);
      }
    }
    if (!seen.has(goal)) out.push(['error', 'Không có đường từ điểm xuất phát (P) tới cổng ra (D) - bị tường chặn kín.']);
  }
  if (!td) {
    const hh = rows.length;
    if (rows[hh - 1] && !rows[hh - 1].includes('#') && !rows[hh - 2]?.includes('#')) out.push(['warn', 'Hai hàng dưới cùng không có đất - người chơi có thể rơi khỏi màn.']);
  }
  return out;
}

// ảnh thu nhỏ của hình (trang trí / kẻ địch) để vẽ lên ô
const thumbs = new Map();
function thumb(project, id, onLoad) {
  if (!id) return null;
  if (!thumbs.has(id)) {
    const a = assetInfo(project, id);
    if (!a) return null;
    const img = new Image();
    img.onload = onLoad;
    img.src = a.src;
    thumbs.set(id, { img, a });
  }
  const t = thumbs.get(id);
  return t.img.complete && t.img.width ? t : null;
}

export function mapPanel(host, project, changed, { onPlay, go } = {}) {
  const redraw = () => mapPanel(host, project, changed, { onPlay, go });
  if (state.projectId === project.id) state.biome = Math.min(state.biome, project.biomes.length - 1);
  // kiểu bản đồ của vùng đang vẽ (mỗi vùng có thể khác thể loại game): bộ cọ, cỡ, bộ tạo tự động theo kiểu đó
  const G = biomeGenre(project, state.projectId === project.id ? state.biome : 0);
  const td = G === 'topdown';
  const groups = brushGroups(G, project);
  const mechOf = (ch) => MECHANICS[ch] ?? customTile(project, ch);
  const brushes = groups.flatMap(([, list]) => list);
  // đổi sang dự án khác: mở bản đồ đầu tiên, xoá lịch sử hoàn tác của dự án cũ
  if (state.projectId !== project.id) {
    state.projectId = project.id;
    state.biome = 0;
    state.undo = [];
    state.redo = [];
    state.sel = null;
    state.region = null;
  }
  state.biome = Math.min(state.biome, project.biomes.length - 1);
  setSelection('mapBiome', state.biome);
  const biome = project.biomes[state.biome];
  const color = Object.fromEntries(brushes.map(([ch, , c]) => [ch, c]));
  const nameOf = (ch) => brushes.find((b) => b[0] === ch)?.[1] ?? ch;
  let grid = biome.map?.rows.map((r) => [...r]) ?? null;
  let props = structuredClone(biome.map?.props ?? {});
  const size = { w: grid?.[0].length ?? (td ? 60 : 96), h: grid?.length ?? (td ? 40 : 28) };
  if (state.sel && (!grid || !grid[state.sel.y]?.[state.sel.x])) state.sel = null;
  if (state.region && !grid) state.region = null;

  const commit = () => {
    biome.map = { rows: grid.map((r) => r.join('')) };
    // bỏ thông số của ô đã đổi ký hiệu
    for (const k of Object.keys(props)) {
      const [x, y] = k.split(',').map(Number);
      if (!grid[y]?.[x] || '#.'.includes(grid[y][x])) delete props[k];
    }
    if (Object.keys(props).length) biome.map.props = structuredClone(props);
    changed('map');
  };
  const snapshot = () => {
    state.undo.push(JSON.stringify(biome.map ?? null));
    if (state.undo.length > 60) state.undo.shift();
    state.redo = [];
  };
  const restore = (from, to) => {
    if (!from.length) return;
    to.push(JSON.stringify(biome.map ?? null));
    const m = JSON.parse(from.pop());
    if (m) biome.map = m;
    else delete biome.map;
    changed('map');
    redraw();
  };

  // ---------------------------------------------------------------- khung vẽ + lớp phủ (vùng chọn, đường nối cơ chế)
  const canvas = h('canvas', { class: 'map-canvas', tabindex: 0 });
  const overlay = h('canvas', { class: 'map-overlay' });
  const ctx = canvas.getContext('2d');
  const octx = overlay.getContext('2d');
  const Z = () => state.zoom;
  let repaintSoon = null;
  const thumbLoaded = () => {
    clearTimeout(repaintSoon);
    repaintSoon = setTimeout(() => grid && paintAll(), 60);
  };
  function paintCell(x, y) {
    const z = Z();
    const ch = grid[y][x];
    const X = x * z;
    const Y = y * z;
    ctx.fillStyle = (x + y) % 2 ? '#15101f' : '#120d1b';
    ctx.fillRect(X, Y, z, z);
    const pr = () => cellProps({ props }, x, y, ch);
    const label = (text, col = '#120d1b', k = 0.62) => {
      if (z < 12) return;
      ctx.fillStyle = col;
      ctx.font = `bold ${Math.round(z * k)}px system-ui`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, X + z / 2, Y + z * 0.55);
    };
    const corner = (n) => {
      if (z < 12) return;
      ctx.fillStyle = '#fff';
      ctx.font = `bold ${Math.round(z * 0.42)}px system-ui`;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'bottom';
      ctx.fillText(String(n), X + z - 1, Y + z);
    };
    switch (ch) {
      case '#':
        ctx.fillStyle = color['#'];
        ctx.fillRect(X, Y, z, z);
        ctx.fillStyle = 'rgba(255,255,255,0.08)';
        ctx.fillRect(X, Y, z, Math.max(1, z / 6));
        return;
      case '.':
        return;
      case '=':
        ctx.fillStyle = color['='];
        ctx.fillRect(X, Y, z, Math.max(2, z / 3));
        return;
      case '^':
      case 'v':
        ctx.fillStyle = '#ff5a5a';
        ctx.beginPath();
        if (ch === '^') ctx.moveTo(X, Y + z), ctx.lineTo(X + z / 2, Y + z * 0.3), ctx.lineTo(X + z, Y + z);
        else ctx.moveTo(X, Y), ctx.lineTo(X + z / 2, Y + z * 0.7), ctx.lineTo(X + z, Y);
        ctx.fill();
        return;
      case '~':
        ctx.fillStyle = 'rgba(58,141,224,0.65)';
        ctx.fillRect(X, Y, z, z);
        ctx.fillStyle = 'rgba(191,227,255,0.7)';
        ctx.fillRect(X, Y, z, Math.max(1, z / 8));
        return;
      case 'L':
        ctx.fillStyle = '#ff6a1a';
        ctx.fillRect(X, Y, z, z);
        ctx.fillStyle = '#ffd060';
        ctx.fillRect(X + z * 0.15, Y + z * 0.15, z * 0.25, z * 0.12);
        ctx.fillRect(X + z * 0.6, Y + z * 0.45, z * 0.2, z * 0.12);
        return;
      case 'H':
        ctx.fillStyle = '#c8a26a';
        ctx.fillRect(X + z * 0.18, Y, Math.max(1, z * 0.12), z);
        ctx.fillRect(X + z * 0.7, Y, Math.max(1, z * 0.12), z);
        ctx.fillRect(X + z * 0.18, Y + z * 0.25, z * 0.64, Math.max(1, z * 0.1));
        ctx.fillRect(X + z * 0.18, Y + z * 0.7, z * 0.64, Math.max(1, z * 0.1));
        return;
      case 'x':
        ctx.fillStyle = '#9b6b43';
        ctx.fillRect(X, Y, z, z);
        ctx.strokeStyle = '#4a2a12';
        ctx.beginPath();
        ctx.moveTo(X + z * 0.2, Y + z * 0.1), ctx.lineTo(X + z * 0.45, Y + z * 0.5), ctx.lineTo(X + z * 0.3, Y + z * 0.9);
        ctx.moveTo(X + z * 0.45, Y + z * 0.5), ctx.lineTo(X + z * 0.85, Y + z * 0.62);
        ctx.stroke();
        return;
      case 'I': {
        const p = pr();
        ctx.fillStyle = p.invert ? 'rgba(63,174,134,0.35)' : '#3fae86';
        ctx.fillRect(X, Y, z, z);
        ctx.strokeStyle = '#7fe3bf';
        ctx.strokeRect(X + 0.5, Y + 0.5, z - 1, z - 1);
        corner(p.ch);
        return;
      }
      case 'G':
        ctx.fillStyle = '#c9902c';
        ctx.fillRect(X, Y, z, z);
        ctx.fillStyle = '#2a1a08';
        ctx.beginPath();
        ctx.arc(X + z / 2, Y + z * 0.45, z * 0.13, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillRect(X + z * 0.44, Y + z * 0.45, z * 0.12, z * 0.3);
        return;
      case 'A': {
        const t = thumb(project, pr().sprite, thumbLoaded);
        if (t) {
          const { img, a } = t;
          const fw = a.frameW || img.width;
          const fh = a.frameH || img.height;
          const cols = Math.max(1, Math.floor(img.width / fw));
          const i = a.start | 0;
          const k = Math.min((z * 1.6) / fh, (z * 1.6) / fw);
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(img, (i % cols) * fw, Math.floor(i / cols) * fh, fw, fh, X + z / 2 - (fw * k) / 2, Y + z - fh * k, fw * k, fh * k);
          return;
        }
        break;
      }
      default:
        break;
    }
    // vật thể: chấm tròn màu + chữ / biểu tượng
    const enemyKind = ENEMY_MARKS.includes(ch) ? props[propsKey(x, y)]?.kind : null;
    const e = enemyKind ? project.enemies[enemyKind] : null;
    const t = e?.asset ? thumb(project, e.asset, thumbLoaded) : null;
    if (t) {
      const { img, a } = t;
      const fw = a.frameW || img.width;
      const fh = a.frameH || img.height;
      const k = Math.min((z * 1.3) / fh, (z * 1.3) / fw);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(img, 0, 0, fw, fh, X + z / 2 - (fw * k) / 2, Y + z - fh * k, fw * k, fh * k);
      return;
    }
    ctx.fillStyle = color[ch] ?? '#888';
    ctx.beginPath();
    ctx.arc(X + z / 2, Y + z / 2, z * 0.42, 0, Math.PI * 2);
    ctx.fill();
    if (e) {
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = Math.max(1, z / 10);
      ctx.stroke();
      ctx.lineWidth = 1;
    }
    const m = MECHANICS[ch];
    if (CUSTOM_TILES.includes(ch)) label(ch, '#120d1b', 0.6);
    else if (m) {
      label(m.icon, '#120d1b', 0.6);
      if (ch === 's' || ch === 'T') corner(pr().ch);
    } else label(ch);
  }
  function paintAll() {
    const z = Z();
    canvas.width = overlay.width = size.w * z;
    canvas.height = overlay.height = size.h * z;
    for (let y = 0; y < size.h; y++) for (let x = 0; x < size.w; x++) paintCell(x, y);
    // lưới phòng 24×14 (màn hình ngang): bản đồ nhỏ và vùng trùm theo ô này
    if (!td) {
      ctx.strokeStyle = 'rgba(255,209,102,0.18)';
      ctx.setLineDash([4, 4]);
      for (let x = 24; x < size.w; x += 24) ctx.strokeRect(x * z + 0.5, 0, 0, size.h * z);
      for (let y = 14; y < size.h; y += 14) ctx.strokeRect(0, y * z + 0.5, size.w * z, 0);
      ctx.setLineDash([]);
    }
    paintOverlay();
  }
  let hover = null;
  function paintOverlay() {
    const z = Z();
    octx.clearRect(0, 0, overlay.width, overlay.height);
    if (!grid) return;
    const c = (x) => x * z + z / 2;
    // đường nối: công tắc → khối cùng kênh, cặp cổng dịch chuyển, quãng đường bục di chuyển
    const list = (ch) => grid.flatMap((r, y) => r.map((v, x) => (v === ch ? { x, y, p: cellProps({ props }, x, y, ch) } : null)).filter(Boolean));
    const blocks = list('I');
    octx.lineWidth = Math.max(1, z / 8);
    octx.setLineDash([z / 3, z / 4]);
    octx.strokeStyle = 'rgba(90,209,160,0.75)';
    for (const s of list('s')) for (const b of blocks) if (Number(b.p.ch) === Number(s.p.ch)) {
      octx.beginPath();
      octx.moveTo(c(s.x), c(s.y));
      octx.lineTo(c(b.x), c(b.y));
      octx.stroke();
    }
    octx.strokeStyle = 'rgba(176,122,255,0.85)';
    const tps = list('T');
    for (let i = 0; i < tps.length; i++) for (let j = i + 1; j < tps.length; j++) if (Number(tps[i].p.ch) === Number(tps[j].p.ch)) {
      octx.beginPath();
      octx.moveTo(c(tps[i].x), c(tps[i].y));
      octx.lineTo(c(tps[j].x), c(tps[j].y));
      octx.stroke();
    }
    octx.setLineDash([]);
    octx.strokeStyle = 'rgba(224,160,96,0.9)';
    for (const m of list('M')) {
      const d = Number(m.p.dist) || 4;
      octx.beginPath();
      octx.moveTo(c(m.x), c(m.y));
      if (m.p.dir === 'v') octx.lineTo(c(m.x), c(m.y + d));
      else octx.lineTo(c(m.x + d), c(m.y));
      octx.stroke();
      octx.strokeRect((m.p.dir === 'v' ? m.x : m.x + d) * z + 1, (m.p.dir === 'v' ? m.y + d : m.y) * z + 1, z - 2, z - 2);
    }
    octx.lineWidth = 1;
    // vùng chọn
    const r = state.region;
    if (r) {
      octx.fillStyle = 'rgba(255,209,102,0.12)';
      octx.fillRect(r.x1 * z, r.y1 * z, (r.x2 - r.x1 + 1) * z, (r.y2 - r.y1 + 1) * z);
      octx.strokeStyle = '#ffd166';
      octx.setLineDash([5, 4]);
      octx.strokeRect(r.x1 * z + 0.5, r.y1 * z + 0.5, (r.x2 - r.x1 + 1) * z - 1, (r.y2 - r.y1 + 1) * z - 1);
      octx.setLineDash([]);
    }
    // xem trước khi dán
    if (state.tool === 'paste' && state.clip && hover) {
      octx.globalAlpha = 0.5;
      octx.fillStyle = '#7ae0ff';
      octx.fillRect(hover[0] * z, hover[1] * z, state.clip.w * z, state.clip.h * z);
      octx.globalAlpha = 1;
    }
    // ô đang chọn
    if (state.sel) {
      octx.strokeStyle = '#fff';
      octx.lineWidth = 2;
      octx.strokeRect(state.sel.x * z - 1, state.sel.y * z - 1, z + 2, z + 2);
      octx.lineWidth = 1;
    }
  }
  const cellAt = (e) => {
    const r = canvas.getBoundingClientRect();
    return [Math.floor(((e.clientX - r.left) / r.width) * size.w), Math.floor(((e.clientY - r.top) / r.height) * size.h)];
  };
  const inside = (x, y) => x >= 0 && y >= 0 && x < size.w && y < size.h;
  const set = (x, y, ch, pr) => {
    if (!inside(x, y)) return;
    // đang "cầm" một hình (bấm hình ở dải Hình động): ô trang trí mới mang hình đó
    if (ch === 'A' && !pr && state.placeSprite) pr = { sprite: state.placeSprite };
    const k = propsKey(x, y);
    if (grid[y][x] !== ch) delete props[k];
    if (pr) props[k] = { ...pr };
    if (grid[y][x] === ch && !pr) return;
    // điểm xuất phát chỉ có một: xoá P cũ
    if (ch === 'P') grid.forEach((r, yy) => r.forEach((c, xx) => c === 'P' && ((grid[yy][xx] = '.'), paintCell(xx, yy))));
    grid[y][x] = ch;
    paintCell(x, y);
  };
  const line = (x0, y0, x1, y1, ch) => {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= n; i++) set(Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n), ch);
  };
  const flood = (x, y, ch) => {
    const target = grid[y]?.[x];
    if (target === undefined || target === ch) return;
    const q = [[x, y]];
    while (q.length) {
      const [cx, cy] = q.pop();
      if (grid[cy]?.[cx] !== target) continue;
      grid[cy][cx] = ch;
      delete props[propsKey(cx, cy)];
      q.push([cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]);
    }
    paintAll();
  };
  const hasProps = (ch) => Boolean(mechOf(ch)?.props?.length) || ENEMY_MARKS.includes(ch);
  const select = (x, y) => {
    state.sel = inside(x, y) ? { x, y } : null;
    // "Thử từ ô đang chọn": khung xem song song / chơi thử đặt nhân vật ở ô này
    setSelection('mapStart', state.startHere && state.sel ? `${state.biome}:${state.sel.x},${state.sel.y}` : null);
    renderInspector();
    paintOverlay();
  };

  // ---------------------------------------------------------------- vùng chọn: chép / cắt / dán / xoá / lật
  const regionCells = (r) => {
    const out = [];
    for (let y = r.y1; y <= r.y2; y++) for (let x = r.x1; x <= r.x2; x++) out.push([x, y]);
    return out;
  };
  const copyRegion = () => {
    const r = state.region;
    if (!r) return;
    state.clip = { w: r.x2 - r.x1 + 1, h: r.y2 - r.y1 + 1, cells: [], props: {} };
    for (let y = r.y1; y <= r.y2; y++) state.clip.cells.push(grid[y].slice(r.x1, r.x2 + 1));
    for (const [x, y] of regionCells(r)) if (props[propsKey(x, y)]) state.clip.props[`${x - r.x1},${y - r.y1}`] = structuredClone(props[propsKey(x, y)]);
    renderInspector();
  };
  const clearRegion = () => {
    const r = state.region;
    if (!r) return;
    snapshot();
    for (const [x, y] of regionCells(r)) set(x, y, '.');
    commit();
    renderChecks();
  };
  const fillRegion = () => {
    const r = state.region;
    if (!r) return;
    snapshot();
    for (const [x, y] of regionCells(r)) set(x, y, state.brush);
    commit();
    renderChecks();
  };
  const flipRegion = () => {
    const r = state.region;
    if (!r) return;
    snapshot();
    const old = grid.map((row) => [...row]);
    const oldProps = structuredClone(props);
    for (const [x, y] of regionCells(r)) {
      const sx = r.x2 - (x - r.x1);
      grid[y][x] = old[y][sx];
      delete props[propsKey(x, y)];
      if (oldProps[propsKey(sx, y)]) props[propsKey(x, y)] = oldProps[propsKey(sx, y)];
    }
    paintAll();
    commit();
  };
  const paste = (x0, y0) => {
    const c = state.clip;
    if (!c) return;
    snapshot();
    c.cells.forEach((rowc, dy) => rowc.forEach((ch, dx) => set(x0 + dx, y0 + dy, ch, c.props[`${dx},${dy}`])));
    state.region = { x1: x0, y1: y0, x2: Math.min(size.w - 1, x0 + c.w - 1), y2: Math.min(size.h - 1, y0 + c.h - 1) };
    commit();
    paintOverlay();
    renderChecks();
    renderInspector();
  };

  // ---------------------------------------------------------------- chuột / bút
  let drag = null;
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('pointerdown', (e) => {
    if (!grid) return;
    canvas.focus();
    canvas.setPointerCapture(e.pointerId);
    const [x, y] = cellAt(e);
    if (!inside(x, y)) return;
    const right = e.button === 2;
    if (state.tool === 'pick' && !right) return select(x, y);
    if (state.tool === 'select') {
      if (right) {
        state.region = null;
        renderInspector();
        return paintOverlay();
      }
      drag = { region: true, x, y };
      state.region = { x1: x, y1: y, x2: x, y2: y };
      return paintOverlay();
    }
    if (state.tool === 'paste' && !right) return paste(x, y);
    const ch = right ? '.' : state.brush;
    if (state.tool === 'move' && !right) {
      if (TERRAIN.includes(grid[y][x])) return; // chỉ nắm được vật thể (P, D, quái, rương, cơ chế...)
      snapshot();
      drag = { move: grid[y][x], x, y, pr: props[propsKey(x, y)] };
      canvas.classList.add('grabbing');
      return;
    }
    snapshot();
    if (state.tool === 'fill') {
      flood(x, y, ch);
      return commit();
    }
    drag = { x, y, lx: x, ly: y, ch, base: grid.map((r) => [...r]), baseProps: structuredClone(props) };
    if (state.tool === 'pen') {
      set(x, y, ch);
      if (!right && hasProps(ch)) {
        state.sel = { x, y }; // vừa đặt vật có thông số: mở bảng sửa ngay
        renderInspector();
      }
    }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!grid) return;
    const [x, y] = cellAt(e);
    hover = inside(x, y) ? [x, y] : null;
    status.textContent = hover ? `Ô (${x}, ${y}) · ${nameOf(grid[y][x])}` : '';
    if (state.tool === 'paste') paintOverlay();
    if (!drag) return;
    if (drag.region) {
      state.region = { x1: Math.max(0, Math.min(drag.x, x)), y1: Math.max(0, Math.min(drag.y, y)), x2: Math.min(size.w - 1, Math.max(drag.x, x)), y2: Math.min(size.h - 1, Math.max(drag.y, y)) };
      return paintOverlay();
    }
    if (drag.move) {
      if ((x !== drag.x || y !== drag.y) && grid[y]?.[x] === '.') {
        grid[drag.y][drag.x] = '.';
        delete props[propsKey(drag.x, drag.y)];
        paintCell(drag.x, drag.y);
        grid[y][x] = drag.move;
        if (drag.pr) props[propsKey(x, y)] = drag.pr;
        paintCell(x, y);
        if (state.sel?.x === drag.x && state.sel?.y === drag.y) state.sel = { x, y };
        drag.x = x;
        drag.y = y;
        paintOverlay();
      }
      return;
    }
    if (state.tool === 'pen') {
      line(drag.lx, drag.ly, x, y, drag.ch);
      drag.lx = x;
      drag.ly = y;
    } else if (state.tool === 'line' || state.tool === 'rect') {
      grid = drag.base.map((r) => [...r]);
      props = structuredClone(drag.baseProps);
      if (state.tool === 'line') line(drag.x, drag.y, x, y, drag.ch);
      else for (let yy = Math.min(drag.y, y); yy <= Math.max(drag.y, y); yy++) for (let xx = Math.min(drag.x, x); xx <= Math.max(drag.x, x); xx++) if (grid[yy]?.[xx] !== undefined) {
        grid[yy][xx] = drag.ch;
        delete props[propsKey(xx, yy)];
      }
      paintAll();
    }
  });
  const end = () => {
    if (!drag) return;
    const wasRegion = drag.region;
    drag = null;
    canvas.classList.remove('grabbing');
    if (wasRegion) return renderInspector();
    commit();
    renderChecks();
    paintOverlay();
    if (state.sel) renderInspector();
  };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('pointerleave', () => {
    hover = null;
    if (state.tool === 'paste') paintOverlay();
  });

  // kéo thả: cọ, hình động (thư viện / tự vẽ), kẻ địch của game
  const DND_TYPES = [BRUSH_DND, LIBRARY_DND, ENEMY_DND];
  canvas.addEventListener('dragover', (e) => {
    if (!grid || !DND_TYPES.some((t) => e.dataTransfer.types.includes(t))) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    canvas.classList.add('drop-over');
  });
  canvas.addEventListener('dragleave', () => canvas.classList.remove('drop-over'));
  canvas.addEventListener('drop', (e) => {
    canvas.classList.remove('drop-over');
    if (!grid) return;
    const [x, y] = cellAt(e);
    if (!inside(x, y)) return;
    const ch = e.dataTransfer.getData(BRUSH_DND);
    const sprite = e.dataTransfer.getData(LIBRARY_DND);
    const enemy = e.dataTransfer.getData(ENEMY_DND);
    if (!ch && !sprite && !enemy) return;
    e.preventDefault();
    snapshot();
    if (ch) set(x, y, ch);
    else if (sprite) set(x, y, 'A', { sprite });
    else if (enemy) {
      const def = project.enemies[enemy];
      if (ARCHETYPES[def?.archetype]?.role === 'boss') {
        set(x, y, 'B');
        biome.boss = enemy;
      } else set(x, y, ROLE_MARK[def?.archetype] ?? 'e', { kind: enemy });
    }
    commit();
    renderChecks();
    select(x, y);
  });
  canvas.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    const mod = e.ctrlKey || e.metaKey;
    if (mod && k === 'z') return e.preventDefault(), e.shiftKey ? restore(state.redo, state.undo) : restore(state.undo, state.redo);
    if (mod && k === 'y') return e.preventDefault(), restore(state.redo, state.undo);
    if (mod && k === 'c' && state.region) return e.preventDefault(), copyRegion();
    if (mod && k === 'x' && state.region) return e.preventDefault(), copyRegion(), clearRegion();
    if (mod && k === 'v' && state.clip) return e.preventDefault(), (state.tool = 'paste'), redraw();
    if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      if (state.region) return clearRegion();
      if (state.sel) {
        snapshot();
        set(state.sel.x, state.sel.y, '.');
        commit();
        renderChecks();
        return renderInspector();
      }
    }
    if (e.key === 'Escape') {
      state.region = null;
      state.sel = null;
      if (state.tool === 'paste') state.tool = 'select';
      return redraw();
    }
    const b = brushes.find((x) => x[3] === e.key);
    if (b && !mod) (state.brush = b[0]), (state.placeSprite = null), state.tool === 'pick' || state.tool === 'move' ? (state.tool = 'pen') : null, redraw();
  });

  // ---------------------------------------------------------------- kiểm tra
  const status = h('span', { class: 'muted small' });
  const checks = h('div', { class: 'issues' });
  function renderChecks() {
    const list = grid ? checkMap(project, { ...biome, map: { rows: grid.map((r) => r.join('')), props } }) : [];
    checks.replaceChildren(...(list.length ? list.map(([lv, t]) => h('div', { class: `issue ${lv}` }, h('span', {}, lv === 'error' ? '❌' : '⚠'), h('span', { class: 'grow' }, t))) : [h('p', { class: 'ok-line' }, grid ? '✓ Bản đồ hợp lệ: có xuất phát, cổng ra, đường đi và cơ chế đầy đủ.' : '')]));
  }

  // ---------------------------------------------------------------- bảng sửa ô / vùng chọn
  const inspector = h('div', { class: 'map-inspector', id: 'map-inspector' });
  const fillInspector = (...nodes) => inspector.replaceChildren(...nodes.filter(Boolean));
  function renderInspector() {
    if (!grid) return fillInspector();
    const r = state.region;
    if (state.tool === 'select' || state.tool === 'paste' || r) {
      fillInspector(
        h('h3', {}, '⬚ Vùng chọn'),
        r ? h('p', { class: 'small' }, `${r.x2 - r.x1 + 1} × ${r.y2 - r.y1 + 1} ô, từ (${r.x1}, ${r.y1})`) : h('p', { class: 'muted small' }, 'Kéo chuột trên bản đồ để chọn một vùng.'),
        r ? h('div', { class: 'map-actions' },
          h('button', { type: 'button', class: 'btn small', id: 'map-copy', onclick: copyRegion }, '📋 Chép'),
          h('button', { type: 'button', class: 'btn small', onclick: () => (copyRegion(), clearRegion()) }, '✂ Cắt'),
          h('button', { type: 'button', class: 'btn small danger', id: 'map-clear-region', onclick: clearRegion }, '🗑 Xoá'),
          h('button', { type: 'button', class: 'btn small', onclick: flipRegion }, '⇋ Lật ngang'),
          h('button', { type: 'button', class: 'btn small', title: `Tô cả vùng bằng cọ "${nameOf(state.brush)}"`, onclick: fillRegion }, '🪣 Tô bằng cọ'),
        ) : null,
        state.clip ? h('button', { type: 'button', class: `btn small${state.tool === 'paste' ? ' primary' : ''}`, id: 'map-paste', onclick: () => ((state.tool = state.tool === 'paste' ? 'select' : 'paste'), redraw()) }, state.tool === 'paste' ? `Đang dán ${state.clip.w}×${state.clip.h}: bấm vào bản đồ (Esc để thôi)` : `📥 Dán (${state.clip.w}×${state.clip.h})`) : null,
        h('p', { class: 'muted small' }, 'Phím tắt: Ctrl+C chép · Ctrl+X cắt · Ctrl+V dán · Delete xoá · Esc bỏ chọn'),
      );
      return;
    }
    const s = state.sel;
    if (!s) {
      fillInspector(h('h3', {}, '👆 Sửa chi tiết'), h('p', { class: 'muted small' }, 'Dùng công cụ "👆 Chọn & sửa ô" rồi bấm vào một vật / cơ chế trên bản đồ để đổi thông số (kênh công tắc, lời biển báo, loại kẻ địch, hình trang trí...).'));
      return;
    }
    const ch = grid[s.y][s.x];
    const key = propsKey(s.x, s.y);
    const m = mechOf(ch);
    const cur = cellProps({ props }, s.x, s.y, ch);
    const setProp = (k, v) => {
      snapshot();
      props[key] = { ...(props[key] ?? {}), [k]: v };
      if (v === '' || v === null) delete props[key][k];
      commit();
      paintCell(s.x, s.y);
      paintOverlay();
      renderChecks();
    };
    const fields = [];
    for (const [k, label, type, , opt] of m?.props ?? []) {
      let input;
      if (type === 'checkbox') {
        input = h('input', { type: 'checkbox' });
        input.checked = Boolean(cur[k]);
        input.addEventListener('change', () => setProp(k, input.checked));
      } else if (type === 'select') {
        input = h('select', {}, ...Object.entries(opt).map(([v, l]) => h('option', { value: v }, l)));
        input.value = cur[k];
        input.addEventListener('change', () => setProp(k, input.value));
      } else if (type === 'sprite') {
        input = h('select', {}, ...Object.entries(imageOptions(project, '(chưa chọn hình)')).map(([v, l]) => h('option', { value: v }, l)));
        input.value = cur[k] ?? '';
        input.addEventListener('change', () => (setProp(k, input.value), renderInspector()));
      } else if (type === 'text') {
        input = h('textarea', { rows: 3, 'data-prop': k });
        input.value = cur[k] ?? '';
        input.addEventListener('change', () => setProp(k, input.value.slice(0, 300)));
      } else {
        input = h('input', { type: 'number', min: opt?.min, max: opt?.max, step: opt?.step ?? 1, value: cur[k], 'data-prop': k });
        input.addEventListener('change', () => setProp(k, Math.max(opt?.min ?? -Infinity, Math.min(opt?.max ?? Infinity, Number(input.value) || 0))));
      }
      fields.push(type === 'checkbox' ? h('label', { class: 'check small' }, input, label) : field(label, input));
    }
    if (ENEMY_MARKS.includes(ch)) {
      const roles = { e: ['ground', 'heavy'], b: ['heavy'], a: ['ranged'], f: ['flying'] }[ch];
      const pool = Object.entries(project.enemies).filter(([, e]) => ARCHETYPES[e.archetype] && ARCHETYPES[e.archetype].role !== 'boss' && (ARCHETYPES[e.archetype].genre === 'topdown') === td);
      const sel = h('select', { id: 'map-enemy-kind' }, h('option', { value: '' }, 'Ngẫu nhiên theo vùng đất'), ...pool.map(([id, e]) => h('option', { value: id }, `${e.name}${roles.includes(ARCHETYPES[e.archetype].role) ? '' : ' (khác vai trò)'}`)));
      sel.value = props[key]?.kind ?? '';
      sel.addEventListener('change', () => setProp('kind', sel.value || null));
      fields.push(field('Loại kẻ địch ở ô này', sel));
    }
    const preview = ch === 'A' && cur.sprite && assetInfo(project, cur.sprite) ? h('div', { class: 'stage small map-sprite-preview' }, animCanvas(assetInfo(project, cur.sprite), 80)) : null;
    fillInspector(
      h('h3', {}, `Ô (${s.x}, ${s.y})`),
      h('div', { class: 'map-cell-title' }, h('span', { class: 'map-swatch', style: `background:${color[ch] ?? '#120d1b'}` }, m ? '' : ch === '.' ? '' : ch), h('strong', {}, nameOf(ch))),
      m ? h('p', { class: 'muted small' }, m.desc) : TERRAIN.includes(ch) ? h('p', { class: 'muted small' }, 'Ô địa hình - không có thông số. Bấm vào một vật / cơ chế để sửa.') : null,
      preview,
      ...fields,
      ch !== '.' ? h('div', { class: 'map-actions' },
        h('button', { type: 'button', class: 'btn small danger', id: 'map-delete-cell', onclick: () => {
          snapshot();
          set(s.x, s.y, '.');
          commit();
          renderChecks();
          renderInspector();
        } }, '🗑 Xoá ô này'),
        !TERRAIN.includes(ch) ? h('button', { type: 'button', class: 'btn small', title: 'Dùng làm cọ để đặt thêm', onclick: () => ((state.brush = ch), (state.placeSprite = ch === 'A' ? cur.sprite ?? null : null), (state.tool = 'pen'), redraw()) }, '✏ Đặt thêm') : null,
      ) : null,
      m && (CUSTOM_TILES.includes(ch) || CODE_TILES.includes(ch)) ? h('button', { type: 'button', class: 'btn small', 'data-open-code': `tile/${ch}.js`, onclick: () => openCode(`tile/${ch}.js`) },
        CUSTOM_TILES.includes(ch) ? '</> Sửa mã của ô này' : project.code?.files?.[`tile/${ch}.js`] ? '</> Sửa mã cơ chế này' : '</> Viết lại cơ chế này bằng mã') : null,
    );
  }

  // ---------------------------------------------------------------- thao tác bản đồ
  const start = (rows, newProps = {}) => {
    snapshot();
    biome.map = { rows };
    if (Object.keys(newProps).length) biome.map.props = newProps;
    biome.useMap = true;
    state.sel = null;
    state.region = null;
    changed('map');
    redraw();
  };
  const resize = () => {
    const w = Math.max(16, Math.min(240, Number(size.w) || 60));
    const hh = Math.max(10, Math.min(120, Number(size.h) || 30));
    const old = grid ?? [];
    start(Array.from({ length: hh }, (_, y) => Array.from({ length: w }, (_, x) => old[y]?.[x] ?? (y === hh - 1 || x === 0 || x === w - 1 || y === 0 ? '#' : '.')).join('')), props);
  };
  const newBlank = () => (!grid || confirm('Thay bản đồ hiện tại bằng bản đồ trắng? (Hoàn tác được)')) && start(blankMap(G, size.w, size.h));

  // ---------------------------------------------------------------- bảng thuộc tính bên phải: ô đang sửa + vùng đất + tạo tự động + kiểm tra
  const bosses = { '': '(không có trùm)', ...Object.fromEntries(Object.entries(project.enemies).filter(([, e]) => ARCHETYPES[e.archetype]?.role === 'boss').map(([id, e]) => [id, e.name])) };
  const presets = MAP_PRESETS[td ? 'topdown' : 'platformer'];
  const aiInput = h('textarea', { rows: 2, placeholder: td ? 'Ví dụ: hầm ngục có câu đố công tắc, cửa xuống tầng bị khoá, vài vũng dung nham' : 'Ví dụ: leo tháp cao có thang và bục di chuyển, cổng cuối cần chìa khoá', id: 'map-ai-prompt' });
  aiInput.value = state.aiPrompt;
  aiInput.addEventListener('input', () => (state.aiPrompt = aiInput.value));
  slotKeys(aiInput);
  const props$ = h('aside', { class: 'side right map-props' },
    grid ? inspector : null,
    h('h3', {}, 'Vùng đất này'),
    field('Tên vùng', bound(biome, 'name', () => changed('biomes'))),
    td ? null : field('Bộ chủ đề (hình nền, ô đất)', bound(biome, 'theme', () => { if (THEMES[biome.theme]?.sky) biome.sky = THEMES[biome.theme].sky; changed('biomes'); }, { options: Object.fromEntries(Object.entries(THEMES).map(([k, t]) => [k, t.name])) })),
    field('Trùm của vùng', bound(biome, 'boss', () => (changed('biomes'), renderChecks()), { options: bosses, parse: (v) => v || null })),
    field('Độ khó (nhân máu kẻ địch)', bound(biome, 'scale', () => changed('biomes'), { type: 'number', min: 0.5, max: 5, step: 0.05 })),
    h('button', { type: 'button', class: 'btn small', onclick: () => go?.('biomes') }, 'Màu, nhạc, loại kẻ địch → tab Vùng đất'),
    h('h3', {}, 'Tạo bản đồ tự động'),
    h('div', { class: 'map-presets' }, ...presets.map((pr) => h('button', { type: 'button', class: 'recipe mini', 'data-map-preset': pr.id, title: pr.params.mechanics ? 'Có sẵn cơ chế: công tắc, chìa khoá, thang...' : '', onclick: () => {
      if (grid && !confirm(`Thay bản đồ hiện tại bằng kiểu "${pr.name}"? (Hoàn tác được)`)) return;
      const r = proceduralMap(G, pr.params, Boolean(biome.boss));
      start(r.rows, r.props);
    } }, h('span', { class: 'recipe-icon' }, pr.icon), h('strong', {}, pr.name)))),
    h('div', { class: 'studio-ai' },
      h('strong', {}, '🤖 Mô tả bản đồ cho AI'),
      aiInput,
      h('div', { class: 'chips' }, h('span', { class: 'muted small' }, '📝 Mẫu câu:'), ...[td ? 'Hầm ngục [mê cung / nhiều phòng / hang động] có [công tắc, chìa khoá, dung nham, nước...], quái [ít / nhiều], cửa xuống tầng [bị khoá / mở sẵn]' : 'Bản đồ [leo tháp / hang động / đồng bằng] có [thang, bục di chuyển, công tắc, cổng khoá...], quái [ít / nhiều], kết thúc bằng [trùm / cổng khoá]']
        .map((t) => h('button', { type: 'button', class: 'chip tpl', 'data-map-tpl': '1', onclick: () => {
          state.aiPrompt = t;
          redraw();
          selectFirstSlot(document.querySelector('#map-ai-prompt'));
        } }, t.replace(/\[([^\]]*)\]/g, '[…]')))),
      h('div', { class: 'chips' }, ...(td ? ['Hầm cơ quan có công tắc và chìa khoá', 'Hang dung nham nhiều cổng dịch chuyển', 'Mê cung ngập nước'] : ['Tháp cao có thang và gạch vỡ', 'Hồ nước có bục trôi và biển báo', 'Lâu đài cơ quan cổng khoá'])
        .map((ex) => h('button', { type: 'button', class: 'chip', onclick: () => ((state.aiPrompt = ex), redraw()) }, ex))),
      h('button', { type: 'button', class: 'btn primary small', id: 'map-ai-run', disabled: state.aiBusy, onclick: async () => {
        if (!aiReady()) return go?.('ai');
        if (!aiInput.value.trim()) return aiInput.focus();
        if (!slotsOk(aiInput.value)) return;
        state.aiBusy = true;
        state.aiMsg = '';
        redraw();
        try {
          const r = await aiMap(aiInput.value.trim(), project, biome);
          state.aiMsg = `✓ ${r.name}: ${r.notes} - bản đồ đã dựng xong, sửa tiếp thoải mái (thêm, xoá, chọn ô để đổi thông số).`;
          state.aiBusy = false;
          const m = proceduralMap(G, r, Boolean(biome.boss));
          start(m.rows, m.props);
          return;
        } catch (err) {
          state.aiMsg = `✕ ${err.message}`;
        }
        state.aiBusy = false;
        redraw();
      } }, state.aiBusy ? '⏳ AI đang thiết kế…' : '✨ Tạo bản đồ bằng AI'),
      state.aiMsg ? h('small', { class: state.aiMsg.startsWith('✓') ? 'ok-line' : 'warn' }, state.aiMsg) : h('small', { class: 'muted' }, 'AI chọn địa hình, quái, rương và cả cơ chế (công tắc, chìa khoá, nước, thang...) rồi dựng bản đồ để bạn sửa tiếp.'),
    ),
    grid ? h('h3', {}, 'Kiểm tra bản đồ') : null,
    grid ? checks : null,
  );

  // ---------------------------------------------------------------- cột trái: cọ (theo nhóm), công cụ, hình động, kẻ địch
  const brushButton = ([ch, label, c, key]) => {
    const m = MECHANICS[ch];
    const b = h('button', { type: 'button', class: `brush${state.brush === ch && !['pick', 'move', 'select', 'paste'].includes(state.tool) ? ' active' : ''}`, 'data-map-brush': ch, draggable: 'true', title: `${m?.desc ?? label} - bấm để chọn cọ, hoặc kéo thả vào bản đồ`, onclick: () => ((state.brush = ch), (state.placeSprite = null), ['move', 'pick', 'select', 'paste'].includes(state.tool) && (state.tool = 'pen'), redraw()) },
      h('span', { class: 'map-swatch', style: `background:${c ?? '#120d1b'}` }, m ? '' : ch === '.' ? '' : ch), label, key ? h('small', { class: 'muted' }, ` (${key})`) : null);
    b.addEventListener('dragstart', (e) => {
      e.dataTransfer.setData(BRUSH_DND, ch);
      e.dataTransfer.effectAllowed = 'copy';
    });
    return b;
  };
  const spriteItems = [...imageAssets(project).map(([id, a]) => [id, a]), ...LIBRARY.map((e) => [`lib:${e.id}`, { src: e.file, frameW: e.frameW, frameH: e.frameH, frames: e.frames, start: 0, fps: e.fps, name: e.name }])];
  const spriteStrip = h('div', { class: 'map-sprites' }, ...spriteItems.map(([id, a]) => {
    const b = h('button', { type: 'button', class: `pick mini${state.placeSprite === id && state.brush === 'A' ? ' active' : ''}`, draggable: 'true', title: `${a.name} - bấm rồi bấm lên bản đồ để đặt, hoặc kéo thả vào bản đồ`, 'data-map-sprite': id, onclick: () => {
      if (!state.sel || grid?.[state.sel.y]?.[state.sel.x] !== 'A') {
        // cầm hình: bấm lên bản đồ để đặt (như cọ vẽ)
        state.placeSprite = id;
        state.brush = 'A';
        state.tool = 'pen';
        return redraw();
      }
      snapshot();
      props[propsKey(state.sel.x, state.sel.y)] = { ...(props[propsKey(state.sel.x, state.sel.y)] ?? {}), sprite: id };
      commit();
      paintAll();
      renderInspector();
    } }, animCanvas(a, 32));
    b.addEventListener('dragstart', (e) => {
      e.dataTransfer.setData(LIBRARY_DND, id);
      e.dataTransfer.effectAllowed = 'copy';
    });
    return b;
  }));
  const enemyStrip = h('div', { class: 'chips' }, ...Object.entries(project.enemies).filter(([, e]) => (ARCHETYPES[e.archetype]?.genre === 'topdown') === td).map(([id, e]) => {
    const b = h('button', { type: 'button', class: 'chip', draggable: 'true', 'data-map-enemy': id, title: 'Kéo thả vào bản đồ để đặt đúng kẻ địch này' }, `${ARCHETYPES[e.archetype]?.role === 'boss' ? '👑 ' : ''}${e.name}`);
    b.addEventListener('dragstart', (ev) => {
      ev.dataTransfer.setData(ENEMY_DND, id);
      ev.dataTransfer.effectAllowed = 'copy';
    });
    return b;
  }));
  const groupBox = ([title, list], i) => {
    const extra = i === 0 ? h('button', { type: 'button', class: 'btn small', id: 'map-new-code-tile', onclick: () => openCode('tile/new') }, '＋ Tạo ô cơ chế mới bằng mã') : null;
    const d = h('details', { class: 'brush-box', open: state.openGroups[i] ?? (i !== 0 || list.length > 0) }, h('summary', {}, title), h('div', { class: 'brushes' }, ...list.map(brushButton)), list.length || i !== 0 ? null : h('p', { class: 'muted small' }, 'Tự tạo cơ chế mới (băng trơn, bẫy nổ, gió đẩy...) và viết hành vi bằng mã - AI viết giúp.'), extra);
    d.addEventListener('toggle', () => (state.openGroups[i] = d.open));
    return d;
  };

  const stage = h('div', { class: 'map-layers' }, canvas, overlay);
  host.replaceChildren(
    h('aside', { class: 'side map-side' },
      h('h3', {}, 'Công cụ'),
      h('div', { class: 'brushes tools' }, ...TOOLS.map(([id, label]) => h('button', { type: 'button', class: `brush${state.tool === id || (id === 'select' && state.tool === 'paste') ? ' active' : ''}`, 'data-map-tool': id, onclick: () => {
        state.tool = id;
        if (id !== 'select') state.region = null;
        redraw();
      } }, label))),
      h('h3', {}, 'Cọ vẽ'),
      ...groups.map(groupBox),
      h('details', { class: 'brush-box', open: state.openGroups.sprites ?? false, ontoggle: (e) => (state.openGroups.sprites = e.target.open) }, h('summary', {}, '✨ Hình động - kéo vào bản đồ'), h('p', { class: 'muted small' }, 'Người dân, cây cối, quái... đặt làm trang trí. Hình bạn tự vẽ ở Xưởng nhân vật cũng có ở đây.'), spriteStrip),
      h('details', { class: 'brush-box', open: state.openGroups.enemies ?? false, ontoggle: (e) => (state.openGroups.enemies = e.target.open) }, h('summary', {}, '👹 Kẻ địch của game - kéo vào'), enemyStrip),
      h('p', { class: 'muted small' }, 'Chuột trái: vẽ · Chuột phải: xoá · Kéo cọ / hình / kẻ địch thả vào bản đồ · Ctrl+Z: hoàn tác'),
    ),
    h('section', { class: 'room-main map-main' },
      h('div', { class: 'toolbar' },
        mapNavigator(project, { biome: state.biome, stage: selection.stage }, (it) => {
          setMapBiome(it.biome);
          setSelection('stage', it.stage);
          redraw();
        }),
        grid ? field('Dùng bản đồ vẽ tay khi chơi vùng này', bound(biome, 'useMap', () => (changed('map'), redraw()), { type: 'checkbox' })) : null,
        h('span', { class: 'spacer' }),
        h('button', { type: 'button', class: 'btn small', id: 'map-blank', title: 'Bản đồ trắng để tự vẽ từ đầu', onclick: newBlank }, '▭ Bản đồ trắng'),
        h('button', { type: 'button', class: 'btn small', id: 'map-undo', disabled: !state.undo.length, onclick: () => restore(state.undo, state.redo) }, '↶ Hoàn tác'),
        h('button', { type: 'button', class: 'btn small', disabled: !state.redo.length, onclick: () => restore(state.redo, state.undo) }, '↷ Làm lại'),
        grid ? h('button', { type: 'button', class: `btn small${state.startHere ? ' on' : ''}`, id: 'map-start-here', title: 'Bật: bấm "👆 Chọn & sửa ô" vào một ô rồi chơi thử / xem song song - nhân vật xuất hiện ngay ô đó (thử nhanh đoạn đang vẽ, không phải đi lại từ đầu)', onclick: () => { state.startHere = !state.startHere; setSelection('mapStart', state.startHere && state.sel ? `${state.biome}:${state.sel.x},${state.sel.y}` : null); redraw(); } }, state.startHere ? '📍 Thử từ ô đang chọn: BẬT' : '📍 Thử từ ô đang chọn') : null,
        grid ? h('button', { type: 'button', class: 'btn primary small', id: 'map-play', onclick: () => onPlay?.(state.biome) }, '▶ Chơi thử bản đồ') : null,
      ),
      grid ? h('div', { class: 'toolbar small' },
        h('label', { class: 'inline' }, 'Rộng', (() => { const i = h('input', { type: 'number', min: 16, max: 240, value: size.w, class: 'num' }); i.addEventListener('change', () => (size.w = Number(i.value))); return i; })()),
        h('label', { class: 'inline' }, 'Cao', (() => { const i = h('input', { type: 'number', min: 10, max: 120, value: size.h, class: 'num' }); i.addEventListener('change', () => (size.h = Number(i.value))); return i; })()),
        h('button', { type: 'button', class: 'btn small', onclick: resize }, '⤢ Đổi cỡ'),
        h('label', { class: 'inline' }, 'Phóng to', (() => { const sel = h('select', {}, ...Object.entries(ZOOMS).map(([v, l]) => h('option', { value: v }, l))); sel.value = state.zoom; sel.addEventListener('change', () => ((state.zoom = Number(sel.value)), paintAll())); return sel; })()),
        h('button', { type: 'button', class: 'btn small', onclick: () => confirm('Thay bản đồ hiện tại bằng một bản đồ ngẫu nhiên? (Hoàn tác được)') && start(randomMap(project, state.biome)) }, '🎲 Ngẫu nhiên để sửa'),
        status,
      ) : null,
      grid ? h('div', { class: 'map-stage' }, stage) : h('section', { class: 'card map-empty' },
        h('h3', {}, `Vùng "${biome.name}" đang dùng bản đồ ${td ? 'tạo tự động' : 'ghép ngẫu nhiên từ các phòng'}`),
        h('p', {}, 'Vẽ cả bản đồ để tự quyết định toàn bộ màn chơi: địa hình, cơ chế (công tắc, cổng khoá, dịch chuyển, thang, nước...), kẻ địch, rương, trùm, cổng ra. Bắt đầu từ:'),
        h('div', { class: 'map-starts' },
          h('button', { type: 'button', class: 'map-start', id: 'map-new-blank', onclick: () => start(blankMap(G, size.w, size.h)) }, h('span', {}, '▭'), h('strong', {}, 'Bản đồ trắng'), h('small', {}, 'Tự vẽ và tự đặt cơ chế từ đầu')),
          h('button', { type: 'button', class: 'map-start', id: 'map-new-random', onclick: () => start(randomMap(project, state.biome)) }, h('span', {}, '🎲'), h('strong', {}, 'Bản đồ ngẫu nhiên'), h('small', {}, 'Lấy bản đồ game đang tạo để sửa tiếp')),
          h('button', { type: 'button', class: 'map-start', onclick: () => document.querySelector('#map-ai-prompt')?.focus() }, h('span', {}, '🤖'), h('strong', {}, 'Nhờ AI dựng'), h('small', {}, 'Mô tả ở cột phải, AI dựng rồi bạn sửa')),
        ),
      ),
    ),
    props$,
  );
  if (grid) {
    paintAll();
    renderChecks();
    renderInspector();
  }
}
