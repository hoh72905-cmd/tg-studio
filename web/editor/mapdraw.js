// "🗺 Vẽ cả bản đồ": vẽ tự do toàn bộ màn chơi của một vùng đất (thay cho bản đồ ghép / tạo tự động).
// Dữ liệu: biome.map = { rows: [chuỗi ký tự] }, biome.useMap = true. Ký hiệu giống phòng chơi.
import { ARCHETYPES } from '../runtime/defaults.js';
import { generateLevel } from '../runtime/levelgen.js';
import { setProject } from '../runtime/project.js';
import { generateDungeon } from '../runtime/dungeon.js';
import { THEMES } from '../runtime/themes.js';
import { aiReady } from './ai.js';
import { aiMap } from './ai-gen.js';
import { MAP_PRESETS, proceduralMap } from './mapgen.js';
import { bound, field, h, row } from './ui.js';

const BRUSHES = {
  platformer: [
    ['#', 'Tường / đất', '#6b5a8e', '1'], ['.', 'Trống (tẩy)', null, '2'], ['=', 'Bục gỗ (nhảy xuyên)', '#c98a4b', '3'], ['^', 'Gai dưới đất', '#ff5a5a', '4'], ['v', 'Gai trên trần', '#ff5a5a', '5'],
    ['P', 'Điểm xuất phát', '#7dff9a'], ['D', 'Cổng ra', '#ffd166'], ['B', 'Trùm', '#ff3d6a'], ['e', 'Kẻ địch mặt đất', '#ff9a5a'], ['b', 'Kẻ địch nặng', '#d9773b'], ['a', 'Kẻ địch bắn xa', '#e2a3ff'], ['f', 'Kẻ địch bay', '#7ae0ff'],
    ['c', 'Rương', '#f2c14e'], ['W', 'Bệ vũ khí', '#9ad0ff'], ['k', 'Thùng gỗ', '#a0703c'], ['o', 'Xu', '#ffe066'], ['S', 'Đền lửa', '#7ae0ff'],
  ],
  topdown: [
    ['#', 'Tường', '#4a3f63', '1'], ['.', 'Sàn (tẩy)', null, '2'],
    ['P', 'Điểm xuất phát', '#7dff9a'], ['D', 'Cửa xuống tầng', '#ffd166'], ['B', 'Trùm', '#ff3d6a'], ['e', 'Quái đuổi theo', '#ff9a5a'], ['b', 'Quái to khoẻ', '#d9773b'], ['a', 'Quái bắn phép', '#e2a3ff'],
    ['c', 'Rương', '#f2c14e'], ['W', 'Bệ vũ khí', '#9ad0ff'], ['k', 'Thùng gỗ', '#a0703c'], ['o', 'Xu', '#ffe066'],
  ],
};
const TOOLS = [['pen', '✏ Bút'], ['move', '✋ Di chuyển vật thể (kéo thả)'], ['line', '╱ Đường thẳng'], ['rect', '▭ Tô hình chữ nhật'], ['fill', '🪣 Đổ đầy']];
const TERRAIN = '#.=^v';
const BRUSH_DND = 'text/x-tg-brush';
const ZOOMS = { 8: 'Nhỏ', 12: 'Vừa', 16: 'To', 22: 'Rất to' };
const state = { biome: 0, brush: '#', tool: 'pen', zoom: 12, undo: [], redo: [], aiPrompt: '', aiBusy: false, aiMsg: '' };

/** Bản đồ trống: khung tường, sàn ở dưới (màn hình ngang) hoặc phòng kín (nhìn từ trên). */
function blankMap(genre, w, hh) {
  return Array.from({ length: hh }, (_, y) => Array.from({ length: w }, (_, x) => {
    if (x === 0 || y === 0 || x === w - 1 || y === hh - 1) return '#';
    if (genre === 'platformer' && y >= hh - 2) return '#';
    if (x === 3 && y === (genre === 'platformer' ? hh - 3 : 3)) return 'P';
    if (x === w - 4 && y === (genre === 'platformer' ? hh - 3 : hh - 4)) return 'D';
    return '.';
  }).join(''));
}

