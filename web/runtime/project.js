// Dự án game đang chạy. Trình biên tập gửi dự án vào (chơi thử), bản xuất đọc từ game.json.
import { TEMPLATES } from './defaults.js';
import { LIBRARY_BY_ID } from './library.js';
import { THEMES } from './themes.js';

let current = structuredClone(TEMPLATES.platformer);

export const project = () => current;

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);

/** Bổ sung phần thiếu từ dự án mặc định để dự án cũ / sửa tay vẫn chạy được. */
export function normalizeProject(input) {
  const p = isObj(input) ? structuredClone(input) : {};
  const genre = TEMPLATES[p.genre] ? p.genre : 'platformer';
  const d = structuredClone(TEMPLATES[genre]);
  p.genre = genre;
  const out = {
    ...d,
    ...p,
    hero: { ...d.hero, ...(isObj(p.hero) ? p.hero : {}) },
    weapons: isObj(p.weapons) && Object.keys(p.weapons).length ? p.weapons : d.weapons,
    skills: isObj(p.skills) && Object.keys(p.skills).length ? p.skills : d.skills,
    enemies: isObj(p.enemies) && Object.keys(p.enemies).length ? p.enemies : d.enemies,
    biomes: Array.isArray(p.biomes) && p.biomes.length ? p.biomes : d.biomes,
    rooms: Array.isArray(p.rooms) && p.rooms.length ? p.rooms : d.rooms,
    upgrades: Array.isArray(p.upgrades) ? p.upgrades : d.upgrades,
    assets: isObj(p.assets) ? p.assets : {},
  };
  // tài nguyên nhập từ ngoài (hình / âm thanh, dạng data URL); bỏ chỗ trỏ tới tài nguyên đã xoá
  for (const [id, a] of Object.entries(out.assets)) {
    if (!isObj(a) || typeof a.src !== 'string' || !['image', 'sound'].includes(a.kind)) delete out.assets[id];
  }
  const imageOk = (id) => out.assets[id]?.kind === 'image' || Boolean(String(id).startsWith('lib:') && LIBRARY_BY_ID[id.slice(4)]);
  if (out.hero.asset && !imageOk(out.hero.asset)) out.hero.asset = null;
  for (const e of Object.values(out.enemies)) if (e.asset && !imageOk(e.asset)) e.asset = null;
  for (const biome of out.biomes) {
    biome.id ??= `biome-${Math.random().toString(36).slice(2, 7)}`;
    biome.tint ??= { hue: 0, sat: 1, bright: 1 };
    if (!THEMES[biome.theme]) biome.theme = 'dungeon';
    biome.enemies = isObj(biome.enemies) ? Object.fromEntries(Object.entries(biome.enemies).filter(([id]) => out.enemies[id])) : {};
    biome.cols = Math.max(3, Math.min(12, Math.round(biome.cols ?? 6)));
    biome.density ??= 0.6;
    biome.scale ??= 1;
    biome.music ??= { root: 45, mode: 'minor' };
    if (biome.boss && !out.enemies[biome.boss]) biome.boss = null;
  }
  for (const room of out.rooms) {
    room.grid = (room.grid ?? []).slice(0, 14).map((row) => String(row).padEnd(24, '.').slice(0, 24));
    while (room.grid.length < 14) room.grid.push('#'.repeat(24));
  }
  if (!out.weapons[out.hero.startWeapon]) out.hero.startWeapon = Object.keys(out.weapons)[0];
  if (!out.skills[out.hero.startSkill]) out.hero.startSkill = Object.keys(out.skills)[0];
  return out;
}

export function setProject(p) {
  current = normalizeProject(p);
  return current;
}
