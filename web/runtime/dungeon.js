// Tạo hầm ngục cho thể loại nhìn từ trên: tự động (rot.js, mã nguồn mở BSD-3) hoặc từ bản đồ vẽ tay.
// Không phụ thuộc Phaser - trình biên tập cũng dùng (nút "Tạo ngẫu nhiên để sửa").
import { project } from './project.js';
import { MECH_CHARS } from './mapmech.js';

export function generateDungeon(biomeIndex, seed) {
  const biome = project().biomes[biomeIndex];
  const W = 34 + biome.cols * 6;
  const H = 24 + biome.cols * 3;
  window.ROT.RNG.setSeed(seed);
  const digger = new window.ROT.Map.Digger(W, H, { roomWidth: [5, 11], roomHeight: [4, 8], corridorLength: [2, 7], dugPercentage: Math.min(0.55, 0.3 + biome.cols * 0.025) });
  const grid = Array.from({ length: H }, () => Array(W).fill('#'));
  digger.create((x, y, wall) => {
    if (!wall) grid[y][x] = '.';
  });
  const rooms = digger.getRooms().map((r) => ({
    x1: r.getLeft(), x2: r.getRight(), y1: r.getTop(), y2: r.getBottom(),
    cx: Math.floor((r.getLeft() + r.getRight()) / 2), cy: Math.floor((r.getTop() + r.getBottom()) / 2),
  }));
  const start = rooms[0];
  let exit = rooms[rooms.length - 1];
  let best = -1;
  for (const r of rooms) {
    const d = Math.hypot(r.cx - start.cx, r.cy - start.cy);
    if (d > best) {
      best = d;
      exit = r;
    }
  }
  return { grid, width: W, height: H, rooms, start, exit, biome };
}

/** Hầm ngục vẽ tay: '#' tường, mọi ký hiệu khác là sàn + vật thể (P xuất phát, D cửa, B trùm, e/b/a/f quái...). */
export function handDungeon(biome) {
  const rows = biome.map.rows;
  const H = rows.length;
  const W = rows[0].length;
  const grid = rows.map((r) => [...r].map((ch) => (ch === '#' ? '#' : '.')));
  const props = biome.map.props ?? {};
  const markers = [];
  const mech = [];
  rows.forEach((row, y) => [...row].forEach((ch, x) => {
    if (ch === '#' || ch === '.') return;
    if (MECH_CHARS.includes(ch)) mech.push({ ch, x, y, props: props[`${x},${y}`] ?? {} });
    else markers.push({ ch, x, y, props: props[`${x},${y}`] });
  }));
  const floors = [];
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) if (grid[y][x] === '.') floors.push({ x, y });
  const first = floors[0] ?? { x: 1, y: 1 };
  const p = markers.find((m) => m.ch === 'P') ?? first;
  const far = floors.reduce((best, f) => (Math.hypot(f.x - p.x, f.y - p.y) > Math.hypot(best.x - p.x, best.y - p.y) ? f : best), first);
  const d = markers.find((m) => m.ch === 'D') ?? far;
  const b = markers.find((m) => m.ch === 'B') ?? d;
  const box = (c, r) => ({ cx: c.x, cy: c.y, x1: c.x - r, x2: c.x + r, y1: c.y - r, y2: c.y + r });
  return { grid, width: W, height: H, rooms: [], start: { ...box(p, 1), y1: p.y }, exit: box(b, 5), door: { cx: d.x, cy: d.y }, bossAt: b, markers, mech, hand: true, biome };
}

