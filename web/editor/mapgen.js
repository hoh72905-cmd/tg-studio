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
    { id: 'puzzle', icon: '🔐', name: 'Lâu đài cơ quan', params: { length: 110, height: 26, hills: 0.3, platforms: 0.55, spikes: 0.3, enemies: 9, chests: 2, coins: 12, mechanics: { signs: ['Tìm chìa khoá để mở cổng cuối đường!', 'Gạt công tắc để mở kho báu.'], springs: 2, lava: true, water: false, vault: true, lockedExit: true, teleporters: false, platforms: 2, ladders: true, crumble: true } } },
    { id: 'lake', icon: '🌊', name: 'Hồ nước & bục trôi', params: { length: 120, height: 20, hills: 0.4, platforms: 0.3, spikes: 0.1, enemies: 8, chests: 2, coins: 20, mechanics: { signs: ['Bấm nhảy liên tục để bơi.'], springs: 1, lava: false, water: true, vault: false, lockedExit: false, teleporters: true, platforms: 3, ladders: false, crumble: false } } },
  ],
  topdown: [
    { id: 'rooms', icon: '🏰', name: 'Nhiều phòng', params: { width: 64, height: 40, style: 'rooms', roomSize: 'medium', enemies: 16, chests: 4, coins: 12 } },
    { id: 'maze', icon: '🌀', name: 'Mê cung', params: { width: 61, height: 41, style: 'maze', roomSize: 'small', enemies: 12, chests: 5, coins: 20 } },
    { id: 'arena', icon: '🏟', name: 'Đấu trường', params: { width: 44, height: 30, style: 'arena', roomSize: 'large', enemies: 18, chests: 2, coins: 8 } },
    { id: 'cave', icon: '🪨', name: 'Hang động', params: { width: 70, height: 44, style: 'cave', roomSize: 'medium', enemies: 16, chests: 3, coins: 14 } },
    { id: 'puzzle', icon: '🔐', name: 'Hầm cơ quan', params: { width: 64, height: 40, style: 'rooms', roomSize: 'medium', enemies: 12, chests: 3, coins: 10, mechanics: { signs: ['Cửa xuống tầng bị khoá - tìm chìa khoá!'], springs: 2, lava: true, water: true, vault: true, lockedExit: true, teleporters: true, platforms: 0, ladders: false, crumble: false } } },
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

/** Tạo bản đồ: genre 'platformer' | 'topdown', params theo MAP_PRESETS (hoặc do AI chọn), boss = có ô trùm.
 * Trả về { rows, props } - props là thông số của các ô cơ chế (biển báo, kênh công tắc...). */
export function proceduralMap(genre, params, boss = false) {
  const rows = genre === 'topdown' ? topdownMap(params, boss) : platformerMap(params, boss);
  return params.mechanics ? addMechanics(genre, rows, params.mechanics) : { rows, props: {} };
}

/** Đặt cơ chế vào bản đồ có sẵn: biển báo, bệ nhún, dung nham, nước, kho báu công tắc, cổng khoá, dịch chuyển, bục di chuyển, thang, gạch vỡ. */
export function addMechanics(genre, rows, m = {}) {
  const td = genre === 'topdown';
  const g = rows.map((r) => [...r]);
  const H = g.length;
  const W = g[0].length;
  const props = {};
  const at = (x, y) => g[y]?.[x];
  const find = (ch) => {
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (g[y][x] === ch) return [x, y];
    return null;
  };
  const [px, py] = find('P') ?? [2, 2];
  const [dx, dy] = find('D') ?? [W - 3, H - 3];
  // chỗ đứng trống: màn hình ngang cần đất / bục ngay dưới
  const spots = (x1 = 1, x2 = W - 2) => {
    const out = [];
    for (let y = 1; y < H - 1; y++) for (let x = Math.max(1, x1); x <= Math.min(W - 2, x2); x++) {
      if (at(x, y) !== '.') continue;
      if (!td && !'#='.includes(at(x, y + 1))) continue;
      if (Math.hypot(x - px, y - py) < 4 || Math.hypot(x - dx, y - dy) < 4) continue;
      out.push([x, y]);
    }
    return out;
  };
  const pick = (list) => list.splice(Math.floor(R() * list.length), 1)[0];
  const put = (x, y, ch, pr) => {
    g[y][x] = ch;
    if (pr) props[`${x},${y}`] = pr;
  };
  // biển báo: cái đầu gần điểm xuất phát
  (m.signs ?? []).slice(0, 4).forEach((text, i) => {
    const list = i === 0 ? spots(px - 6, px + 8) : spots(Math.floor((W * i) / 4), Math.floor((W * (i + 1)) / 4));
    const s = pick(list);
    if (s) put(s[0], s[1], 'N', { text: String(text).slice(0, 200) });
  });
  // dung nham: màn hình ngang thay hố gai; nhìn từ trên thành vũng
  if (m.lava) {
    if (!td) g.forEach((row, y) => row.forEach((ch, x) => ch === '^' && (g[y][x] = 'L')));
    else for (let n = 0; n < 3; n++) {
      const s = pick(spots());
      if (s) for (let yy = 0; yy < 2; yy++) for (let xx = 0; xx < 2; xx++) at(s[0] + xx, s[1] + yy) === '.' && put(s[0] + xx, s[1] + yy, 'L');
    }
  }
  // nước: một hồ nông
  if (m.water) {
    if (!td) {
      const x0 = Math.floor(W * (0.3 + R() * 0.3));
      for (let x = x0; x < Math.min(W - 6, x0 + 8); x++) {
        let y = 1;
        while (y < H - 1 && at(x, y + 1) !== '#') y++;
        for (let k = 0; k < 2; k++) if (at(x, y - k) === '.') put(x, y - k, '~');
      }
    } else for (let n = 0; n < 2; n++) {
      const s = pick(spots());
      if (s) for (let yy = 0; yy < 3; yy++) for (let xx = 0; xx < 3; xx++) at(s[0] + xx, s[1] + yy) === '.' && put(s[0] + xx, s[1] + yy, '~');
    }
  }
  // bệ nhún
  for (let n = 0; n < (m.springs | 0); n++) {
    const s = pick(spots().filter(([x, y]) => td || (at(x, y + 1) === '#' && [1, 2, 3, 4].every((k) => at(x, y - k) === '.'))));
    if (s) put(s[0], s[1], 'J');
  }
  // kho báu khoá bằng công tắc (kênh 1)
  if (m.vault) {
    const s = pick(spots(Math.floor(W * 0.4), W - 6).filter(([x, y]) => td || at(x, y + 1) === '#'));
    const sw = pick(spots(1, Math.floor(W * 0.5)));
    if (s && sw) {
      put(s[0], s[1], 'c');
      const ring = td ? [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]] : [[-1, 0], [1, 0], [-1, -1], [0, -1], [1, -1]];
      for (const [ox, oy] of ring) if (at(s[0] + ox, s[1] + oy) === '.') put(s[0] + ox, s[1] + oy, 'I', { ch: 1 });
      put(sw[0], sw[1], 's', { ch: 1 });
    }
  }
  // cổng khoá trước lối ra + chìa khoá ở nửa đầu bản đồ
  if (m.lockedExit) {
    const key = pick(spots(4, Math.floor(W * 0.6)));
    if (key) {
      put(key[0], key[1], 'K');
      if (td) {
        for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) if ((ox || oy) && at(dx + ox, dy + oy) === '.') put(dx + ox, dy + oy, 'G');
      } else {
        const x = Math.max(2, dx - 3);
        let floor = dy;
        while (floor < H - 1 && at(x, floor + 1) !== '#') floor++;
        for (let y = 1; y <= floor; y++) {
          if (y >= floor - 1) put(x, y, 'G');
          else if (at(x, y) !== '#') put(x, y, '#');
        }
      }
    }
  }
  // cặp cổng dịch chuyển (kênh 2): gần đầu và về phía cuối
  if (m.teleporters) {
    const a = pick(spots(1, Math.floor(W * 0.25)));
    const b = pick(spots(Math.floor(W * 0.6), W - 6));
    if (a && b) {
      put(a[0], a[1], 'T', { ch: 2 });
      put(b[0], b[1], 'T', { ch: 2 });
    }
  }
  if (!td) {
    // bục di chuyển ngang trên cao
    for (let n = 0; n < (m.platforms | 0); n++) {
      const s = pick(spots(8, W - 14));
      if (s && s[1] > 4 && [0, 1, 2, 3, 4, 5].every((k) => at(s[0] + k, s[1] - 3) === '.')) put(s[0], s[1] - 3, 'M', { dir: 'h', dist: 4, speed: 45 });
    }
    // thang lên các bục gỗ
    if (m.ladders) {
      let made = 0;
      for (let x = 6; x < W - 6 && made < 4; x += 3) {
        for (let y = 2; y < H - 3; y++) {
          if (at(x, y) !== '=' || at(x, y + 1) !== '.') continue;
          let yy = y + 1;
          while (yy < H - 1 && at(x, yy) === '.') yy++;
          if (at(x, yy) !== '#' || yy - y < 3) continue;
          for (let k = y; k < yy; k++) put(x, k, 'H');
          made++;
          x += 8;
          break;
        }
      }
    }
    // một vài đoạn bục gỗ thành gạch vỡ
    if (m.crumble) {
      let made = 0;
      for (let y = 2; y < H - 2 && made < 3; y++) for (let x = 2; x < W - 2 && made < 3; x++) {
        if (at(x, y) === '=' && at(x - 1, y) !== '=' && R() < 0.25) {
          for (let k = 0; at(x + k, y) === '='; k++) put(x + k, y, 'x');
          made++;
        }
      }
    }
  }
  return { rows: g.map((r) => r.join('')), props };
}
