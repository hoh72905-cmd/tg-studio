// Bộ tạo bản đồ theo thông số (cho "Vẽ cả bản đồ"): người dùng chọn kiểu dựng sẵn hoặc AI chọn thông số từ mô tả.
// Màn hình ngang: địa hình đồi, bục gỗ theo tầng (cách nhau ≤ 4 ô để luôn nhảy tới), hố gai, quái, rương, xu.
// Nhìn từ trên: phòng + hành lang (rot.js Digger), mê cung, đấu trường, hang động (rot.js Cellular).

const R = () => Math.random();
const ri = (a, b) => a + Math.floor(R() * (b - a + 1));

export const MAP_PRESETS = {
  platformer: [
    { id: 'hills', icon: '⛰', name: 'Đồi núi', params: { length: 120, height: 20, hills: 0.6, platforms: 0.35, spikes: 0.2, enemies: 12, chests: 2, coins: 14 } },
    { id: 'tower', icon: '🏰', name: 'Tháp cao', params: { length: 56, height: 42, hills: 0.2, platforms: 0.8, spikes: 0.1, enemies: 12, chests: 3, coins: 16 } },
    { id: 'cave', icon: '🕳', name: 'Hang gai', params: { length: 100, height: 18, hills: 0.4, platforms: 0.4, spikes: 0.55, enemies: 10, chests: 2, coins: 10, ceiling: true } },
    { id: 'arena', icon: '🏟', name: 'Đấu trường', params: { length: 52, height: 16, hills: 0, platforms: 0.7, spikes: 0, enemies: 16, chests: 1, coins: 8 } },
    { id: 'run', icon: '🏃', name: 'Đường chạy dài', params: { length: 190, height: 16, hills: 0.35, platforms: 0.2, spikes: 0.3, enemies: 8, chests: 1, coins: 30 } },
  ],
  topdown: [
    { id: 'rooms', icon: '🏰', name: 'Nhiều phòng', params: { width: 64, height: 40, style: 'rooms', roomSize: 'medium', enemies: 16, chests: 4, coins: 12 } },
    { id: 'maze', icon: '🌀', name: 'Mê cung', params: { width: 61, height: 41, style: 'maze', roomSize: 'small', enemies: 12, chests: 5, coins: 20 } },
    { id: 'arena', icon: '🏟', name: 'Đấu trường', params: { width: 44, height: 30, style: 'arena', roomSize: 'large', enemies: 18, chests: 2, coins: 8 } },
    { id: 'cave', icon: '🪨', name: 'Hang động', params: { width: 70, height: 44, style: 'cave', roomSize: 'medium', enemies: 16, chests: 3, coins: 14 } },
  ],
};

/** Màn hình ngang. */
function platformerMap(o, boss) {
  const W = Math.max(40, Math.min(200, o.length | 0));
  const H = Math.max(14, Math.min(42, o.height | 0));
  const g = Array.from({ length: H }, () => Array(W).fill('.'));
  // địa hình: độ cao mặt đất theo từng đoạn
  const maxH = Math.max(3, Math.min(H - 8, 3 + Math.round(o.hills * 6)));
  const gh = [];
  let cur = 3;
  for (let x = 0; x < W;) {
    const len = ri(4, 10);
    if (x > 8 && x < W - 12) cur = Math.max(2, Math.min(maxH, cur + Math.round((R() - 0.5) * 2 * Math.max(1, o.hills * 3))));
    else cur = 3;
    for (let k = 0; k < len && x < W; k++, x++) gh[x] = cur;
  }
  for (let x = 0; x < W; x++) for (let y = H - gh[x]; y < H; y++) g[y][x] = '#';
  // hố gai
  for (let x = 12; x < W - 14; x += ri(6, 12)) {
    if (R() > o.spikes) continue;
    const w = ri(2, 3);
    for (let k = 0; k < w && x + k < W - 12; k++) {
      const top = H - gh[x + k];
      g[top][x + k] = '^';
    }
  }
  // trần (hang)
  if (o.ceiling) for (let x = 0; x < W; x++) for (let y = 0; y < ri(1, 3); y++) g[y][x] = '#';
  for (let y = 0; y < H; y++) g[y][0] = g[y][W - 1] = '#';
  for (let x = 0; x < W; x++) g[0][x] = '#';
  // bục gỗ theo tầng, cách nhau 4 ô (luôn nhảy tới được)
  const surface = (x) => H - gh[x] - 1;
  const tiers = Math.floor((H - 6) / 4);
  for (let t = 1; t <= tiers; t++) {
    for (let x = 4; x < W - 6; x += ri(5, 11)) {
      if (R() > o.platforms * (t === 1 ? 1 : 0.9)) continue;
      const y = surface(x) - 4 * t + 1;
      if (y < 3) continue;
      const len = ri(3, 6);
      for (let k = 0; k < len && x + k < W - 2; k++) if (g[y][x + k] === '.') g[y][x + k] = '=';
    }
  }
  // chỗ đứng: ô trống có đất / bục ngay dưới
  const spots = [];
  for (let x = 8; x < W - 12; x++) for (let y = 2; y < H - 1; y++) if (g[y][x] === '.' && '#='.includes(g[y + 1][x])) spots.push([x, y]);
  const take = () => spots.splice(Math.floor(R() * spots.length), 1)[0];
  g[surface(3)][3] = 'P';
  g[surface(W - 4)][W - 4] = 'D';
  if (boss) g[surface(W - 12)][W - 12] = 'B';
  for (let i = 0; i < (o.enemies | 0) && spots.length; i++) {
    const [x, y] = take();
    const r = R();
    if (r < 0.18 && y > 4) g[y - 2][x] === '.' ? (g[y - 2][x] = 'f') : null;
    else g[y][x] = r < 0.5 ? 'e' : r < 0.72 ? 'a' : r < 0.88 ? 'b' : 'e';
  }
  for (let i = 0; i < (o.chests | 0) && spots.length; i++) {
    const [x, y] = take();
    g[y][x] = 'c';
  }
  for (let i = 0; i < (o.coins | 0) && spots.length; i++) {
    const [x, y] = take();
    if (g[y - 1]?.[x] === '.') g[y - 1][x] = 'o';
  }
  return g.map((r) => r.join(''));
}

