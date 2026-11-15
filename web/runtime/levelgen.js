// Tạo màn chơi: phòng thiết kế sẵn (mẫu ASCII 24×14 ô) được ghép theo lưới, nối với nhau bằng cửa
// trái / phải / trên / dưới, giống cách các game roguelite hành động "lai" giữa làm tay và ngẫu nhiên.
import { DEFAULT_ROOMS } from './defaults.js';
import { project } from './project.js';
import { MECH_CHARS } from './mapmech.js';

export const CW = 24; // số ô mỗi phòng theo chiều ngang
export const CH = 14; // theo chiều dọc
const ROWS = 3;

// Ký hiệu trong mẫu phòng (trình biên tập vẽ bằng cọ):
// # tường  . trống  = bục đi xuyên từ dưới  ^ gai đất  v gai trần
// e kẻ địch mặt đất  b kẻ địch nặng  a kẻ địch bắn xa  f kẻ địch bay  c rương  W bệ vũ khí  k thùng gỗ  o xu
// P người chơi  D cổng ra  S đền lửa  B trùm
export const MARKS = 'ebafcWkoPDSB';

/** Mẫu phòng loại `kind` dùng được cho vùng đất `biomeId` (không có thì lấy mẫu mặc định cùng loại). */
function roomPool(kind, biomeId) {
  const list = project().rooms.filter((r) => r.kind === kind && (r.biomes === 'all' || (Array.isArray(r.biomes) && r.biomes.includes(biomeId))));
  if (list.length) return list.map((r) => r.grid);
  return DEFAULT_ROOMS.filter((r) => r.kind === kind).map((r) => r.grid);
}

// ---------------------------------------------------------------- số ngẫu nhiên có hạt giống
export function makeRng(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    float: next,
    int: (min, max) => min + Math.floor(next() * (max - min + 1)),
    pick: (list) => list[Math.floor(next() * list.length)],
    chance: (p) => next() < p,
    weighted(weights) {
      const entries = Object.entries(weights);
      let total = entries.reduce((s, [, w]) => s + w, 0);
      let roll = next() * total;
      for (const [key, w] of entries) {
        roll -= w;
        if (roll <= 0) return key;
      }
      return entries[0][0];
    },
  };
}

// ---------------------------------------------------------------- ghép phòng
function layoutRooms(rng, cols, hasBoss) {
  const cells = Array.from({ length: ROWS }, () => Array(cols).fill(null));
  const cell = (c, r) => (cells[r][c] ??= { c, r, kind: 'combat', conn: { L: false, R: false, U: false, D: false } });
  const connect = (c1, r1, c2, r2) => {
    const a = cell(c1, r1);
    const b = cell(c2, r2);
    if (c2 > c1) [a.conn.R, b.conn.L] = [true, true];
    else if (c2 < c1) [a.conn.L, b.conn.R] = [true, true];
    else if (r2 > r1) [a.conn.D, b.conn.U] = [true, true];
    else [a.conn.U, b.conn.D] = [true, true];
  };
  let r = rng.int(0, ROWS - 1);
  let c = 0;
  const path = [cell(c, r)];
  let vertical = false;
  while (c < cols - 1) {
    if (!vertical && c > 0 && rng.chance(0.35)) {
      const nr = r + rng.pick([-1, 1]);
      if (nr >= 0 && nr < ROWS && !cells[nr][c]) {
        connect(c, r, c, nr);
        r = nr;
        path.push(cells[r][c]);
        vertical = true;
        continue;
      }
    }
    connect(c, r, c + 1, r);
    c++;
    path.push(cells[r][c]);
    vertical = false;
  }
  path[0].kind = 'start';
  path.at(-1).kind = hasBoss ? 'boss' : 'exit';

  // nhánh phụ: phòng kho báu ở trên / dưới đường chính
  const branches = rng.int(1, 2) + (cols > 6 ? 1 : 0);
  for (let i = 0, tries = 0; i < branches && tries < 40; tries++) {
    const base = rng.pick(path.slice(1, -1));
    if (!base) break;
    const dirs = [[0, -1], [0, 1]].filter(([, dr]) => base.r + dr >= 0 && base.r + dr < ROWS && !cells[base.r + dr][base.c]);
    if (!dirs.length) continue;
    const [, dr] = rng.pick(dirs);
    connect(base.c, base.r, base.c, base.r + dr);
    cells[base.r + dr][base.c].kind = i === 0 ? 'treasure' : rng.chance(0.5) ? 'treasure' : 'combat';
    i++;
  }
  return { cells, path };
}

