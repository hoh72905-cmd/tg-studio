// Trình vẽ phòng: lưới 24×14 ô, vẽ bằng cọ (tường, bục, gai, kẻ địch, rương, cổng...), xem bằng bộ ô nền thật.
import { setSelection } from './selection.js';
import { enemyPreview, makeStrip, ICONS } from '../runtime/art.js';
import { h } from './ui.js';

const CW = 24;
const CH = 14;
const CELL = 26;

export const KINDS = {
  combat: 'Phòng chiến đấu',
  start: 'Phòng xuất phát',
  exit: 'Phòng cổng ra',
  treasure: 'Phòng kho báu',
  boss: 'Phòng trùm',
};

export const BRUSHES = [
  { ch: '#', label: 'Tường', group: 'Địa hình', key: '1' },
  { ch: '.', label: 'Trống (tẩy)', group: 'Địa hình', key: '2' },
  { ch: '=', label: 'Bục gỗ - nhảy xuyên từ dưới', group: 'Địa hình', key: '3' },
  { ch: '^', label: 'Gai dưới đất', group: 'Địa hình', key: '4' },
  { ch: 'v', label: 'Gai trên trần', group: 'Địa hình', key: '5' },
  { ch: 'e', label: 'Kẻ địch mặt đất', group: 'Kẻ địch' },
  { ch: 'b', label: 'Kẻ địch nặng (khiên)', group: 'Kẻ địch' },
  { ch: 'a', label: 'Kẻ địch bắn xa', group: 'Kẻ địch' },
  { ch: 'f', label: 'Kẻ địch bay', group: 'Kẻ địch' },
  { ch: 'B', label: 'Trùm', group: 'Kẻ địch' },
  { ch: 'c', label: 'Rương', group: 'Vật phẩm' },
  { ch: 'W', label: 'Bệ vũ khí ngẫu nhiên', group: 'Vật phẩm' },
  { ch: 'k', label: 'Thùng gỗ (đập vỡ)', group: 'Vật phẩm' },
  { ch: 'o', label: 'Xu', group: 'Vật phẩm' },
  { ch: 'P', label: 'Điểm xuất phát', group: 'Đặc biệt' },
  { ch: 'D', label: 'Cổng ra', group: 'Đặc biệt' },
  { ch: 'S', label: 'Đền lửa (trang trí)', group: 'Đặc biệt' },
];

// ---------------------------------------------------------------- hình xem trước
const images = {};
function loadImage(key, src) {
  if (images[key]) return images[key];
  const img = new Image();
  img.src = src;
  images[key] = img;
  return img;
}
const tintCache = new Map();
function tintedTiles(biome) {
  const src = loadImage('tiles', 'assets/tiles/dungeon.png');
  if (!src.complete || !src.naturalWidth) return null;
  const t = biome?.tint ?? { hue: 0, sat: 1, bright: 1 };
  const key = `${t.hue}|${t.sat}|${t.bright}`;
  if (!tintCache.has(key)) {
    const c = document.createElement('canvas');
    c.width = src.naturalWidth;
    c.height = src.naturalHeight;
    const ctx = c.getContext('2d');
    ctx.filter = `hue-rotate(${t.hue}deg) saturate(${t.sat}) brightness(${t.bright})`;
    ctx.drawImage(src, 0, 0);
    tintCache.set(key, c);
  }
  return tintCache.get(key);
}
let markerArt = null;
function markers() {
  if (markerArt) return markerArt;
  const strip = (fw, fh, draw) => makeStrip(fw, fh, [draw]);
  markerArt = {
    e: enemyPreview('shambler'),
    b: enemyPreview('brute'),
    a: enemyPreview('archer'),
    f: enemyPreview('bat'),
    B: enemyPreview('warden'),
    c: strip(20, 17, (p) => {
      p.rect(2, 7, 16, 9, '#8a5a32');
      p.rect(2, 3, 16, 4, '#9c6a3a');
      p.rect(2, 3, 16, 1, '#c9a14a');
      p.rect(9, 9, 2, 3, '#ffd166');
    }),
    W: strip(24, 24, (p) => {
      p.rect(1, 18, 22, 6, '#6a5f78');
      p.rect(0, 16, 24, 3, '#8b80a0');
      ICONS.sword({ px: (x, y, c) => p.px(x + 4, y, c), rect: p.rect.bind(p), line: (a, b, c, d, col) => p.line(a + 4, b, c + 4, d, col), disc: p.disc.bind(p) });
    }),
    D: strip(24, 41, (p) => {
      p.rect(1, 2, 22, 38, '#4a3a5c');
      p.rect(3, 4, 18, 36, '#ffbf5a');
      p.rect(6, 7, 12, 33, '#ffe1a0');
      p.rect(0, 0, 24, 3, '#6a5a80');
    }),
    S: strip(20, 25, (p) => {
      p.rect(6, 10, 8, 14, '#5a4d6a');
      p.rect(5, 8, 10, 3, '#7a6c90');
      p.disc(10, 5, 3, '#7ae0ff');
    }),
  };
  return markerArt;
}