/** Nhìn từ trên. */
function topdownMap(o, boss) {
  const W = Math.max(30, Math.min(120, o.width | 0));
  const H = Math.max(20, Math.min(80, o.height | 0));
  const ROT = window.ROT;
  const g = Array.from({ length: H }, () => Array(W).fill('#'));
  const size = { small: [[3, 6], [3, 5]], medium: [[5, 10], [4, 8]], large: [[8, 14], [6, 10]] }[o.roomSize] ?? [[5, 10], [4, 8]];
  ROT.RNG.setSeed(Math.floor(R() * 1e9));
  if (o.style === 'arena') {
    for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) g[y][x] = '.';
    for (let i = 0; i < Math.floor((W * H) / 120); i++) {
      const x = ri(5, W - 6);
      const y = ri(5, H - 6);
      g[y][x] = '#';
      if (R() < 0.5) g[y][x + 1] = '#';
    }
  } else if (o.style === 'cave') {
    const cell = new ROT.Map.Cellular(W, H);
    cell.randomize(0.47);
    for (let i = 0; i < 4; i++) cell.create();
    cell.connect((x, y, v) => (g[y][x] = v ? '.' : '#'), 1);
    for (let y = 0; y < H; y++) g[y][0] = g[y][W - 1] = '#';
    for (let x = 0; x < W; x++) g[0][x] = g[H - 1][x] = '#';
  } else if (o.style === 'maze') {
    new ROT.Map.EllerMaze(W, H).create((x, y, wall) => (g[y][x] = wall ? '#' : '.'));
  } else {
    new ROT.Map.Digger(W, H, { roomWidth: size[0], roomHeight: size[1], corridorLength: [2, 7], dugPercentage: 0.45 }).create((x, y, wall) => !wall && (g[y][x] = '.'));
  }
  const floors = [];
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) if (g[y][x] === '.') floors.push([x, y]);
  const [px, py] = floors[0] ?? [1, 1];
  const far = floors.reduce((b, f) => (Math.hypot(f[0] - px, f[1] - py) > Math.hypot(b[0] - px, b[1] - py) ? f : b), [px, py]);
  g[py][px] = 'P';
  g[far[1]][far[0]] = 'D';
  const free = floors.filter(([x, y]) => g[y][x] === '.' && Math.hypot(x - px, y - py) > 6);
  const take = () => free.splice(Math.floor(R() * free.length), 1)[0];
  if (boss && free.length) {
    const near = free.sort((a, b) => Math.hypot(a[0] - far[0], a[1] - far[1]) - Math.hypot(b[0] - far[0], b[1] - far[1]))[2] ?? free[0];
    g[near[1]][near[0]] = 'B';
    free.splice(free.indexOf(near), 1);
  }
  for (let i = 0; i < (o.enemies | 0) && free.length; i++) {
    const [x, y] = take();
    const r = R();
    g[y][x] = r < 0.55 ? 'e' : r < 0.82 ? 'a' : 'b';
  }
  for (let i = 0; i < (o.chests | 0) && free.length; i++) {
    const [x, y] = take();
    g[y][x] = 'c';
  }
  for (let i = 0; i < (o.coins | 0) && free.length; i++) {
    const [x, y] = take();
    g[y][x] = 'o';
  }
  return g.map((r) => r.join(''));
}

/** Tạo bản đồ: genre 'platformer' | 'topdown', params theo MAP_PRESETS (hoặc do AI chọn), boss = có ô trùm. */
export function proceduralMap(genre, params, boss = false) {
  return genre === 'topdown' ? topdownMap(params, boss) : platformerMap(params, boss);
}