function carve(grid, ox, oy, conn) {
  const set = (x, y, ch) => (grid[oy + y][ox + x] = ch);
  const get = (x, y) => grid[oy + y][ox + x];
  if (conn.L) {
    for (let y = 9; y <= 11; y++) for (let x = 0; x <= 1; x++) set(x, y, '.');
    for (let x = 0; x <= 2; x++) set(x, 12, '#');
  }
  if (conn.R) {
    for (let y = 9; y <= 11; y++) for (let x = 22; x <= 23; x++) set(x, y, '.');
    for (let x = 21; x <= 23; x++) set(x, 12, '#');
  }
  if (conn.U) {
    for (let y = 0; y <= 11; y++) for (let x = 10; x <= 13; x++) if (get(x, y) === '#' || y <= 1) set(x, y, '.');
    for (const y of [3, 6, 9]) for (let x = 10; x <= 13; x++) if (get(x, y) === '.') set(x, y, '=');
  }
  if (conn.D) {
    for (let x = 10; x <= 13; x++) {
      set(x, 12, '=');
      set(x, 13, '.');
    }
  }
}

/**
 * Tạo một màn chơi cho vùng `biomeIndex`. Trả về lưới ký tự, danh sách vật thể cần sinh, sơ đồ phòng.
 */
/** Vùng đất dùng bản đồ vẽ tay (tab Bản đồ → Vẽ cả bản đồ). */
export const usesHandMap = (biome) => Boolean(biome?.useMap && biome.map?.rows?.length);

/** Bản đồ vẽ tay: lưới ký tự giống phòng chơi, chia ô 24×14 để làm bản đồ nhỏ và đánh thức trùm. */
function handLevel(biome, rng) {
  const rows = biome.map.rows;
  const H = rows.length;
  const W = rows[0].length;
  const cols = Math.ceil(W / CW);
  const rws = Math.ceil(H / CH);
  const grid = rows.map((r) => [...r].map((ch) => ('#.=^v'.includes(ch) ? ch : '.')));
  const mapProps = biome.map.props ?? {};
  const mech = [];
  const cells = [];
  const cellAt = (c, r) => cells.find((x) => x.c === c && x.r === r);
  for (let r = 0; r < rws; r++) for (let c = 0; c < cols; c++) cells.push({ c, r, kind: 'combat', conn: { L: c > 0, R: c < cols - 1, U: r > 0, D: r < rws - 1 } });
  const spawns = [];
  rows.forEach((row, y) => [...row].forEach((ch, x) => {
    if ('#.=^v'.includes(ch)) return;
    if (MECH_CHARS.includes(ch)) return void mech.push({ ch, x, y, props: mapProps[`${x},${y}`] ?? {} });
    const cell = cellAt(Math.floor(x / CW), Math.floor(y / CH));
    if (ch === 'P') cell.kind = 'start';
    if (ch === 'D' && cell.kind !== 'boss') cell.kind = 'exit';
    if (ch === 'B') cell.kind = 'boss';
    spawns.push({ mark: ch, x: x * 16 + 8, y: (y + 1) * 16, room: cell, cx: x, cy: y, props: mapProps[`${x},${y}`] });
  }));
  // thiếu điểm xuất phát / cổng: tự đặt ở ô trống đầu / cuối để màn vẫn chơi được
  const open = (fromEnd) => {
    const xs = [...Array(W).keys()];
    for (const x of fromEnd ? xs.reverse() : xs) for (let y = H - 2; y > 0; y--) if (grid[y][x] === '.' && grid[y + 1][x] !== '.') return { x, y };
    return { x: 1, y: 1 };
  };
  if (!spawns.some((s) => s.mark === 'P')) {
    const o = open(false);
    spawns.push({ mark: 'P', x: o.x * 16 + 8, y: (o.y + 1) * 16, room: cellAt(Math.floor(o.x / CW), Math.floor(o.y / CH)), cx: o.x, cy: o.y });
  }
  const doorSpot = spawns.find((s) => s.mark === 'D') ?? (() => {
    const o = open(true);
    const s = { mark: 'D', x: o.x * 16 + 8, y: (o.y + 1) * 16, room: cellAt(Math.floor(o.x / CW), Math.floor(o.y / CH)), cx: o.x, cy: o.y };
    spawns.push(s);
    return s;
  })();
  // vùng có trùm nhưng chưa vẽ ô B: đặt trùm cạnh cổng
  if (biome.boss && !spawns.some((s) => s.mark === 'B')) {
    doorSpot.room.kind = 'boss';
    spawns.push({ mark: 'B', x: Math.max(24, doorSpot.x - 48), y: doorSpot.y, room: doorSpot.room, cx: doorSpot.cx, cy: doorSpot.cy, auto: true });
  }
  if (biome.boss) doorSpot.room.kind = 'boss';
  return { grid, W, H, cols, rws, rooms: cells, spawns, mech };
}