// ---------------------------------------------------------------- trình vẽ
export function createRoomEditor(host, { getProject, onChange, onPlayRoom }) {
  let roomIndex = 0;
  let brush = '#';
  let painting = null;
  let hover = null;
  let previewBiome = 0;
  const undo = [];

  const canvas = h('canvas', { width: CW * CELL, height: CH * CELL, class: 'room-canvas' });
  const listEl = h('div', { class: 'room-list' });
  const propsEl = h('div', { class: 'room-props' });
  const brushEl = h('div', { class: 'brushes' });
  const warnEl = h('div', { class: 'room-warn' });
  const hoverEl = h('span', { class: 'muted' });
  const biomeSelect = h('select', { title: 'Xem bằng màu của vùng đất' });
  biomeSelect.addEventListener('change', () => {
    previewBiome = Number(biomeSelect.value);
    draw();
  });

  host.replaceChildren(
    h('aside', { class: 'side' }, h('h3', {}, 'Các phòng'), listEl),
    h('section', { class: 'room-main' },
      h('div', { class: 'toolbar' },
        h('strong', { class: 'room-title' }),
        h('span', { class: 'spacer' }),
        h('label', { class: 'inline' }, 'Xem màu vùng ', biomeSelect),
        h('button', { class: 'btn', type: 'button', onclick: () => doUndo(), title: 'Hoàn tác (Ctrl+Z)' }, '↶ Hoàn tác'),
        h('button', { class: 'btn primary', type: 'button', onclick: () => onPlayRoom(room()) }, '▶ Chơi thử phòng này'),
      ),
      h('div', { class: 'canvas-wrap' }, canvas),
      h('div', { class: 'toolbar small' }, hoverEl, h('span', { class: 'spacer' }), h('span', { class: 'muted' }, 'Chuột trái: vẽ · Chuột phải: xoá · Phím 1-5: đổi cọ địa hình')),
      warnEl,
    ),
    h('aside', { class: 'side right' }, h('h3', {}, 'Cọ vẽ'), brushEl, h('h3', {}, 'Thuộc tính phòng'), propsEl),
  );

  const room = () => getProject().rooms[roomIndex];
  const imgs = () => ({ tiles: tintedTiles(getProject().biomes[previewBiome]), knight: loadImage('knight', 'assets/knight/combat-ready-idle.png') });
  loadImage('tiles', 'assets/tiles/dungeon.png').addEventListener?.('load', () => draw());
  images.tiles.onload = () => draw();
  loadImage('knight', 'assets/knight/combat-ready-idle.png').onload = () => draw();

  function setCell(x, y, ch) {
    const r = room();
    const row = r.grid[y];
    if (row[x] === ch) return false;
    r.grid[y] = row.slice(0, x) + ch + row.slice(x + 1);
    return true;
  }

  function draw() {
    const r = room();
    if (!r) return;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    const { tiles, knight } = imgs();
    const tile = (index, x, y) => {
      if (!tiles) return false;
      ctx.drawImage(tiles, (index % 6) * 16, Math.floor(index / 6) * 16, 16, 16, x * CELL, y * CELL, CELL, CELL);
      return true;
    };
    ctx.fillStyle = '#120c1c';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const g = r.grid;
    for (let y = 0; y < CH; y++) {
      for (let x = 0; x < CW; x++) {
        const ch = g[y][x];
        if (ch !== '#') tile(25, x, y) || ((ctx.fillStyle = '#2b2340'), ctx.fillRect(x * CELL, y * CELL, CELL, CELL));
        if (ch === '#') {
          const below = y + 1 < CH ? g[y + 1][x] : '#';
          tile(below === '#' ? [0, 1, 2, 6, 7, 8][(x * 7 + y * 3) % 6] : 13, x, y) || ((ctx.fillStyle = '#7a3e8a'), ctx.fillRect(x * CELL, y * CELL, CELL, CELL));
        } else if (ch === '=') tile(g[y][x - 1] !== '=' ? 33 : g[y][x + 1] !== '=' ? 35 : 34, x, y);
        else if (ch === '^') tile(38, x, y);
        else if (ch === 'v') tile(51, x, y);
        else if (ch === 'k') tile(41, x, y);
        else if (ch === 'o') tile(15, x, y);
      }
    }
    // vật thể đặt trên ô
    const art = markers();
    for (let y = 0; y < CH; y++) {
      for (let x = 0; x < CW; x++) {
        const ch = g[y][x];
        const bottom = (y + 1) * CELL;
        const cx = x * CELL + CELL / 2;
        if (ch === 'P' && knight.complete) {
          ctx.drawImage(knight, 0, 0, 22, 24, cx - 22 * 0.7, bottom - 24 * 1.4, 22 * 1.4, 24 * 1.4);
        } else if (art[ch]) {
          const a = art[ch];
          const scale = ch === 'B' ? 1.3 : ch === 'D' ? 1.25 : 1.1;
          ctx.drawImage(a, cx - (a.width * scale) / 2, bottom - a.height * scale, a.width * scale, a.height * scale);
        }
      }
    }
    // vùng lối nối (tự khoét khi phòng nối với phòng bên cạnh)
    ctx.save();
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = 'rgba(255, 209, 102, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(0.5, 9 * CELL, 2 * CELL, 3 * CELL);
    ctx.strokeRect((CW - 2) * CELL - 0.5, 9 * CELL, 2 * CELL, 3 * CELL);
    ctx.strokeRect(10 * CELL, 0.5, 4 * CELL, 2 * CELL);
    ctx.strokeRect(10 * CELL, 12 * CELL, 4 * CELL, 2 * CELL - 0.5);
    ctx.restore();
    // lưới
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.beginPath();
    for (let x = 0; x <= CW; x++) {
      ctx.moveTo(x * CELL + 0.5, 0);
      ctx.lineTo(x * CELL + 0.5, canvas.height);
    }
    for (let y = 0; y <= CH; y++) {
      ctx.moveTo(0, y * CELL + 0.5);
      ctx.lineTo(canvas.width, y * CELL + 0.5);
    }
    ctx.stroke();
    if (hover) {
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 2;
      ctx.strokeRect(hover.x * CELL + 1, hover.y * CELL + 1, CELL - 2, CELL - 2);
    }
  }

  function validate() {
    const r = room();
    const all = r.grid.join('');
    const count = (ch) => [...all].filter((c) => c === ch).length;
    const notes = [];
    if (r.kind === 'start' && count('P') !== 1) notes.push('Phòng xuất phát cần đúng 1 điểm xuất phát (P).');
    if ((r.kind === 'exit' || r.kind === 'boss') && !count('D')) notes.push('Phòng này cần 1 cổng ra (D).');
    if (r.kind === 'boss' && !count('B')) notes.push('Phòng trùm cần 1 vị trí trùm (B). Trùm là kẻ địch mà vùng đất chọn làm trùm.');
    if (r.kind !== 'start' && count('P')) notes.push('Điểm xuất phát (P) chỉ có tác dụng trong phòng xuất phát.');
    if (r.kind === 'combat' && !/[ebaf]/.test(all)) notes.push('Phòng chiến đấu chưa có chỗ đặt kẻ địch (e, b, a, f).');
    const floorOk = r.grid[12].slice(0, 3) === '###' || true;
    if (!floorOk) notes.push('');
    warnEl.replaceChildren(
      ...(notes.length ? notes.map((n) => h('div', { class: 'warn' }, '⚠ ', n)) : [h('div', { class: 'ok' }, '✓ Phòng hợp lệ.')]),
      h('div', { class: 'muted' }, 'Khung vàng nét đứt là lối nối: khi phòng được ghép cạnh phòng khác, game tự khoét lối đi ở đó (trái/phải: 3 ô cao sát sàn; trên/dưới: giếng rộng 4 ô có bục để leo). Kẻ địch được chọn ngẫu nhiên theo vùng đất.'),
    );
  }

  function renderList() {
    const p = getProject();
    const groups = Object.keys(KINDS).map((kind) => {
      const items = p.rooms.map((r, i) => [r, i]).filter(([r]) => r.kind === kind);
      return h('div', { class: 'group' },
        h('div', { class: 'group-head' }, KINDS[kind], h('button', { class: 'icon', type: 'button', title: 'Thêm phòng loại này', onclick: () => addRoom(kind) }, '＋')),
        ...items.map(([r, i]) => h('button', { type: 'button', class: `item${i === roomIndex ? ' active' : ''}`, onclick: () => select(i) }, r.name || '(chưa đặt tên)')),
        !items.length && h('div', { class: 'muted small' }, 'Chưa có - game dùng phòng mặc định'),
      );
    });
    listEl.replaceChildren(...groups);
  }

  function renderProps() {
    const p = getProject();
    const r = room();
    const name = h('input', { type: 'text', value: r.name ?? '' });
    name.addEventListener('input', () => {
      r.name = name.value;
      host.querySelector('.room-title').textContent = r.name;
      onChange();
      renderList();
    });
    const kind = h('select', {}, ...Object.entries(KINDS).map(([k, v]) => h('option', { value: k }, v)));
    kind.value = r.kind;
    kind.addEventListener('change', () => {
      r.kind = kind.value;
      onChange();
      renderList();
      validate();
    });
    const allBiomes = h('input', { type: 'checkbox' });
    allBiomes.checked = r.biomes === 'all';
    const biomeChecks = p.biomes.map((b) => {
      const cb = h('input', { type: 'checkbox' });
      cb.checked = r.biomes === 'all' || (Array.isArray(r.biomes) && r.biomes.includes(b.id));
      cb.disabled = r.biomes === 'all';
      cb.addEventListener('change', () => {
        r.biomes = p.biomes.filter((_, i) => biomeChecks[i].querySelector('input').checked).map((x) => x.id);
        onChange();
      });
      return h('label', { class: 'check' }, cb, b.name);
    });
    allBiomes.addEventListener('change', () => {
      r.biomes = allBiomes.checked ? 'all' : p.biomes.map((b) => b.id);
      onChange();
      renderProps();
    });
    propsEl.replaceChildren(
      h('label', { class: 'field' }, 'Tên phòng', name),
      h('label', { class: 'field' }, 'Loại phòng', kind),
      h('div', { class: 'field' }, 'Xuất hiện ở vùng', h('label', { class: 'check' }, allBiomes, 'Mọi vùng'), ...biomeChecks),
      h('div', { class: 'row' },
        h('button', { class: 'btn', type: 'button', onclick: duplicate }, 'Nhân bản'),
        h('button', { class: 'btn danger', type: 'button', onclick: removeRoom }, 'Xoá phòng'),
        h('button', { class: 'btn', type: 'button', onclick: clearRoom, title: 'Chỉ giữ tường bao và sàn' }, 'Làm trống'),
      ),
    );
  }

  function renderBrushes() {
    const groups = {};
    for (const b of BRUSHES) (groups[b.group] ??= []).push(b);
    brushEl.replaceChildren(
      ...Object.entries(groups).map(([group, list]) => h('div', { class: 'brush-group' },
        h('div', { class: 'muted small' }, group),
        ...list.map((b) => h('button', { type: 'button', class: `brush${b.ch === brush ? ' active' : ''}`, 'data-brush': b.ch, title: b.label, onclick: () => setBrush(b.ch) }, h('code', {}, b.ch), b.label)),
      )),
    );
  }
  function setBrush(ch) {
    brush = ch;
    renderBrushes();
  }

  function select(i) {
    roomIndex = i;
    setSelection('room', i);
    undo.length = 0;
    host.querySelector('.room-title').textContent = room().name;
    renderList();
    renderProps();
    validate();
    draw();
  }

  const emptyGrid = () => ['#'.repeat(CW), ...Array.from({ length: 11 }, () => `#${'.'.repeat(CW - 2)}#`), '#'.repeat(CW), '#'.repeat(CW)];
  function addRoom(kind) {
    const p = getProject();
    const grid = emptyGrid();
    if (kind === 'start') grid[11] = `#...P${'.'.repeat(18)}#`;
    if (kind === 'exit' || kind === 'boss') grid[11] = `#${kind === 'boss' ? '....B' : '.....'}${'.'.repeat(11)}D.....#`;
    p.rooms.push({ id: `room-${Date.now().toString(36)}`, name: `${KINDS[kind]} mới`, kind, biomes: 'all', grid });
    onChange();
    select(p.rooms.length - 1);
  }
  function duplicate() {
    const p = getProject();
    const copy = structuredClone(room());
    copy.id = `room-${Date.now().toString(36)}`;
    copy.name = `${copy.name} (bản sao)`;
    p.rooms.splice(roomIndex + 1, 0, copy);
    onChange();
    select(roomIndex + 1);
  }
  function removeRoom() {
    const p = getProject();
    if (p.rooms.length <= 1) return;
    if (!confirm(`Xoá phòng "${room().name}"?`)) return;
    p.rooms.splice(roomIndex, 1);
    onChange();
    select(Math.max(0, roomIndex - 1));
  }
  function clearRoom() {
    undo.push([...room().grid]);
    room().grid = emptyGrid();
    onChange();
    validate();
    draw();
  }
  function doUndo() {
    const prev = undo.pop();
    if (!prev) return;
    room().grid = prev;
    onChange();
    validate();
    draw();
  }

  // ---------------------------------------------------------------- chuột / phím
  const cellAt = (e) => {
    const rect = canvas.getBoundingClientRect();
    const x = Math.floor(((e.clientX - rect.left) / rect.width) * CW);
    const y = Math.floor(((e.clientY - rect.top) / rect.height) * CH);
    return x >= 0 && y >= 0 && x < CW && y < CH ? { x, y } : null;
  };
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('pointerdown', (e) => {
    const c = cellAt(e);
    if (!c) return;
    canvas.setPointerCapture(e.pointerId);
    undo.push([...room().grid]);
    if (undo.length > 100) undo.shift();
    painting = e.button === 2 ? '.' : brush;
    if (setCell(c.x, c.y, painting)) {
      onChange();
      draw();
    }
  });
  canvas.addEventListener('pointermove', (e) => {
    const c = cellAt(e);
    hover = c;
    hoverEl.textContent = c ? `Ô (${c.x}, ${c.y}) · ${BRUSHES.find((b) => b.ch === room().grid[c.y][c.x])?.label ?? ''}` : '';
    if (c && painting && setCell(c.x, c.y, painting)) onChange();
    draw();
  });
  const stop = () => {
    if (painting) validate();
    painting = null;
  };
  canvas.addEventListener('pointerup', stop);
  canvas.addEventListener('pointercancel', stop);
  canvas.addEventListener('pointerleave', () => {
    hover = null;
    draw();
  });
  window.addEventListener('keydown', (e) => {
    if (!host.isConnected || host.closest('[hidden]') || ['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      doUndo();
    }
    const b = BRUSHES.find((x) => x.key === e.key);
    if (b && !e.ctrlKey) setBrush(b.ch);
  });

  return {
    refresh() {
      const p = getProject();
      roomIndex = Math.min(roomIndex, p.rooms.length - 1);
      biomeSelect.replaceChildren(...p.biomes.map((b, i) => h('option', { value: i }, b.name)));
      previewBiome = Math.min(previewBiome, p.biomes.length - 1);
      biomeSelect.value = String(previewBiome);
      renderBrushes();
      select(roomIndex);
    },
  };
}
