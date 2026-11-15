// Dự án game đang chạy. Trình biên tập gửi dự án vào (chơi thử), bản xuất đọc từ game.json.
import { TEMPLATES } from './defaults.js';
import { CUSTOM_TILES, MAP_CHARS, cleanProps } from './mapmech.js';
import { LIBRARY_BY_ID } from './library.js';
import { THEMES } from './themes.js';
import { GOALS, RULE_DEFAULTS, TRIGGER_ACTIONS, TRIGGER_EVENTS } from './rules.js';

let current = structuredClone(TEMPLATES.platformer);

export const project = () => current;

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);

/** Bàn phím kỹ năng mặc định của nhân vật. */
export const SLOT_DEFAULTS = { J: 'attack', K: 'skill', L: 'roll', U: '', I: '', O: '' };
/** Phím → hành động của bộ nhận phím. */
export const SLOT_ACTION = { J: 'attack', K: 'skill', L: 'roll', U: 's4', I: 's5', O: 's6' };
/** Đường dẫn file hợp lệ của Xưởng mã. */
export const CODE_PATH = /^(core\.js|hero\.js|(game|biome|enemy|skill|tile|fx)\/[^/\\\s]{1,48}\.js)$/;
/** Mã tự viết: { files: { 'game/main.js': { code, on } }, tiles: { '1': { name, color, solid, label } } }. */
function normalizeCode(c) {
  const files = {};
  for (const [path, f] of Object.entries(isObj(c?.files) ? c.files : {})) {
    if (!CODE_PATH.test(path) || !isObj(f) || typeof f.code !== 'string') continue;
    files[path] = { code: f.code.slice(0, 100_000), on: f.on !== false };
  }
  const tiles = {};
  for (const [ch, t] of Object.entries(isObj(c?.tiles) ? c.tiles : {})) {
    if (!CUSTOM_TILES.includes(ch) || !isObj(t)) continue;
    tiles[ch] = { name: String(t.name ?? `Ô ${ch}`).slice(0, 40), color: /^#[0-9a-f]{6}$/i.test(t.color) ? t.color : '#8affc1', solid: Boolean(t.solid), label: String(t.label ?? '').slice(0, 40) };
  }
  return { files, tiles };
}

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
  out.code = normalizeCode(p.code);
  // bàn phím kỹ năng: J K L U I O → 'attack' | 'roll' | 'skill' (kỹ năng phím K hiện tại) | 'skill:<mã>' | 'ability:<mã>' | ''
  const slots = isObj(out.hero.slots) ? out.hero.slots : {};
  out.hero.slots = Object.fromEntries(Object.entries(SLOT_DEFAULTS).map(([k, d]) => [k, typeof slots[k] === 'string' && /^(attack|roll|skill|(skill|ability):[\w-]{1,48}|)$/.test(slots[k]) ? slots[k] : d]));
  out.hero.combos = (Array.isArray(out.hero.combos) ? out.hero.combos : []).filter((c) => isObj(c) && Array.isArray(c.keys) && typeof c.ability === 'string').slice(0, 20)
    .map((c) => ({ keys: [...new Set(c.keys.filter((k) => SLOT_DEFAULTS[k] !== undefined))].slice(0, 3), ability: c.ability.slice(0, 48), name: String(c.name ?? '').slice(0, 40) })).filter((c) => c.keys.length >= 2);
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
    // bản đồ vẽ tay: các hàng cùng độ dài, kích thước hợp lệ
    if (isObj(biome.map) && Array.isArray(biome.map.rows) && biome.map.rows.length) {
      const ok = new Set(MAP_CHARS);
      const rows = biome.map.rows.slice(0, 120).map((r) => [...String(r)].map((ch) => (ok.has(ch) ? ch : '.')).join(''));
      const w = Math.max(8, Math.min(240, Math.max(...rows.map((r) => r.length))));
      const props = biome.map.props;
      biome.map = { rows: rows.map((r) => r.padEnd(w, '.').slice(0, w)) };
      const cleaned = cleanProps(biome.map.rows, props);
      if (Object.keys(cleaned).length) biome.map.props = cleaned;
      if (biome.map.rows.length < 8) biome.map.rows.push(...Array(8 - biome.map.rows.length).fill('#'.repeat(w)));
    } else delete biome.map;
    biome.useMap = Boolean(biome.useMap && biome.map);
    if (!['platformer', 'topdown'].includes(biome.genre) || biome.genre === out.genre) delete biome.genre; // kiểu bản đồ riêng của vùng (khác thể loại game)
    biome.skillsOff = Array.isArray(biome.skillsOff) ? biome.skillsOff.filter((k) => SLOT_DEFAULTS[k] !== undefined) : [];
    biome.combosOff = Boolean(biome.combosOff);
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
  // chiến dịch chinh phục + lên cấp
  const biomeIds = new Set(out.biomes.map((b) => b.id));
  const lines = (v) => (Array.isArray(v) ? v.filter((l) => isObj(l) && l.text).map((l) => ({ speaker: String(l.speaker ?? ''), text: String(l.text) })) : []);
  const c = isObj(p.campaign) ? p.campaign : {};
  out.campaign = {
    enabled: Boolean(c.enabled),
    title: c.title ?? '',
    intro: c.intro ?? '',
    chapters: (Array.isArray(c.chapters) ? c.chapters : []).filter(isObj).map((ch, ci) => ({
      id: ch.id ?? `chuong-${ci + 1}`,
      name: ch.name ?? `Chương ${ci + 1}`,
      stages: (Array.isArray(ch.stages) ? ch.stages : []).filter(isObj).map((st, si) => ({
        ...st,
        id: st.id ?? `man-${ci + 1}-${si + 1}`,
        name: st.name ?? `Màn ${si + 1}`,
        biome: biomeIds.has(st.biome) ? st.biome : out.biomes[0].id,
        objective: isObj(st.objective) && ['exit', 'kills', 'boss', 'survive', 'collect', 'timeattack'].includes(st.objective.type) ? st.objective : { type: 'exit' },
        par: Number(st.par) > 0 ? Number(st.par) : 180,
        reward: { ash: Math.max(0, Number(st.reward?.ash) || 0) },
        before: lines(st.before),
        after: lines(st.after),
      })),
    })),
  };
  // luật chơi sáng tạo
  const r = isObj(p.rules) ? p.rules : {};
  out.rules = {
    ...RULE_DEFAULTS,
    ...r,
    goal: Object.keys(GOALS).includes(r.goal) && r.goal !== 'boss' ? r.goal : 'exit',
    triggers: (Array.isArray(r.triggers) ? r.triggers : []).filter((t) => isObj(t) && TRIGGER_EVENTS[t.when] && TRIGGER_ACTIONS[t.do]).slice(0, 30),
  };
  // bản quyền: hiện góc màn hình game + màn hình chính, ghi vào bản xuất (LICENSE.txt, index.html)
  const cr = isObj(p.copyright) ? p.copyright : {};
  out.copyright = {
    owner: String(cr.owner ?? '').slice(0, 60),
    year: Number.isInteger(Number(cr.year)) && Number(cr.year) > 1900 && Number(cr.year) < 3000 ? Number(cr.year) : new Date().getFullYear(),
    text: String(cr.text ?? '').slice(0, 120),
    mark: ['corner', 'title', 'both', 'none'].includes(cr.mark) ? cr.mark : 'both',
  };
  out.leveling = { enabled: false, hpPerLevel: 8, dmgPerLevel: 0.05, maxLevel: 20, ...(isObj(p.leveling) ? p.leveling : {}) };
  if (!out.weapons[out.hero.startWeapon]) out.hero.startWeapon = Object.keys(out.weapons)[0];
  if (!out.skills[out.hero.startSkill]) out.hero.startSkill = Object.keys(out.skills)[0];
  return out;
}

/** Kiểu bản đồ của vùng thứ i: riêng của vùng (biome.genre) hoặc theo thể loại game. */
export const biomeGenre = (p, i) => (['platformer', 'topdown'].includes(p?.biomes?.[i]?.genre) ? p.biomes[i].genre : p?.genre === 'topdown' ? 'topdown' : 'platformer');

/** Dòng bản quyền của game: chữ tự đặt, hoặc "© năm tác giả. Bảo lưu mọi quyền." */
export function copyrightLine(p = current) {
  const c = p.copyright ?? {};
  return c.text?.trim() || `© ${c.year ?? new Date().getFullYear()} ${c.owner?.trim() || p.name}. Bảo lưu mọi quyền.`;
}

export function setProject(p) {
  current = normalizeProject(p);
  return current;
}