export function generateLevel(biomeIndex, seed) {
  const biome = project().biomes[biomeIndex];
  const rng = makeRng(seed);
  const hand = usesHandMap(biome) ? handLevel(biome, rng) : null;
  const cols = hand ? hand.cols : biome.cols;
  const { cells } = hand ? { cells: [] } : layoutRooms(rng, cols, Boolean(biome.boss));
  const W = hand ? hand.W : cols * CW;
  const H = hand ? hand.H : ROWS * CH;
  const grid = hand ? hand.grid : Array.from({ length: H }, () => Array(W).fill('#'));
  const spawns = hand ? hand.spawns : [];
  const rooms = hand ? hand.rooms : [];

  for (const row of cells) {
    for (const cell of row) {
      if (!cell) continue;
      const template = rng.pick(roomPool(cell.kind, biome.id));
      const ox = cell.c * CW;
      const oy = cell.r * CH;
      const flip = cell.kind === 'combat' && rng.chance(0.5); // lật ngang để thêm biến thể
      cell.flip = flip;
      for (let y = 0; y < CH; y++) {
        for (let x = 0; x < CW; x++) {
          const ch = template[y][flip ? CW - 1 - x : x];
          if ('#.=^v'.includes(ch)) grid[oy + y][ox + x] = ch;
          else {
            grid[oy + y][ox + x] = '.';
            spawns.push({ mark: ch, x: (ox + x) * 16 + 8, y: (oy + y + 1) * 16, room: cell, cx: ox + x, cy: oy + y });
          }
        }
      }
      carve(grid, ox, oy, cell.conn);
      rooms.push(cell);
    }
  }

  // Quyết định vật thể cụ thể cho từng ký hiệu
  const entities = [];
  // Chọn kẻ địch theo vai trò của ký hiệu, dựa trên trọng số của vùng đất
  const enemies = project().enemies;
  const ROLE = { shambler: 'ground', brute: 'heavy', archer: 'ranged', bat: 'flying', warden: 'boss', 'td-chaser': 'ground', 'td-tank': 'heavy', 'td-shooter': 'ranged', 'td-boss': 'boss' }; // kẻ địch của vùng đi tự do cũng dùng được
  const byRole = (roles) => Object.fromEntries(Object.entries(biome.enemies).filter(([id, w]) => w > 0 && roles.includes(ROLE[enemies[id]?.archetype])));
  const pickRole = (roles, fallbackRoles) => {
    let pool = byRole(roles);
    if (!Object.keys(pool).length && fallbackRoles) pool = byRole(fallbackRoles);
    return Object.keys(pool).length ? rng.weighted(pool) : null;
  };
  for (const s of spawns) {
    // ký hiệu nằm trong vùng đã bị khoét làm lối đi thì bỏ
    if (!hand && grid[s.cy][s.cx] !== '.') continue;
    const combatRoom = hand || s.room.kind === 'combat' || s.room.kind === 'exit';
    switch (s.mark) {
      case 'P':
        entities.push({ type: 'player', x: s.x, y: s.y });
        break;
      case 'D':
        entities.push({ type: 'door', x: s.x, y: s.y, boss: s.room.kind === 'boss' || (hand && Boolean(biome.boss)) });
        break;
      case 'S':
        entities.push({ type: 'shrine', x: s.x, y: s.y });
        break;
      case 'B':
        if (biome.boss) entities.push({ type: 'enemy', kind: biome.boss, x: s.x, y: s.y, room: s.room });
        break;
      case 'c':
        entities.push({ type: 'chest', x: s.x, y: s.y });
        break;
      case 'W':
        entities.push({ type: 'altar', x: s.x, y: s.y });
        break;
      case 'k':
        if (hand || rng.chance(0.8)) entities.push({ type: 'crate', x: s.x, y: s.y });
        break;
      case 'o':
        entities.push({ type: 'coin', x: s.x, y: s.y - 6 });
        break;
      case 'e':
      case 'b':
      case 'a':
      case 'f': {
        const odds = hand ? 1 : { e: biome.density + 0.2, b: biome.density + 0.1, a: biome.density, f: biome.density * 0.8 }[s.mark];
        if (!combatRoom || !rng.chance(Math.min(1, odds))) break;
        const roles = { e: ['ground', 'heavy'], b: ['heavy'], a: ['ranged'], f: ['flying'] }[s.mark];
        const kind = enemies[s.props?.kind] && ROLE[enemies[s.props.kind].archetype] !== 'boss' ? s.props.kind : pickRole(roles, ['ground', 'heavy']);
        if (kind) entities.push({ type: 'enemy', kind, x: s.x, y: s.y - (s.mark === 'f' ? 8 : 0), room: s.room });
        break;
      }
      default:
        break;
    }
  }
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (grid[y][x] === '^') entities.push({ type: 'spike', dir: 'up', x: x * 16 + 8, y: y * 16 + 16 });
      if (grid[y][x] === 'v') entities.push({ type: 'spike', dir: 'down', x: x * 16 + 8, y: y * 16 });
    }
  }

  return { grid, width: W, height: H, entities, rooms, cols, rows: hand ? hand.rws : ROWS, biome, rng, hand: Boolean(hand), mech: hand?.mech ?? [] };
}