/** Bản đồ ngẫu nhiên (dùng bộ tạo màn của game) để người dùng sửa tiếp. */
function randomMap(project, index) {
  const p = structuredClone(project);
  p.biomes[index].useMap = false;
  setProject(p);
  const seed = Math.floor(Math.random() * 1e9);
  if (project.genre === 'topdown') {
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

/** Kiểm tra bản đồ: điểm xuất phát, cổng, trùm, đường đi (tìm đường qua ô không phải tường). */
export function checkMap(project, biome) {
  const rows = biome.map?.rows ?? [];
  const out = [];
  const all = rows.join('');
  const count = (ch) => [...all].filter((c) => c === ch).length;
  const td = project.genre === 'topdown';
  if (count('P') !== 1) out.push(['error', count('P') ? `Có ${count('P')} điểm xuất phát (P) - chỉ cần 1.` : 'Chưa có điểm xuất phát (P) - game sẽ tự đặt ở bên trái.']);
  if (!count('D')) out.push(['error', 'Chưa có cổng ra (D) - game sẽ tự đặt ở chỗ xa nhất.']);
  if (biome.boss && !count('B')) out.push(['warn', 'Vùng có trùm nhưng chưa vẽ ô trùm (B) - trùm sẽ đứng cạnh cổng.']);
  if (count('B') && !biome.boss) out.push(['warn', 'Có ô trùm (B) nhưng vùng chưa chọn trùm (tab 🌋 Vùng đất) - ô này bỏ trống.']);
  if (!/[ebaf]/.test(all)) out.push(['warn', 'Chưa có chỗ đặt kẻ địch (e / b / a' + (td ? '' : ' / f') + ').']);
  const p = rows.findIndex((r) => r.includes('P'));
  const d = rows.findIndex((r) => r.includes('D'));
  if (p >= 0 && d >= 0) {
    // tìm đường qua ô không phải tường (màn hình ngang: ước lượng, chưa tính độ cao nhảy)
    const start = [rows[p].indexOf('P'), p];
    const goal = `${rows[d].indexOf('D')},${d}`;
    const seen = new Set([start.join()]);
    const q = [start];
    while (q.length) {
      const [x, y] = q.shift();
      if (`${x},${y}` === goal) break;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx;
        const ny = y + dy;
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

export function mapPanel(host, project, changed, { onPlay, go } = {}) {
  const redraw = () => mapPanel(host, project, changed, { onPlay, go });
  const td = project.genre === 'topdown';
  const brushes = BRUSHES[td ? 'topdown' : 'platformer'];
  state.biome = Math.min(state.biome, project.biomes.length - 1);
  const biome = project.biomes[state.biome];
  const color = Object.fromEntries(brushes.map(([ch, , c]) => [ch, c]));
  let grid = biome.map?.rows.map((r) => [...r]) ?? null;
  const size = { w: grid?.[0].length ?? (td ? 60 : 96), h: grid?.length ?? (td ? 40 : 28) };

  const commit = () => {
    biome.map = { rows: grid.map((r) => r.join('')) };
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

  // ---------------------------------------------------------------- khung vẽ
  const canvas = h('canvas', { class: 'map-canvas', tabindex: 0 });
  const ctx = canvas.getContext('2d');
  const Z = () => state.zoom;
  function paintCell(x, y) {
    const z = Z();
    const ch = grid[y][x];
    ctx.fillStyle = (x + y) % 2 ? '#15101f' : '#120d1b';
    ctx.fillRect(x * z, y * z, z, z);
    if (ch === '#') {
      ctx.fillStyle = color['#'];
      ctx.fillRect(x * z, y * z, z, z);
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(x * z, y * z, z, Math.max(1, z / 6));
    } else if (ch === '=') {
      ctx.fillStyle = color['='];
      ctx.fillRect(x * z, y * z, z, Math.max(2, z / 3));
    } else if (ch === '^' || ch === 'v') {
      ctx.fillStyle = color['^'];
      ctx.beginPath();
      if (ch === '^') ctx.moveTo(x * z, (y + 1) * z), ctx.lineTo((x + 0.5) * z, (y + 0.3) * z), ctx.lineTo((x + 1) * z, (y + 1) * z);
      else ctx.moveTo(x * z, y * z), ctx.lineTo((x + 0.5) * z, (y + 0.7) * z), ctx.lineTo((x + 1) * z, y * z);
      ctx.fill();
    } else if (ch !== '.' && color[ch]) {
      ctx.fillStyle = color[ch];
      ctx.beginPath();
      ctx.arc((x + 0.5) * z, (y + 0.5) * z, z * 0.42, 0, Math.PI * 2);
      ctx.fill();
      if (z >= 12) {
        ctx.fillStyle = '#120d1b';
        ctx.font = `bold ${Math.round(z * 0.62)}px system-ui`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(ch, (x + 0.5) * z, (y + 0.55) * z);
      }
    }
  }
  function paintAll() {
    const z = Z();
    canvas.width = size.w * z;
    canvas.height = size.h * z;
    for (let y = 0; y < size.h; y++) for (let x = 0; x < size.w; x++) paintCell(x, y);
    // lưới phòng 24×14 (màn hình ngang): bản đồ nhỏ và vùng trùm theo ô này
    if (!td) {
      ctx.strokeStyle = 'rgba(255,209,102,0.18)';
      ctx.setLineDash([4, 4]);
      for (let x = 24; x < size.w; x += 24) ctx.strokeRect(x * z + 0.5, 0, 0, size.h * z);
      for (let y = 14; y < size.h; y += 14) ctx.strokeRect(0, y * z + 0.5, size.w * z, 0);
      ctx.setLineDash([]);
    }
  }
  const cellAt = (e) => {
    const r = canvas.getBoundingClientRect();
    return [Math.floor(((e.clientX - r.left) / r.width) * size.w), Math.floor(((e.clientY - r.top) / r.height) * size.h)];
  };
  const set = (x, y, ch) => {
    if (x < 0 || y < 0 || x >= size.w || y >= size.h || grid[y][x] === ch) return;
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
      q.push([cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]);
    }
    paintAll();
  };
  let drag = null;
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('pointerdown', (e) => {
    if (!grid) return;
    canvas.setPointerCapture(e.pointerId);
    const [x, y] = cellAt(e);
    const ch = e.button === 2 ? '.' : state.brush;
    if (state.tool === 'move' && e.button !== 2) {
      if (TERRAIN.includes(grid[y]?.[x] ?? '#')) return; // chỉ nắm được vật thể (P, D, quái, rương...)
      snapshot();
      drag = { move: grid[y][x], x, y };
      canvas.classList.add('grabbing');
      return;
    }
    snapshot();
    if (state.tool === 'fill') {
      flood(x, y, ch);
      return commit();
    }
    drag = { x, y, lx: x, ly: y, ch, base: grid.map((r) => [...r]) };
    if (state.tool === 'pen') set(x, y, ch);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!grid) return;
    const [x, y] = cellAt(e);
    status.textContent = x >= 0 && y >= 0 && x < size.w && y < size.h ? `Ô (${x}, ${y}) · ${brushes.find((b) => b[0] === grid[y][x])?.[1] ?? grid[y][x]}` : '';
    if (!drag) return;
    if (drag.move) {
      if ((x !== drag.x || y !== drag.y) && grid[y]?.[x] === '.') {
        grid[drag.y][drag.x] = '.';
        paintCell(drag.x, drag.y);
        grid[y][x] = drag.move;
        paintCell(x, y);
        drag.x = x;
        drag.y = y;
      }
      return;
    }
    if (state.tool === 'pen') {
      line(drag.lx, drag.ly, x, y, drag.ch);
      drag.lx = x;
      drag.ly = y;
    } else if (state.tool === 'line' || state.tool === 'rect') {
      grid = drag.base.map((r) => [...r]);
      if (state.tool === 'line') line(drag.x, drag.y, x, y, drag.ch);
      else for (let yy = Math.min(drag.y, y); yy <= Math.max(drag.y, y); yy++) for (let xx = Math.min(drag.x, x); xx <= Math.max(drag.x, x); xx++) if (grid[yy]?.[xx] !== undefined) grid[yy][xx] = drag.ch;
      paintAll();
    }
  });
  const end = () => {
    if (!drag) return;
    drag = null;
    canvas.classList.remove('grabbing');
    commit();
    renderChecks();
  };
  canvas.addEventListener('dragover', (e) => {
    if (!grid || !e.dataTransfer.types.includes(BRUSH_DND)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  });
  canvas.addEventListener('drop', (e) => {
    const ch = e.dataTransfer.getData(BRUSH_DND);
    if (!grid || !ch) return;
    e.preventDefault();
    const [x, y] = cellAt(e);
    snapshot();
    set(x, y, ch);
    commit();
    renderChecks();
  });
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') return e.preventDefault(), e.shiftKey ? restore(state.redo, state.undo) : restore(state.undo, state.redo);
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') return e.preventDefault(), restore(state.redo, state.undo);
    const b = brushes.find((x) => x[3] === e.key || x[0] === e.key);
    if (b && !e.ctrlKey) (state.brush = b[0]), redraw();
  });

  // ---------------------------------------------------------------- kiểm tra
  const status = h('span', { class: 'muted small' });
  const checks = h('div', { class: 'issues' });
  function renderChecks() {
    const list = grid ? checkMap(project, biome) : [];
    checks.replaceChildren(...(list.length ? list.map(([lv, t]) => h('div', { class: `issue ${lv}` }, h('span', {}, lv === 'error' ? '❌' : '⚠'), h('span', { class: 'grow' }, t))) : [h('p', { class: 'ok-line' }, grid ? '✓ Bản đồ hợp lệ: có xuất phát, cổng ra và đường đi.' : '')]));
  }

  // ---------------------------------------------------------------- thao tác bản đồ
  const start = (rows) => {
    snapshot();
    biome.map = { rows };
    biome.useMap = true;
    changed('map');
    redraw();
  };
  const resize = () => {
    const w = Math.max(16, Math.min(240, Number(size.w) || 60));
    const hh = Math.max(10, Math.min(120, Number(size.h) || 30));
    const old = grid ?? [];
    start(Array.from({ length: hh }, (_, y) => Array.from({ length: w }, (_, x) => old[y]?.[x] ?? (y === hh - 1 || x === 0 || x === w - 1 || y === 0 ? '#' : '.')).join('')));
  };

  // ---------------------------------------------------------------- bảng thuộc tính bên phải: vùng đất + tạo tự động + kiểm tra
  const bosses = { '': '(không có trùm)', ...Object.fromEntries(Object.entries(project.enemies).filter(([, e]) => ARCHETYPES[e.archetype]?.role === 'boss').map(([id, e]) => [id, e.name])) };
  const presets = MAP_PRESETS[td ? 'topdown' : 'platformer'];
  const aiInput = h('textarea', { rows: 2, placeholder: td ? 'Ví dụ: mê cung tối nhiều ngã rẽ, kho báu giấu ở góc' : 'Ví dụ: leo tháp cao nhiều tầng bục, ít gai, nhiều xu', id: 'map-ai-prompt' });
  aiInput.value = state.aiPrompt;
  aiInput.addEventListener('input', () => (state.aiPrompt = aiInput.value));
  const props = h('aside', { class: 'side right map-props' },
    h('h3', {}, 'Vùng đất này'),
    field('Tên vùng', bound(biome, 'name', () => changed('biomes'))),
    td ? null : field('Bộ chủ đề (hình nền, ô đất)', bound(biome, 'theme', () => { if (THEMES[biome.theme]?.sky) biome.sky = THEMES[biome.theme].sky; changed('biomes'); }, { options: Object.fromEntries(Object.entries(THEMES).map(([k, t]) => [k, t.name])) })),
    field('Trùm của vùng', bound(biome, 'boss', () => (changed('biomes'), renderChecks()), { options: bosses, parse: (v) => v || null })),
    field('Độ khó (nhân máu kẻ địch)', bound(biome, 'scale', () => changed('biomes'), { type: 'number', min: 0.5, max: 5, step: 0.05 })),
    h('button', { type: 'button', class: 'btn small', onclick: () => go?.('biomes') }, 'Màu, nhạc, loại kẻ địch → tab Vùng đất'),
    h('h3', {}, 'Tạo bản đồ tự động'),
    h('div', { class: 'map-presets' }, ...presets.map((pr) => h('button', { type: 'button', class: 'recipe mini', 'data-map-preset': pr.id, onclick: () => (!grid || confirm(`Thay bản đồ hiện tại bằng kiểu "${pr.name}"?`)) && start(proceduralMap(project.genre, pr.params, Boolean(biome.boss))) }, h('span', { class: 'recipe-icon' }, pr.icon), h('strong', {}, pr.name)))),
    h('div', { class: 'studio-ai' },
      h('strong', {}, '🤖 Mô tả bản đồ cho AI'),
      aiInput,
      h('button', { type: 'button', class: 'btn primary small', id: 'map-ai-run', disabled: state.aiBusy, onclick: async () => {
        if (!aiReady()) return go?.('ai');
        if (!aiInput.value.trim()) return aiInput.focus();
        state.aiBusy = true;
        state.aiMsg = '';
        redraw();
        try {
          const r = await aiMap(aiInput.value.trim(), project, biome);
          state.aiMsg = `✓ ${r.name}: ${r.notes}`;
          state.aiBusy = false;
          start(proceduralMap(project.genre, r, Boolean(biome.boss)));
          return;
        } catch (err) {
          state.aiMsg = `✕ ${err.message}`;
        }
        state.aiBusy = false;
        redraw();
      } }, state.aiBusy ? '⏳ AI đang thiết kế…' : '✨ Tạo bản đồ bằng AI'),
      state.aiMsg ? h('small', { class: state.aiMsg.startsWith('✓') ? 'ok-line' : 'warn' }, state.aiMsg) : h('small', { class: 'muted' }, 'AI chọn kích thước, địa hình, số quái, rương… rồi dựng bản đồ để bạn vẽ sửa tiếp.'),
    ),
    grid ? h('h3', {}, 'Kiểm tra bản đồ') : null,
    grid ? checks : null,
  );

  host.replaceChildren(
    h('aside', { class: 'side' },
      h('h3', {}, 'Cọ vẽ'),
      h('div', { class: 'brushes' }, ...brushes.map(([ch, label, c, key]) => {
        const b = h('button', { type: 'button', class: `brush${state.brush === ch ? ' active' : ''}`, 'data-map-brush': ch, draggable: 'true', title: 'Bấm để chọn cọ, hoặc kéo thả vào bản đồ', onclick: () => ((state.brush = ch), state.tool === 'move' && (state.tool = 'pen'), redraw()) },
          h('span', { class: 'map-swatch', style: `background:${c ?? '#120d1b'}` }, ch === '.' ? '' : ch), label, key ? h('small', { class: 'muted' }, ` (${key})`) : null);
        b.addEventListener('dragstart', (e) => {
          e.dataTransfer.setData(BRUSH_DND, ch);
          e.dataTransfer.effectAllowed = 'copy';
        });
        return b;
      })),
      h('h3', {}, 'Công cụ'),
      h('div', { class: 'brushes' }, ...TOOLS.map(([id, label]) => h('button', { type: 'button', class: `brush${state.tool === id ? ' active' : ''}`, onclick: () => ((state.tool = id), redraw()) }, label))),
      h('p', { class: 'muted small' }, 'Chuột trái: vẽ · Chuột phải: xoá · Kéo cọ thả vào bản đồ · ✋ Di chuyển: nắm vật thể kéo sang chỗ khác · Ctrl+Z: hoàn tác'),
    ),
    h('section', { class: 'room-main map-main' },
      h('div', { class: 'toolbar' },
        field('Vùng đất', bound(state, 'biome', () => ((state.undo = []), (state.redo = []), redraw()), { options: Object.fromEntries(project.biomes.map((b, i) => [i, `${i + 1}. ${b.name}${b.useMap ? ' · 🗺' : ''}`])), parse: Number })),
        grid ? field('Dùng bản đồ vẽ tay khi chơi vùng này', bound(biome, 'useMap', () => (changed('map'), redraw()), { type: 'checkbox' })) : null,
        h('span', { class: 'spacer' }),
        h('button', { type: 'button', class: 'btn small', id: 'map-undo', disabled: !state.undo.length, onclick: () => restore(state.undo, state.redo) }, '↶ Hoàn tác'),
        h('button', { type: 'button', class: 'btn small', disabled: !state.redo.length, onclick: () => restore(state.redo, state.undo) }, '↷ Làm lại'),
        grid ? h('button', { type: 'button', class: 'btn primary small', id: 'map-play', onclick: () => onPlay?.(state.biome) }, '▶ Chơi thử bản đồ') : null,
      ),
      grid ? h('div', { class: 'toolbar small' },
        h('label', { class: 'inline' }, 'Rộng', (() => { const i = h('input', { type: 'number', min: 16, max: 240, value: size.w, class: 'num' }); i.addEventListener('change', () => (size.w = Number(i.value))); return i; })()),
        h('label', { class: 'inline' }, 'Cao', (() => { const i = h('input', { type: 'number', min: 10, max: 120, value: size.h, class: 'num' }); i.addEventListener('change', () => (size.h = Number(i.value))); return i; })()),
        h('button', { type: 'button', class: 'btn small', onclick: resize }, '⤢ Đổi cỡ'),
        h('label', { class: 'inline' }, 'Phóng to', (() => { const sel = h('select', {}, ...Object.entries(ZOOMS).map(([v, l]) => h('option', { value: v }, l))); sel.value = state.zoom; sel.addEventListener('change', () => ((state.zoom = Number(sel.value)), paintAll())); return sel; })()),
        h('button', { type: 'button', class: 'btn small', onclick: () => confirm('Thay bản đồ hiện tại bằng một bản đồ ngẫu nhiên?') && start(randomMap(project, state.biome)) }, '🎲 Tạo ngẫu nhiên để sửa'),
        h('button', { type: 'button', class: 'btn small danger', onclick: () => confirm('Xoá hết, về khung trống?') && start(blankMap(project.genre, size.w, size.h)) }, 'Xoá hết'),
        status,
      ) : null,
      grid ? h('div', { class: 'map-stage' }, canvas) : h('section', { class: 'card map-empty' },
        h('h3', {}, `Vùng "${biome.name}" đang dùng bản đồ ${td ? 'tạo tự động' : 'ghép ngẫu nhiên từ các phòng'}`),
        h('p', {}, 'Vẽ cả bản đồ để tự quyết định toàn bộ màn chơi: địa hình, chỗ đặt kẻ địch, rương, trùm, cổng ra. Bắt đầu từ:'),
        row(
          h('button', { type: 'button', class: 'btn primary', id: 'map-new-random', onclick: () => start(randomMap(project, state.biome)) }, '🎲 Bản đồ ngẫu nhiên để sửa tiếp'),
          h('button', { type: 'button', class: 'btn', id: 'map-new-blank', onclick: () => start(blankMap(project.genre, size.w, size.h)) }, '▭ Khung trống'),
        ),
      ),
    ),
    props,
  );
  if (grid) {
    paintAll();
    renderChecks();
  }
}