// ---------------------------------------------------------------- chuyển lưới ký tự thành ô của bộ tileset
const FILL = [0, 1, 2, 6, 7, 8, 16, 17, 18, 19, 20, 22, 23, 28, 29];
const UNDERSIDE = [12, 13, 14];
export const ONE_WAY = [33, 34, 35];
const EDGE_SLOTS = [60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72]; // viền 9 mảnh của bộ chủ đề (xem themes.js)
export const SOLID = [...new Set([...FILL, ...UNDERSIDE, ...EDGE_SLOTS])];

export function toTiles(level, theme = {}) {
  const { grid, width: W, height: H, rng } = level;
  const ground = [];
  const bg = [];
  const solid = (x, y) => x < 0 || y < 0 || x >= W || y >= H || grid[y][x] === '#';
  for (let y = 0; y < H; y++) {
    const gRow = [];
    const bRow = [];
    for (let x = 0; x < W; x++) {
      const ch = grid[y][x];
      if (ch === '#') {
        if (theme.edges) {
          // viền đất: mặt trên có cỏ, mép trái / phải, mặt dưới
          const up = solid(x, y - 1);
          const dn = solid(x, y + 1);
          const l = solid(x - 1, y);
          const r = solid(x + 1, y);
          if (!up) gRow.push(!l ? 60 : !r ? 62 : rng.pick([61, 69, 70]));
          else if (!dn) gRow.push(!l ? 66 : !r ? 68 : 67);
          else if (!l) gRow.push(63);
          else if (!r) gRow.push(65);
          else gRow.push(rng.pick([64, 71, 72]));
        } else gRow.push(!solid(x, y + 1) ? rng.pick(UNDERSIDE) : rng.pick(FILL));
        bRow.push(-1);
        continue;
      }
      if (ch === '=') {
        const l = grid[y][x - 1] === '=';
        const r = grid[y][x + 1] === '=';
        gRow.push(!l && r ? 33 : l && !r ? 35 : 34);
      } else gRow.push(-1);
      // nền phía sau: tối hơn ngay dưới trần
      bRow.push(solid(x, y - 1) ? rng.pick([31, 32]) : rng.chance(0.12) ? 26 : 25);
    }
    ground.push(gRow);
    bg.push(bRow);
  }
  // trang trí: cột đá và xích treo (chỉ là hình nền, không va chạm)
  for (let x = 2; x < W - 2; x++) {
    if (!rng.chance(0.05)) continue;
    let y = H - 1;
    while (y > 0 && solid(x, y)) y--;
    // tìm sàn: ô trống có ô đặc ngay dưới
    for (let yy = 1; yy < H - 1; yy++) {
      if (grid[yy][x] === '.' && solid(x, yy + 1) && rng.chance(0.25)) {
        let top = yy;
        while (top > yy - 4 && grid[top - 1]?.[x] === '.') top--;
        if (yy - top < 2) continue;
        bg[yy][x] = 53;
        for (let t = top + 1; t < yy; t++) bg[t][x] = 47;
        bg[top][x] = 46;
        break;
      }
    }
  }
  for (let x = 1; x < W - 1; x++) {
    for (let y = 1; y < H - 3; y++) {
      if (grid[y][x] === '.' && solid(x, y - 1) && grid[y + 1][x] === '.' && rng.chance(0.03)) {
        const len = rng.int(1, 3);
        for (let t = 0; t < len && grid[y + t][x] === '.'; t++) bg[y + t][x] = t % 2 ? 56 : 37;
      }
    }
  }
  return { ground, bg };
}
