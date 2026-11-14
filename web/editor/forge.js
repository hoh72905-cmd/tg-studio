// Xưởng kỹ năng - hộp đồ nghề: dụng cụ rời (bắn, nổ, tia, sét, lướt, choáng, đốt, hồi máu, chờ, lặp, nếu...) lắp ghép
// và lồng vào nhau tự do thành kỹ năng / cơ chế mới cho nhân vật, kẻ địch, môi trường. Mẫu chỉ là "đồ đóng sẵn" để tham khảo.
// AI gợi ý danh sách kỹ năng, trộn kỹ năng; mỗi kỹ năng xem / chuyển được thành mã ở Xưởng mã.
import { askAI, aiReady } from './ai.js';
import { apiForAI } from './code-api.js';
import { animCanvas, assetInfo, imageAssets } from './assets.js';
import { setSelection } from './selection.js';
import { field, h, selectFirstSlot, slotKeys, slotsOk } from './ui.js';
import {
  FX_KINDS, OWNERS, SKILL_SOUNDS, SPRITES, STICKERS, TOOLS, TOOL_GROUPS, TRIGGERS, TRIGGER_PARAMS,
  abilityDamage, cleanAbility, compileAbility, eachTool, mixAbilities, newAbility, newTool,
} from '../runtime/abilities.js';
import { initAudio, setVolumes, sfx } from '../runtime/audio.js';
import { LIBRARY } from '../runtime/library.js';
import { TEMPLATES } from '../runtime/defaults.js';

const state = { id: null, slot: '', mix: new Set(), prompt: '', aiBusy: false, aiMsg: '', aiList: [] };
const uid = () => Math.random().toString(36).slice(2, 8);
/** File mã nhận kỹ năng khi "chuyển thành mã". */
const ejectPath = (code, id) => (code.kind === 'skill' ? code.path : code.kind === 'enemy' ? `enemy/${code.id}.js` : code.kind === 'tile' ? `tile/${code.id}.js` : `game/forge-${id}.js`);
/** Thông số ít dùng của "Bắn đạn": gom vào mục "thêm thông số". */
/** Thông số ít dùng của từng dụng cụ: gom vào mục "thêm thông số" cho gọn. */
const ADVANCED = {
  shoot: [new Set(['speed', 'range', 'pierce', 'homing', 'gravity', 'size', 'trail', 'flyEvery']), 'tốc độ, tầm, xuyên, đuổi mục tiêu, vòng cung, cỡ, vệt hạt, nhịp GĐ1'],
  sticker: [new Set(['blend', 'alpha', 'fade', 'dir', 'ox', 'oy']), 'kiểu sáng, độ đậm, mờ dần, xoay theo hướng, lệch'],
  orbit: [new Set(['size', 'trail']), 'cỡ, vệt hạt'],
};

// ---------------------------------------------------------------- đồ đóng sẵn (mẫu) - ghép từ chính các dụng cụ
const T = newTool;
export const PRESETS = [
  ['🔥 Chưởng lửa', newAbility('hero', { name: 'Chưởng Lửa', desc: 'GĐ1 bay kéo lửa · GĐ2 trúng thì đốt · GĐ3 nổ và để lại ấn lửa.', cooldown: 1.5, actions: [T('sound', { name: 'fire' }), T('sticker', { sprite: 'st:flash', color: '#ffb060', size: 1.2, duration: 0.2, anim: 'shrink' }), T('shoot', { sprite: 'fireball', color: '#ff7a3d', size: 1.4, damage: 18, speed: 300, trail: '', fly: [T('fx', { kind: 'fire', count: 3 })], hit: [T('burn', { dps: 6, sec: 3 }), T('sticker', { sprite: 'st:burst', color: '#ffb060', duration: 0.3 })], end: [T('area', { radius: 34, damage: 8, color: '#ff9a3d' }), T('shake', { power: 0.006 }), T('sticker', { sprite: 'st:rune', color: '#ff7a3d', size: 1.6, duration: 1.5, anim: 'spin' }), T('fx', { kind: 'smoke', count: 10 })] })] })],
  ['🌀 Hư không trảm', newAbility('hero', { name: 'Hư Không Trảm', desc: 'Kiếm khí tím để lại tàn ảnh khi bay, trúng thì chém chữ thập, tan thành bóng tối.', icon: 'knives', cooldown: 2, actions: [T('sound', { name: 'whoosh' }), T('shoot', { pattern: 'wave', sprite: 'st:slash', color: '#b07aff', size: 1.6, damage: 20, speed: 360, trail: '', flyEvery: 0.05, fly: [T('sticker', { sprite: 'st:slash', color: '#7a4aff', size: 1.4, duration: 0.25, anim: 'none', dir: 'yes' })], hit: [T('sticker', { sprite: 'st:cross', color: '#e0c0ff', size: 1.2, duration: 0.3 }), T('fx', { kind: 'shadow', count: 8 }), T('slow', { pct: 40, sec: 1.5 })], end: [T('sticker', { sprite: 'st:puff', color: '#2a1640', blend: 'normal', size: 2, duration: 0.8 }), T('fx', { kind: 'shadow', count: 14 })] })] })],
  ['🔢 Đòn thứ ba bùng nổ', newAbility('hero', { name: 'Tam Liên Bộc', desc: 'Mỗi lần chém có tỉ lệ bắn tên; cứ lần thứ 3 thì gọi thêm kỹ năng khác (ghép kỹ năng bằng biến đếm).', trigger: { type: 'attack', chance: 100 }, cooldown: 0.3, actions: [T('setvar', { name: 'tamlien', op: 'add', value: 1 }), T('cond', { test: 'varAtLeast', name: 'tamlien', value: 3, do: [T('setvar', { name: 'tamlien', op: 'set', value: 0 }), T('area', { radius: 44, damage: 16, color: '#ffe066' }), T('sticker', { sprite: 'st:star', color: '#ffe066', size: 2, duration: 0.4 }), T('say', { text: 'Bùng!' })], else: [T('shoot', { sprite: 'arrow', color: '#ffe08a', damage: 6, trail: '' })] })] })],
  ['🌙 Kiếm khí', newAbility('hero', { name: 'Kiếm Khí', desc: 'Chém ra luồng kiếm khí xuyên mọi kẻ địch.', icon: 'knives', cooldown: 1.8, actions: [T('sound', { name: 'whoosh' }), T('shoot', { pattern: 'wave', sprite: 'orb', color: '#bfe6ff', size: 1.3, damage: 22, speed: 380, trail: 'magic', hit: [T('knock', { power: 140 }), T('fx', { kind: 'sparks', count: 8 })] })] })],
  ['🌩 Sét dây chuyền', newAbility('hero', { name: 'Lôi Điện', desc: 'Sét nảy qua 4 kẻ địch, làm choáng.', cooldown: 2.5, actions: [T('sound', { name: 'zap' }), T('flash', { color: '#dff4ff' }), T('chain', { count: 4, damage: 16, hit: [T('stun', { sec: 0.5 })] })] })],
  ['❄ Băng phong', newAbility('hero', { name: 'Băng Phong', desc: 'Vòng băng toả ra làm chậm, rồi dựng tường băng.', cooldown: 4, actions: [T('sound', { name: 'ice' }), T('shoot', { pattern: 'ring', count: 12, sprite: 'orb', color: '#9fd8ff', damage: 10, speed: 200, trail: 'magic', hit: [T('slow', { pct: 60, sec: 2.5 })] }), T('wall', { length: 3, duration: 3, color: '#9fd8ff' })] })],
  ['☄ Mưa thiên thạch', newAbility('hero', { name: 'Thiên Thạch', desc: 'Thiên thạch rơi quanh kẻ địch gần nhất, mỗi viên nổ khi chạm đất.', icon: 'bomb', cooldown: 4, actions: [T('sound', { name: 'charge' }), T('shoot', { pattern: 'rain', count: 6, sprite: 'fireball', color: '#ff9a3d', size: 1.3, damage: 14, speed: 300, end: [T('area', { radius: 26, damage: 8 }), T('fx', { kind: 'embers', count: 10 })] })] })],
  ['💨 Ảnh tốc', newAbility('hero', { name: 'Ảnh Tốc', desc: 'Lướt xuyên kẻ địch rồi chém ngược lại.', icon: 'knives', cooldown: 1.5, actions: [T('sound', { name: 'whoosh' }), T('dash', { distance: 130, damage: 14, hit: [T('knock', { power: 100 })] }), T('wait', { sec: 0.3 }), T('turn', { mode: 'by', deg: 180 }), T('shoot', { pattern: 'wave', count: 1, sprite: 'orb', color: '#ffffff', damage: 12, range: 120 })] })],
  ['🪐 Hộ thể hoả cầu', newAbility('hero', { name: 'Hộ Thể Hoả Cầu', desc: '3 quả cầu lửa xoay quanh trong 6 giây.', cooldown: 7, actions: [T('sound', { name: 'fire' }), T('orbit', { sprite: 'fireball', color: '#ff7a3d', count: 3, radius: 30, duration: 6, damage: 9, trail: 'embers' })] })],
  ['✨ Thánh quang', newAbility('hero', { name: 'Thánh Quang', desc: 'Máu thấp thì hồi nhiều + bất tử, không thì tăng tốc.', cooldown: 8, actions: [T('sound', { name: 'heal' }), T('flash', { color: '#fff4c0' }), T('cond', { test: 'hpBelow', value: 40, do: [T('heal', { amount: 30 }), T('shield', { sec: 2 })], else: [T('haste', { pct: 50, sec: 3 }), T('heal', { amount: 8 })] })] })],
  ['🔁 Liên hoàn tiễn', newAbility('hero', { name: 'Liên Hoàn Tiễn', desc: 'Bắn 5 loạt tên đuổi mục tiêu.', cooldown: 3, actions: [T('repeat', { times: 5, every: 0.15, do: [T('sound', { name: 'arrow' }), T('shoot', { sprite: 'arrow', color: '#ffe08a', damage: 7, homing: 4, trail: '' })] })] })],
  ['🧪 Quái phun độc', newAbility('enemy', { name: 'Phun Độc', desc: 'Phun 3 giọt độc, chạm đất để lại vũng độc.', trigger: { type: 'timer', every: 4, range: 200 }, actions: [T('sound', { name: 'shoot' }), T('shoot', { pattern: 'fan', count: 3, spread: 30, sprite: 'orb', color: '#7dff6a', damage: 6, speed: 180, gravity: 300, trail: 'magic', end: [T('hazard', { radius: 22, dps: 6, duration: 3, color: '#7dff6a' })] })] })],
  ['👥 Trùm triệu hồi', newAbility('enemy', { name: 'Gọi Bầy', desc: 'Nổi giận khi còn nửa máu: gọi đồng bọn và nổ vòng.', trigger: { type: 'rage' }, actions: [T('sound', { name: 'roar' }), T('summon', { count: 3 }), T('area', { radius: 70, damage: 14, delay: 0.6, color: '#ff4a4a' }), T('shake', { power: 0.01 })] })],
  ['🌋 Mưa đá lửa (môi trường)', newAbility('env', { name: 'Mưa Đá Lửa', desc: 'Mỗi 8 giây đá lửa rơi quanh người chơi.', trigger: { type: 'timer', every: 8 }, actions: [T('sound', { name: 'charge' }), T('shoot', { pattern: 'rain', count: 5, sprite: 'fireball', color: '#ff7a3d', damage: 12, speed: 220, end: [T('fx', { kind: 'embers', count: 8 })] })] })],
  ['⚡ Ô bẫy điện (môi trường)', newAbility('env', { name: 'Bẫy Điện', desc: 'Chạm ô cơ chế tự tạo: sét đánh, làm chậm.', cooldown: 1.5, trigger: { type: 'touch' }, actions: [T('sound', { name: 'zap' }), T('flash', { color: '#dff4ff' }), T('area', { radius: 30, damage: 10, color: '#bfe6ff', hit: [T('slow', { pct: 50, sec: 1.5 })] })] })],
];

/** Kỹ năng phím K của nhân vật: mục trong project.skills (kiểu "viết bằng mã") để chọn làm kỹ năng ban đầu, rơi từ rương... */
export function syncForgeSkills(p) {
  for (const [id, a] of Object.entries(p.abilities ?? {})) {
    const key = a.owner !== 'env' && a.users?.hero && a.trigger?.type === 'key' && a.on !== false && !a.ejected;
    const shot = [];
    for (const x of a.actions ?? []) if (x.color) shot.push(x.color);
    if (key) p.skills[id] = { ...(p.skills[id] ?? {}), kind: 'code', forge: true, icon: a.icon ?? 'bow', name: a.name, desc: a.desc || 'Kỹ năng tạo ở Xưởng kỹ năng.', cooldown: a.cooldown, damage: abilityDamage(a), color: shot[0] ?? '#7ae0ff' };
    else if (p.skills[id]?.forge && !a.ejected) delete p.skills[id];
  }
  for (const [id, s] of Object.entries(p.skills)) if (s.forge && !p.abilities?.[id]) delete p.skills[id];
  if (!p.skills[p.hero.startSkill]) p.hero.startSkill = Object.keys(p.skills)[0];
}

/**
 * Sàn thử kỹ năng: sân phẳng, hình nộm (không đánh, rất trâu), nhân vật bất tử, tự tung chiêu đều đặn (runtime runLab).
 * Kỹ năng của kẻ địch: kẻ địch đó đứng ở sân và tung chiêu vào nhân vật; môi trường: chạy theo kích hoạt của nó.
 */
/** Đổi kiểu hành vi kẻ địch giữa hai kiểu bản đồ (để thử kỹ năng ở kiểu bản đồ kia). */
const ARCH_MAP = { shambler: 'td-chaser', archer: 'td-shooter', brute: 'td-tank', bat: 'td-chaser', warden: 'td-boss', 'td-chaser': 'shambler', 'td-shooter': 'archer', 'td-tank': 'brute', 'td-boss': 'warden' };
export function labProject(p, id, { dummies = 3, every = 1.6, auto = true, view = null } = {}) {
  const a = p.abilities?.[id];
  if (!a) return null;
  const t = structuredClone(p);
  t.campaign.enabled = false;
  // xem ở kiểu bản đồ khác (màn hình ngang ↔ đi tự do): đổi thể loại, đổi kiểu hành vi kẻ địch cho hợp
  if (view && view !== t.genre) {
    t.genre = view;
    for (const e of Object.values(t.enemies)) if (ARCH_MAP[e.archetype]) e.archetype = ARCH_MAP[e.archetype];
    const tpl = TEMPLATES[view];
    t.biomes = [{ ...structuredClone(tpl.biomes[0]), id: t.biomes[0].id, name: t.biomes[0].name }];
    if (view === 'topdown') delete t.hero.asset;
  }
  const td = t.genre === 'topdown';
  const roleBoss = (e) => ['warden', 'td-boss'].includes(e.archetype);
  const base = Object.values(t.enemies).find((e) => !roleBoss(e) && !['bat', 'archer', 'td-shooter'].includes(e.archetype)) ?? Object.values(t.enemies)[0];
  t.enemies.__dummy = { ...structuredClone(base), name: 'Hình nộm', hp: 3000, damage: 0, speed: 0, aggro: 0, gold: [0, 0], ash: 0 };
  const users = a.users ?? {};
  const casters = a.owner !== 'env' ? (users.enemies ?? []).filter((e) => t.enemies[e]) : [];
  for (const e of casters) t.enemies[e] = { ...t.enemies[e], hp: Math.max(t.enemies[e].hp, 2000) };
  const W = 44;
  const H = td ? 17 : 17; // cao bằng khung hình (270px)
  const g = Array.from({ length: H }, (_, y) => Array.from({ length: W }, (_, x) => (x === 0 || y === 0 || x === W - 1 || y === H - 1 || (!td && y >= H - 2) ? '#' : '.')));
  const floor = td ? Math.floor(H / 2) : H - 3;
  const props = {};
  g[floor][4] = 'P';
  g[floor][W - 3] = 'D';
  const kinds = casters.length && !users.hero ? casters : ['__dummy'];
  for (let i = 0; i < Math.max(1, Math.min(6, dummies)); i++) {
    const x = 16 + i * 6;
    g[floor][x] = 'e';
    props[`${x},${floor}`] = { kind: kinds[i % kinds.length] };
  }
  if (a.owner === 'env' && a.tile) g[floor][10] = a.tile;
  t.biomes = [{ ...t.biomes[0], map: { rows: g.map((r) => r.join('')), props }, useMap: true, boss: null, enemies: { [kinds[0]]: 1 }, density: 0.3 }];
  t.hero.hp = Math.max(t.hero.hp, 3000);
  if (users.hero && a.trigger?.type === 'key' && t.skills[id]) t.hero.startSkill = id;
  t.meta = { ...t.meta, lab: { ability: id, trigger: a.owner !== 'env' && users.hero ? a.trigger?.type : null, every, auto } };
  return t;
}

/** Nút "▶ Thử phần này" / khung xem song song ở Xưởng kỹ năng: sàn thử kỹ năng của kỹ năng đang chọn. */
export function forgeTestTarget(p) {
  const a = p.abilities?.[state.id];
  if (!a) return null;
  return { label: `Thử kỹ năng "${a.name}"`, build: () => labProject(p, state.id), note: `🧪 Sàn thử: đang thử "${a.name}" - nhân vật tự tung chiêu vào hình nộm. ` };
}
export const currentAbility = () => state.id;

/** Tạo một hình trống (4 khung 32×32) trong tài nguyên để vẽ ở Xưởng vẽ. Trả về mã hình. */
export function newDrawing(project, name) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 32;
  const id = `ve-${uid()}`;
  project.assets ??= {};
  project.assets[id] = { kind: 'image', name: String(name).slice(0, 40), src: c.toDataURL('image/png'), w: 128, h: 32, frameW: 32, frameH: 32, frames: 4, start: 0, fps: 10, size: 0, facesLeft: false, drawn: true };
  return id;
}
const SLOT_KEYS = ['J', 'K', 'L', 'U', 'I', 'O'];
const SLOT_DEF = { J: 'attack', K: 'skill', L: 'roll', U: '', I: '', O: '' };
/**
 * Ô "⌨ Bàn phím kỹ năng" (trang nhân vật chính): gắn kỹ năng cho từng nút J K L U I O và tổ hợp 2-3 phím.
 * Kỹ năng gắn vào nút / tổ hợp tự được gán cho nhân vật chính.
 */
export function skillKeysBox(project, changed) {
  const hero = project.hero;
  hero.slots = { ...SLOT_DEF, ...(hero.slots ?? {}) };
  hero.combos ??= [];
  const box = h('section', { class: 'card keys-box', id: 'skill-keys' });
  const ensureHero = (id) => {
    const a = project.abilities?.[id];
    if (a && !a.users?.hero) {
      a.users = { ...(a.users ?? { enemies: [] }), hero: true };
      project.abilities[id] = cleanAbility(a);
    }
    syncForgeSkills(project);
  };
  const newFor = (label) => {
    project.abilities ??= {};
    const id = `kn-${uid()}`;
    project.abilities[id] = cleanAbility(newAbility('hero', { name: label, actions: [newTool('pose'), newTool('sound', { name: 'magic' }), newTool('sticker', { sprite: 'st:flash', duration: 0.3 })] }));
    return id;
  };
  const draw = () => {
    const opts = { attack: '⚔ Chém (vũ khí)', roll: '⟳ Lăn né', skill: '✨ Kỹ năng phím K hiện tại', '': '(trống)' };
    for (const [id, sk] of Object.entries(project.skills)) opts[`skill:${id}`] = `🏹 ${sk.name}`;
    for (const [id, a] of Object.entries(project.abilities ?? {})) if (a.owner !== 'env') opts[`ability:${id}`] = `⚗ ${a.name}`;
    const abilityOpts = Object.fromEntries(Object.entries(project.abilities ?? {}).filter(([, a]) => a.owner !== 'env').map(([id, a]) => [id, a.name]));
    box.replaceChildren(
      h('h3', {}, '⌨ Bàn phím kỹ năng'),
      h('p', { class: 'muted small' }, 'Mỗi nút một kỹ năng (đến 6 nút: J K L U I O). Kỹ năng chưa có? Bấm "＋ Mới" để tạo ở Xưởng kỹ năng (AI giúp viết cả kỹ năng hoàn toàn mới).'),
      h('div', { class: 'keys-grid' }, ...SLOT_KEYS.map((k) => h('div', { class: 'key-row', 'data-slot-key': k },
        h('kbd', {}, k),
        (() => { const s = h('select', { 'data-slot-select': k }, ...Object.entries(opts).map(([v, l]) => h('option', { value: v }, l))); s.value = hero.slots[k] ?? ''; s.addEventListener('change', () => { hero.slots[k] = s.value; if (s.value.startsWith('ability:')) ensureHero(s.value.slice(8)); changed('hero'); draw(); }); return s; })(),
        h('button', { type: 'button', class: 'btn small', 'data-slot-new': k, title: `Tạo kỹ năng mới cho nút ${k}`, onclick: () => { const id = newFor(`Kỹ năng nút ${k}`); hero.slots[k] = `ability:${id}`; ensureHero(id); changed('hero'); openForge(id); } }, '＋ Mới'),
        hero.slots[k]?.startsWith('ability:') ? h('button', { type: 'button', class: 'btn small', title: 'Sửa kỹ năng này', onclick: () => openForge(hero.slots[k].slice(8)) }, '✏') : null))),
      h('h4', {}, '🔀 Tổ hợp phím (bấm cùng lúc 2-3 nút)'),
      h('p', { class: 'muted small' }, 'Giữ một nút rồi bấm nút kia (vd giữ J bấm K) để ra chiêu tổ hợp - kỹ năng tự thiết kế hoặc chọn từ kho.'),
      ...hero.combos.map((cb, i) => h('div', { class: 'combo-row', 'data-combo': i },
        ...SLOT_KEYS.map((k) => h('button', { type: 'button', class: `chip small${cb.keys.includes(k) ? ' active' : ''}`, onclick: () => {
          cb.keys = cb.keys.includes(k) ? cb.keys.filter((x) => x !== k) : cb.keys.length < 3 ? [...cb.keys, k] : cb.keys;
          changed('hero');
          draw();
        } }, k)),
        h('span', { class: 'muted' }, '→'),
        (() => { const s = h('select', {}, h('option', { value: '' }, '(chọn kỹ năng)'), ...Object.entries(abilityOpts).map(([v, l]) => h('option', { value: v }, l))); s.value = cb.ability; s.addEventListener('change', () => { cb.ability = s.value; ensureHero(s.value); changed('hero'); }); return s; })(),
        cb.ability ? h('button', { type: 'button', class: 'btn small', onclick: () => openForge(cb.ability) }, '✏') : null,
        h('button', { type: 'button', class: 'btn small danger', onclick: () => { hero.combos.splice(i, 1); changed('hero'); draw(); } }, '✕'),
        cb.keys.length < 2 ? h('span', { class: 'warn small' }, 'chọn ít nhất 2 nút') : null)),
      h('div', { class: 'row' },
        h('button', { type: 'button', class: 'btn small', id: 'combo-add', onclick: () => { hero.combos.push({ keys: ['J', 'K'], ability: Object.keys(abilityOpts)[0] ?? '', name: '' }); changed('hero'); draw(); } }, '＋ Thêm tổ hợp phím'),
        h('button', { type: 'button', class: 'btn small', id: 'combo-new', onclick: () => { const id = newFor('Chiêu tổ hợp'); hero.combos.push({ keys: ['J', 'K'], ability: id, name: '' }); ensureHero(id); changed('hero'); openForge(id); } }, '＋ Tạo chiêu tổ hợp mới')));
  };
  draw();
  return box;
}

// ---------------------------------------------------------------- 📚 kho kỹ năng dùng chung mọi game (lưu trong trình duyệt)
const LIB_KEY = 'tg-web.skillLib';
export function skillLibrary() {
  try {
    return JSON.parse(localStorage.getItem(LIB_KEY) ?? '{}') ?? {};
  } catch {
    return {};
  }
}
const saveLib = (lib) => {
  try {
    localStorage.setItem(LIB_KEY, JSON.stringify(lib));
    return true;
  } catch {
    alert('Kho kỹ năng đầy (bộ nhớ trình duyệt) - xoá bớt kỹ năng trong kho.');
    return false;
  }
};
/** Hình tự vẽ / nhập mà kỹ năng dùng (để mang theo khi lưu vào kho). */
function abilityAssets(project, a) {
  const out = {};
  eachTool(a.actions, (x) => {
    for (const p of TOOLS[x.t]?.params ?? []) if (p[2] === 'sprite' && project.assets?.[x[p[0]]]) out[x[p[0]]] = project.assets[x[p[0]]];
  });
  return out;
}
export function saveToLibrary(project, id) {
  const a = project.abilities?.[id];
  if (!a) return false;
  const lib = skillLibrary();
  const key = `lib-${uid()}`;
  lib[key] = { ability: { ...structuredClone(a), users: { hero: true, enemies: [] }, ejected: false }, assets: abilityAssets(project, a), savedAt: Date.now() };
  return saveLib(lib);
}
/** Lấy kỹ năng từ kho vào dự án (mang theo hình). Trả về mã kỹ năng mới. */
export function addFromLibrary(project, key) {
  const item = skillLibrary()[key];
  if (!item) return null;
  project.assets ??= {};
  for (const [aid, asset] of Object.entries(item.assets ?? {})) project.assets[aid] ??= asset;
  project.abilities ??= {};
  const id = `kn-${uid()}`;
  project.abilities[id] = cleanAbility(structuredClone(item.ability));
  syncForgeSkills(project);
  return id;
}
export function removeFromLibrary(key) {
  const lib = skillLibrary();
  delete lib[key];
  saveLib(lib);
}

/** Mở Xưởng kỹ năng tại một kỹ năng (từ trang nhân vật / kẻ địch). */
export function focusAbility(id) {
  state.id = id;
  state.slot = '';
}
const openForge = (id) => window.dispatchEvent(new CustomEvent('tg-open-forge', { detail: id }));
/**
 * Ô "✨ Kỹ năng" ở trang nhân vật chính / kẻ địch: gán / bỏ gán bất kỳ kỹ năng nào, sửa, tạo kỹ năng mới cho nhân vật này.
 * who = 'hero' | 'enemy:<mã>'.
 */
export function abilityAssignBox(project, who, changed) {
  project.abilities ??= {};
  const isHero = who === 'hero';
  const eid = isHero ? null : who.slice(6);
  const name = isHero ? project.hero.name : project.enemies[eid]?.name;
  const has = (a) => (isHero ? a.users?.hero : a.users?.enemies?.includes(eid));
  const box = h('section', { class: 'card ability-box', 'data-ability-box': who });
  const draw = () => {
    const list = Object.entries(project.abilities).filter(([, a]) => a.owner !== 'env');
    box.replaceChildren(
      h('h3', {}, `✨ Kỹ năng của ${name}`),
      h('p', { class: 'muted small' }, 'Bấm để gán / bỏ gán. Kỹ năng ở Xưởng kỹ năng dùng chung được cho bất kỳ nhân vật nào; sửa ở một chỗ, mọi nhân vật dùng nó đều đổi theo.'),
      list.length ? h('div', { class: 'chips' }, ...list.map(([id, a]) => h('span', { class: `chip ability-chip${has(a) ? ' active' : ''}` },
        h('button', { type: 'button', class: 'linkish', 'data-assign': id, title: has(a) ? 'Bỏ gán' : 'Gán cho nhân vật này', onclick: () => {
          const u = (a.users ??= { hero: false, enemies: [] });
          if (isHero) u.hero = !u.hero;
          else u.enemies = u.enemies.includes(eid) ? u.enemies.filter((x) => x !== eid) : [...u.enemies, eid];
          project.abilities[id] = cleanAbility(a);
          syncForgeSkills(project);
          changed('abilities');
          draw();
        } }, `${has(a) ? '✓ ' : ''}${a.name}`),
        h('button', { type: 'button', class: 'linkish', title: 'Sửa ở Xưởng kỹ năng', onclick: () => openForge(id) }, '✏')))) : h('p', { class: 'muted small' }, 'Chưa có kỹ năng nào.'),
      h('div', { class: 'row' },
        h('button', { type: 'button', class: 'btn small', 'data-new-ability-for': who, onclick: () => {
          const id = `kn-${uid()}`;
          const a = newAbility(isHero ? 'hero' : 'enemy', { name: `Kỹ năng của ${name}`.slice(0, 40), enemy: eid, actions: [] });
          project.abilities[id] = cleanAbility(a);
          syncForgeSkills(project);
          changed('abilities');
          openForge(id);
        } }, `＋ Kỹ năng mới cho ${name}`),
        h('button', { type: 'button', class: 'btn small', onclick: () => openForge(null) }, '⚗ Mở Xưởng kỹ năng')));
  };
  draw();
  return box;
}

/** Kiểm tra kỹ năng có đủ "hồn": âm thanh, hình / hạt, hiệu ứng lúc va chạm, động tác người tung. Mỗi mục kèm cách sửa. */
export function abilityChecks(a) {
  const all = [];
  eachTool(a.actions, (x) => all.push(x));
  const has = (...t) => all.some((x) => t.includes(x.t));
  const emitters = a.actions.filter((x) => TOOLS[x.t]?.slots?.hit);
  const out = [];
  if (!all.length) out.push(['Kỹ năng chưa làm gì - lắp ít nhất một dụng cụ (vd Bắn đạn, Vùng nổ).', (ab) => ab.actions.push(newTool('shoot'))]);
  if (!has('sound')) out.push(['Chưa có âm thanh.', (ab) => ab.actions.unshift(newTool('sound', { name: 'magic' }))]);
  if (!has('sticker', 'fx', 'flash', 'shake')) out.push(['Chưa có hình / hạt nào - thêm hiệu ứng lúc tung chiêu.', (ab) => ab.actions.unshift(newTool('sticker', { sprite: 'st:flash', duration: 0.3, anim: 'shrink' }))]);
  const bare = emitters.find((x) => !(x.hit ?? []).some((y) => ['sticker', 'fx', 'flash', 'shake'].includes(y.t)));
  if (bare) out.push([`"${TOOLS[bare.t].name}" chưa có hiệu ứng lúc va chạm (GĐ2).`, (ab) => { const e = ab.actions.find((x) => TOOLS[x.t]?.slots?.hit && !(x.hit ?? []).some((y) => ['sticker', 'fx', 'flash', 'shake'].includes(y.t))); e?.hit.push(newTool('sticker', { sprite: 'st:burst', duration: 0.3 }), newTool('fx', { kind: 'sparks', count: 8 })); }]);
  const shot = emitters.find((x) => x.t === 'shoot' && !x.end?.length);
  if (shot) out.push(['Đạn chưa có tàn ảnh khi biến mất (GĐ3).', (ab) => { const e = ab.actions.find((x) => x.t === 'shoot' && !x.end?.length); e?.end.push(newTool('sticker', { sprite: 'st:puff', duration: 0.6, blend: 'normal' })); }]);
  if (a.owner !== 'env' && !has('pose')) out.push(['Người tung chiêu chưa có động tác.', (ab) => ab.actions.unshift(newTool('pose', { kind: 'attack' }))]);
  return out;
}

// ---------------------------------------------------------------- tiện ích
const select = (value, options, onChange, attrs = {}) => {
  const s = h('select', attrs, ...Object.entries(options).map(([v, l]) => h('option', { value: v }, l)));
  s.value = value ?? '';
  s.addEventListener('change', () => onChange(s.value));
  return s;
};
function slider(label, value, [min, max, step], onInput) {
  const range = h('input', { type: 'range', min, max, step, value });
  const box = h('input', { type: 'number', min, max, step, value, class: 'forge-num' });
  const set = (v) => {
    const n = Math.max(min, Math.min(max, Number(v) || 0));
    range.value = box.value = n;
    onInput(n);
  };
  range.addEventListener('input', () => set(range.value));
  box.addEventListener('change', () => set(box.value));
  return h('label', { class: 'forge-slider' }, h('span', {}, label), range, box);
}
/** Nghe thử âm thanh (có sẵn hoặc âm bạn nhập). */
function preview(project, name) {
  if (!name) return;
  if (name.startsWith('asset:')) {
    const a = project.assets?.[name.slice(6)];
    if (a?.src) new Audio(a.src).play().catch(() => {});
    return;
  }
  initAudio();
  setVolumes({ sfx: 0.8, music: 0 });
  setTimeout(() => sfx(name), 30);
}
/** Danh sách dụng cụ theo đường dẫn ô: '' = gốc, '0.hit' = ô "khi trúng" của dụng cụ 0, '0.hit.2.do'... */
function listAt(a, path) {
  let list = a.actions;
  const k = path ? path.split('.') : [];
  for (let i = 0; i < k.length; i += 2) {
    const x = list?.[Number(k[i])];
    if (!x || !Array.isArray(x[k[i + 1]])) return null;
    list = x[k[i + 1]];
  }
  return list;
}
/** Ô này có "mục tiêu vừa trúng" không (nằm trong một ô "khi trúng"). */
const inHit = (path) => path.split('.').includes('hit');
const summary = (list) => list.map((x) => TOOLS[x.t]?.icon ?? '').join('');

// ---------------------------------------------------------------- giao diện
export function forgePanel(host, project, changed, { go, onTest } = {}) {
  project.abilities ??= {};
  const abilities = project.abilities;
  const redraw = () => forgePanel(host, project, changed, { go, onTest });
  if (state.id && !abilities[state.id]) state.id = null;
  state.id ??= Object.keys(abilities)[0] ?? null;
  setSelection('ability', state.id);
  for (const [id, x] of Object.entries(abilities)) if (!Array.isArray(x.actions)) abilities[id] = cleanAbility(x); // kỹ năng kiểu cũ → hộp đồ nghề
  if (state.id && abilities[state.id]) abilities[state.id] = cleanAbility(abilities[state.id]); // dữ liệu sửa tay / nhập file: đủ ô lồng trước khi vẽ
  const td = project.genre === 'topdown';
  const save = (structural = false) => {
    if (state.id && abilities[state.id]) abilities[state.id] = cleanAbility(abilities[state.id]);
    syncForgeSkills(project);
    changed('abilities');
    if (structural) redraw();
  };
  const add = (ab, open = true) => {
    const id = `kn-${uid()}`;
    abilities[id] = cleanAbility(structuredClone(ab));
    const u = abilities[id].users;
    if (abilities[id].owner === 'char') {
      u.enemies = u.enemies.filter((e) => project.enemies[e]);
      if (!u.hero && !u.enemies.length) u.enemies = [Object.keys(project.enemies)[0]].filter(Boolean);
    }
    if (open) {
      state.id = id;
      state.slot = '';
    }
    return id;
  };
  const soundOptions = { '': '(không)', ...SKILL_SOUNDS, ...Object.fromEntries(Object.entries(project.assets ?? {}).filter(([, a]) => a.kind === 'sound').map(([id, a]) => [`asset:${id}`, `🎵 ${a.name}`])) };
  const spriteOptions = { ...STICKERS, ...SPRITES, ...Object.fromEntries(imageAssets(project).map(([id, a]) => [id, `🎨 ${a.name}`])), ...Object.fromEntries(LIBRARY.slice(0, 40).map((e) => [`lib:${e.id}`, `📚 ${e.name}`])) };
  const enemyOptions = { '': '(cùng loại / theo vùng)', ...Object.fromEntries(Object.entries(project.enemies).map(([id, e]) => [id, e.name])) };

  // ---- cột trái: bộ sưu tập + trộn + đồ đóng sẵn
  const userBadge = (ab) => (ab.owner === 'env' ? '🌋' : `${ab.users.hero ? '🧍' : ''}${ab.users.enemies.length ? `👹${ab.users.enemies.length > 1 ? `×${ab.users.enemies.length}` : ''}` : ''}` || '⚠ chưa gán');
  const groups = [['char', '🧍👹 Kỹ năng nhân vật & kẻ địch', 'hero'], ['env', '🌋 Kỹ năng môi trường', 'env']].map(([owner, title, kind]) => {
    const list = Object.entries(abilities).filter(([, ab]) => (ab.owner === 'env') === (owner === 'env'));
    return h('div', { class: 'forge-group', 'data-owner': owner },
      h('div', { class: 'forge-group-head' }, h('strong', {}, title),
        h('button', { type: 'button', class: 'btn small', 'data-forge-new': owner, title: 'Kỹ năng trống', onclick: () => (add(newAbility(kind, { actions: [] })), save(true)) }, '＋')),
      ...list.map(([id, ab]) => {
        const cb = h('input', { type: 'checkbox', title: 'Chọn để trộn' });
        cb.checked = state.mix.has(id);
        cb.addEventListener('change', () => (cb.checked ? state.mix.add(id) : state.mix.delete(id), redraw()));
        return h('div', { class: `forge-item${id === state.id ? ' active' : ''}${ab.on === false ? ' off' : ''}`, 'data-ability': id },
          cb,
          h('button', { type: 'button', class: 'forge-item-name', onclick: () => ((state.id = id), (state.slot = ''), redraw()) },
            ab.name, h('small', { class: 'muted' }, ` ${userBadge(ab)}`), ab.ejected ? h('small', { class: 'muted' }, ' · đã thành mã') : null));
      }),
      !list.length ? h('p', { class: 'muted small' }, 'Chưa có - bấm ＋, dùng đồ đóng sẵn hoặc AI.') : null);
  });
  const mixList = [...state.mix].filter((id) => abilities[id]);
  const side = h('aside', { class: 'side forge-side' },
    h('h3', {}, '⚗ Kỹ năng của bạn'),
    ...groups,
    h('div', { class: 'forge-mix' },
      h('strong', {}, `🔀 Trộn kỹ năng (${mixList.length} đã chọn)`),
      h('p', { class: 'muted small' }, 'Đánh dấu 2-3 kỹ năng rồi trộn: nối các chương trình thành một combo mới.'),
      h('div', { class: 'row' },
        h('button', { type: 'button', class: 'btn small', id: 'forge-mix', disabled: mixList.length < 2, onclick: () => { add(mixAbilities(mixList.map((id) => abilities[id]))); state.mix.clear(); save(true); } }, '🔀 Trộn'),
        h('button', { type: 'button', class: 'btn small', id: 'forge-ai-mix', disabled: mixList.length < 2 || state.aiBusy, onclick: () => aiMix(mixList) }, '🤖 AI trộn sáng tạo'))),
    (() => {
      const lib = Object.entries(skillLibrary());
      return h('details', { class: 'forge-presets forge-lib', open: lib.length > 0 && lib.length < 8, id: 'forge-lib' },
        h('summary', {}, `📚 Kho kỹ năng của tôi - dùng cho mọi game (${lib.length})`),
        h('p', { class: 'muted small' }, 'Bấm "💾 Lưu vào kho" ở một kỹ năng; game khác vào đây lấy ra dùng (mang theo hình tự vẽ).'),
        ...lib.sort((x, y) => y[1].savedAt - x[1].savedAt).map(([key, it]) => h('div', { class: 'forge-item', 'data-lib': key },
          h('span', { class: 'grow small' }, it.ability.name),
          h('button', { type: 'button', class: 'btn small', 'data-lib-add': key, title: 'Thêm vào game này', onclick: () => { const id = addFromLibrary(project, key); if (id) { state.id = id; state.slot = ''; changed('abilities'); redraw(); } } }, '＋'),
          h('button', { type: 'button', class: 'btn small danger', title: 'Xoá khỏi kho', onclick: () => confirm(`Xoá "${it.ability.name}" khỏi kho?`) && (removeFromLibrary(key), redraw()) }, '🗑'))));
    })(),
    h('details', { class: 'forge-presets', open: !Object.keys(abilities).length },
      h('summary', {}, '🪑 Đồ đóng sẵn (mẫu tham khảo)'),
      h('p', { class: 'muted small' }, 'Ghép từ chính các dụng cụ trong hộp đồ nghề - thêm vào rồi tháo ra, lắp lại tuỳ ý.'),
      h('div', { class: 'chips' }, ...PRESETS.map(([label, a]) => h('button', { type: 'button', class: 'chip', 'data-forge-preset': label, onclick: () => (add(a), save(true)) }, label)))),
  );

  // ---- giữa: kỹ năng đang làm
  const a = abilities[state.id];
  if (a && !listAt(a, state.slot)) state.slot = '';
  let main;
  if (!a) {
    main = h('section', { class: 'main forge-main' },
      h('div', { class: 'forge-empty' },
        h('h2', {}, '🧰 Hộp đồ nghề làm kỹ năng'),
        h('p', {}, 'Xưởng đưa bạn bộ đồ nghề - bạn tự đóng ra kỹ năng. Mỗi dụng cụ làm một việc nhỏ: bắn đạn, nổ vùng, bắn tia, sét nảy, lướt, choáng, đốt, hồi máu, dựng tường, chờ, lặp lại, nếu... không thì... Lắp chúng nối tiếp nhau hoặc lồng vào nhau ("khi trúng thì...", "khi đạn biến mất thì...") để tạo chưởng phép, ma thuật, kiếm khí, bẫy, chiêu của trùm - không giới hạn.'),
        h('ol', {},
          h('li', {}, 'Bấm ＋ ở cột trái (nhân vật / kẻ địch / môi trường) để có một kỹ năng trống.'),
          h('li', {}, 'Bấm dụng cụ ở 🧰 Hộp đồ nghề (cột phải) để lắp vào ô đang chọn; bấm "＋ lắp vào đây" ở một ô lồng để chọn ô đó.'),
          h('li', {}, 'Bấm "▶ Thử kỹ năng" để chơi thử ngay; chọn 2-3 kỹ năng để trộn; nhờ AI gợi ý cả danh sách.')),
        h('div', { class: 'chips' },
          h('button', { type: 'button', class: 'btn primary', onclick: () => (add(newAbility('hero', { actions: [] })), save(true)) }, '＋ Kỹ năng trống cho nhân vật'),
          ...PRESETS.slice(0, 4).map(([label, ab]) => h('button', { type: 'button', class: 'chip', onclick: () => (add(ab), save(true)) }, label)))));
  } else {
    const card = (num, title, ...children) => h('section', { class: 'card forge-step' }, h('h3', {}, h('span', { class: 'forge-n' }, String(num)), title), ...children);
    // 1. gán cho ai (một kỹ năng dùng chung được cho nhân vật chính và bất kỳ kẻ địch nào)
    const who = [h('div', { class: 'seg-group' },
      h('button', { type: 'button', class: `seg${a.owner !== 'env' ? ' active' : ''}`, 'data-forge-owner': 'char', onclick: () => { a.owner = 'char'; a.trigger.type = 'key'; save(true); } }, '🧍👹 Nhân vật / kẻ địch'),
      h('button', { type: 'button', class: `seg${a.owner === 'env' ? ' active' : ''}`, 'data-forge-owner': 'env', onclick: () => { a.owner = 'env'; a.trigger.type = 'timer'; save(true); } }, '🌋 Môi trường'))];
    const tiles = Object.entries(project.code?.tiles ?? {});
    if (a.owner !== 'env') {
      const chip = (key, label, on, toggle) => h('button', { type: 'button', class: `chip${on ? ' active' : ''}`, 'data-forge-user': key, onclick: () => (toggle(), save(true)) }, `${on ? '✓ ' : ''}${label}`);
      who.push(h('p', { class: 'muted small' }, 'Bấm để gán / bỏ gán - một kỹ năng dùng chung được cho nhiều nhân vật:'),
        h('div', { class: 'chips' },
          chip('hero', `🧍 ${project.hero.name}`, a.users.hero, () => (a.users.hero = !a.users.hero)),
          ...Object.entries(project.enemies).map(([id, e]) => chip(`enemy:${id}`, `👹 ${e.name}`, a.users.enemies.includes(id), () => (a.users.enemies = a.users.enemies.includes(id) ? a.users.enemies.filter((x) => x !== id) : [...a.users.enemies, id])))),
        !a.users.hero && !a.users.enemies.length ? h('p', { class: 'warn small' }, '⚠ Chưa gán cho ai - kỹ năng sẽ không xuất hiện trong game.') : null);
    } else if (['touch', 'use'].includes(a.trigger.type)) {
      who.push(tiles.length
        ? field('Ô cơ chế tự tạo (đặt ô này trên bản đồ)', select(a.tile ?? '', { '': '(chọn ô)', ...Object.fromEntries(tiles.map(([ch, t]) => [ch, `${ch} · ${t.name}`])) }, (v) => ((a.tile = v || null), save())))
        : h('p', { class: 'warn small' }, 'Chưa có ô cơ chế tự tạo. ', h('button', { type: 'button', class: 'btn small', onclick: () => window.dispatchEvent(new CustomEvent('tg-open-code', { detail: 'tile/new' })) }, '＋ Tạo ô cơ chế'), ' rồi quay lại chọn.'));
    } else who.push(field('Ở vùng đất', select(a.biome ?? 'all', { all: 'Mọi vùng', ...Object.fromEntries(project.biomes.map((b) => [b.id, b.name])) }, (v) => ((a.biome = v), save()))));
    // 2. khi nào (mỗi phe một cách kích hoạt)
    const trigBlock = (fam, obj, label, id) => {
      const out = [field(label, select(obj.type, Object.fromEntries(Object.entries(TRIGGERS[fam]).map(([k, [l]]) => [k, l])), (v) => ((obj.type = v), save(true)), { id }))];
      for (const k of TRIGGERS[fam][obj.type]?.[1] ?? []) out.push(slider(TRIGGER_PARAMS[k][0], obj[k] ?? TRIGGER_PARAMS[k][4], TRIGGER_PARAMS[k].slice(1, 4), (v) => ((obj[k] = v), save())));
      return out;
    };
    const when = [];
    if (a.owner === 'env') when.push(...trigBlock('env', a.trigger, 'Khi nào', 'forge-trigger'));
    if (a.owner !== 'env' && a.users.hero) when.push(...trigBlock('hero', a.trigger, `🧍 ${project.hero.name} dùng khi`, 'forge-trigger'));
    if (a.owner !== 'env' && a.users.enemies.length) when.push(...trigBlock('enemy', a.etrigger, '👹 Kẻ địch dùng khi', 'forge-etrigger'));
    when.push(slider('Hồi chiêu (giây)', a.cooldown, [0.1, 30, 0.1], (v) => ((a.cooldown = v), save())));
    if (a.owner !== 'env' && a.users.hero) {
      // gắn nhanh vào nút của bàn phím kỹ năng
      project.hero.slots = { ...SLOT_DEF, ...(project.hero.slots ?? {}) };
      const bound = Object.entries(project.hero.slots).find(([, b]) => b === `ability:${state.id}`)?.[0] ?? '';
      when.push(field('⌨ Gắn vào nút của nhân vật', select(bound, { '': '(không gắn - dùng theo "khi nào")', J: 'Nút J', K: 'Nút K', L: 'Nút L', U: 'Nút U', I: 'Nút I', O: 'Nút O' }, (k) => {
        for (const [key, b] of Object.entries(project.hero.slots)) if (b === `ability:${state.id}`) project.hero.slots[key] = SLOT_DEF[key];
        if (k) project.hero.slots[k] = `ability:${state.id}`;
        changed('hero');
        redraw();
      }, { id: 'forge-bind' })), h('p', { class: 'muted small' }, 'Tổ hợp phím (giữ nút này bấm nút kia): trang 🧍 Nhân vật chính → ⌨ Bàn phím kỹ năng.'));
    }
    if (a.owner !== 'env' && a.users.hero && a.trigger.type === 'key') {
      when.push(h('div', { class: 'row' },
        project.hero.startSkill === state.id ? h('span', { class: 'ok-line small' }, '✓ Là kỹ năng phím K ban đầu') : h('button', { type: 'button', class: 'btn small', id: 'forge-equip', onclick: () => ((project.hero.startSkill = state.id), changed('hero'), redraw()) }, 'Dùng làm kỹ năng phím K ban đầu'),
        field('Biểu tượng', select(a.icon, { bow: 'Cung', knives: 'Dao', bomb: 'Bom' }, (v) => ((a.icon = v), save())))));
    }
    // 3. chương trình: các dụng cụ lắp ghép, lồng nhau
    const paramEl = (x, p) => {
      const [k, label, type] = p;
      const set = (v, structural = false) => ((x[k] = v), save(structural));
      let input;
      if (type === 'num') {
        input = h('input', { type: 'number', min: p[3], max: p[4], step: p[5], value: x[k], class: 'forge-num', 'data-param': k });
        input.addEventListener('change', () => set(Math.max(p[3], Math.min(p[4], Number(input.value) || 0))));
      } else if (type === 'select') input = select(x[k], p[3], (v) => set(v, true), { 'data-param': k });
      else if (type === 'color') input = h('input', { type: 'color', value: x[k], 'data-param': k, onchange: (e) => set(e.target.value) });
      else if (type === 'fx') input = select(x[k], { '': '(không)', ...FX_KINDS }, (v) => set(v), { 'data-param': k });
      else if (type === 'sound') input = h('span', { class: 'row tight-row' }, select(x[k], soundOptions, (v) => (set(v), preview(project, v)), { 'data-param': k }), h('button', { type: 'button', class: 'btn small', title: 'Nghe thử', onclick: () => preview(project, x[k]) }, '🔊'));
      else if (type === 'sprite') {
        const info = assetInfo(project, x[k]);
        const mine = project.assets?.[x[k]]?.kind === 'image';
        input = h('span', { class: 'row tight-row' }, select(x[k], spriteOptions, (v) => set(v, true), { 'data-param': k }), info ? h('span', { class: 'forge-thumb' }, animCanvas(info, 28)) : null,
          h('button', { type: 'button', class: 'btn small', 'data-draw-new': k, title: 'Vẽ một hình / hoạt ảnh mới cho chỗ này ở Xưởng vẽ (vẽ xong bấm "← Quay lại")', onclick: () => {
            const id = newDrawing(project, `${a.name} - ${TOOLS[x.t].name}`);
            x[k] = id;
            save();
            window.dispatchEvent(new CustomEvent('tg-draw-asset', { detail: { id, back: 'forge' } }));
          } }, '✏ Vẽ mới'),
          mine ? h('button', { type: 'button', class: 'btn small', title: 'Sửa hình này ở Xưởng vẽ', onclick: () => window.dispatchEvent(new CustomEvent('tg-draw-asset', { detail: { id: x[k], back: 'forge' } })) }, '✏ Sửa') : null);
      } else if (type === 'enemy') input = select(x[k], enemyOptions, (v) => set(v), { 'data-param': k });
      else if (type === 'ability') input = select(x[k], { '': '(chọn kỹ năng)', ...Object.fromEntries(Object.entries(abilities).filter(([id]) => id !== state.id).map(([id, ab]) => [id, ab.name])) }, (v) => set(v, true), { 'data-param': k });
      else if (type === 'code') {
        // mã tự viết: kiểm tra cú pháp ngay khi gõ
        const ok = h('small', { class: 'forge-code-ok' });
        const check = () => {
          try {
            new Function('tg', 'caster', 'c', input.value);
            ok.textContent = '✓ mã hợp lệ';
            ok.className = 'forge-code-ok good';
          } catch (err) {
            ok.textContent = `✕ ${err.message}`;
            ok.className = 'forge-code-ok bad';
          }
        };
        input = h('textarea', { rows: Math.min(10, Math.max(3, String(x[k]).split('\n').length + 1)), class: 'forge-code-src', spellcheck: 'false', 'data-param': k }, x[k]);
        input.addEventListener('input', check);
        input.addEventListener('change', () => set(input.value));
        check();
        return h('label', { class: 'forge-param wide' }, h('small', {}, `${label} - dùng tg, caster, c.x, c.y, c.angle, c.target (xem "📚 Lệnh tg" ở Xưởng mã)`), input, ok);
      }
      else {
        input = h('input', { value: x[k], maxlength: 60, 'data-param': k });
        input.addEventListener('change', () => set(input.value));
      }
      return h('label', { class: 'forge-param' }, h('small', {}, label), input);
    };
    const listEl = (list, path) => {
      const hitCtx = inHit(path);
      return h('div', { class: `forge-list${state.slot === path ? ' active' : ''}`, 'data-list': path },
        ...list.map((x, i) => blockEl(x, i, list, path, hitCtx)),
        h('button', { type: 'button', class: `forge-add${state.slot === path ? ' active' : ''}`, 'data-slot-add': path, title: 'Chọn ô này rồi bấm dụng cụ ở 🧰 Hộp đồ nghề', onclick: () => ((state.slot = path), redraw()) },
          state.slot === path ? '▼ Dụng cụ bạn bấm ở Hộp đồ nghề sẽ lắp vào đây' : '＋ lắp vào đây'));
    };
    const blockEl = (x, i, list, path, hitCtx) => {
      const spec = TOOLS[x.t];
      const me = path ? `${path}.${i}` : String(i);
      const bad = spec.group === 'target' && !hitCtx;
      const [advSet, advLabel] = ADVANCED[x.t] ?? [new Set(), ''];
      const params = spec.params.filter((p) => !advSet.has(p[0]) && !(x.t === 'shoot' && p[0] === 'spread' && !['fan', 'rain'].includes(x.pattern))).map((p) => paramEl(x, p));
      const adv = advSet.size ? h('details', { class: 'forge-adv' }, h('summary', {}, `thêm thông số (${advLabel})`), h('div', { class: 'forge-params' }, ...spec.params.filter((p) => advSet.has(p[0])).map((p) => paramEl(x, p)))) : null;
      const move = (d) => {
        const j = i + d;
        if (j < 0 || j >= list.length) return;
        [list[i], list[j]] = [list[j], list[i]];
        save(true);
      };
      return h('div', { class: `forge-tool g-${spec.group}${bad ? ' bad' : ''}`, 'data-block-path': me, 'data-tool-type': x.t },
        h('div', { class: 'forge-tool-head' },
          h('span', { class: 'forge-tool-icon' }, spec.icon), h('strong', {}, spec.name),
          bad ? h('span', { class: 'warn small' }, ' ⚠ chỉ có tác dụng trong ô "khi trúng mục tiêu"') : null,
          h('span', { class: 'spacer' }),
          h('button', { type: 'button', class: 'icon', title: 'Lên', onclick: () => move(-1) }, '↑'),
          h('button', { type: 'button', class: 'icon', title: 'Xuống', onclick: () => move(1) }, '↓'),
          h('button', { type: 'button', class: 'icon', title: 'Nhân đôi', onclick: () => (list.splice(i + 1, 0, structuredClone(x)), save(true)) }, '⧉'),
          h('button', { type: 'button', class: 'icon', title: 'Tháo ra', 'data-remove': me, onclick: () => (list.splice(i, 1), (state.slot = ''), save(true)) }, '✕')),
        params.length ? h('div', { class: 'forge-params' }, ...params) : null,
        adv,
        ...Object.entries(spec.slots ?? {}).map(([k, label]) => {
          const phase = label.match(/^GĐ(\d)/)?.[1];
          const quick = (t, extra) => h('button', { type: 'button', class: 'btn small', 'data-quick': `${me}.${k}:${t}`, title: `Lắp nhanh "${TOOLS[t].name}" vào ${label}`, onclick: () => (x[k].push(newTool(t, extra)), save(true)) }, `＋ ${TOOLS[t].icon}`);
          return h('div', { class: `forge-slot${phase ? ` phase-${phase}` : ''}` },
            h('div', { class: 'forge-slot-label' }, `↳ ${label}`,
              h('span', { class: 'forge-quick' },
                quick('sticker', phase === '3' ? { sprite: 'st:rune', duration: 2, anim: 'spin' } : phase === '2' ? { sprite: 'st:burst', duration: 0.35 } : { sprite: 'st:flash', duration: 0.25, anim: 'shrink' }),
                quick('fx', phase === '3' ? { kind: 'smoke' } : phase === '2' ? { kind: 'sparks' } : { kind: 'magic', count: 3 }),
                quick('sound', { name: phase === '2' ? 'hit' : 'magic' }))),
            listEl(x[k], `${me}.${k}`));
        }));
    };
    const mods = compileAbility(a, state.id, project);
    const code = mods[0] ?? { kind: 'game', id: state.id, path: '', code: '// (chưa gán cho ai)' };
    const codeText = mods.map((m) => (mods.length > 1 ? `// ===== ${m.kind === 'enemy' ? `kẻ địch ${project.enemies[m.id]?.name}` : m.kind === 'skill' || m.kind === 'hero' ? 'nhân vật chính' : 'môi trường'} =====\n${m.code}` : m.code)).join('\n') || code.code;
    main = h('section', { class: 'main forge-main' },
      h('div', { class: 'forge-head' },
        h('input', { class: 'forge-name', id: 'forge-name', value: a.name, maxlength: 40, onchange: (e) => ((a.name = e.target.value.trim() || a.name), save(true)) }),
        h('label', { class: 'check small', title: 'Tắt để tạm không dùng' }, (() => { const c = h('input', { type: 'checkbox' }); c.checked = a.on !== false; c.addEventListener('change', () => ((a.on = c.checked), save(true))); return c; })(), 'Bật'),
        h('span', { class: 'spacer' }),
        h('button', { type: 'button', class: 'btn small primary', id: 'forge-test', onclick: () => (save(), onTest?.()) }, '▶ Thử kỹ năng'),
        h('button', { type: 'button', class: 'btn small', onclick: () => (add({ ...structuredClone(a), name: `${a.name} 2` }), save(true)) }, '⧉ Nhân bản'),
        h('button', { type: 'button', class: 'btn small', id: 'forge-save-lib', title: 'Lưu vào kho dùng chung mọi game', onclick: () => saveToLibrary(project, state.id) && (alert(`Đã lưu "${a.name}" vào 📚 Kho kỹ năng - mở game khác là lấy ra dùng được.`), redraw()) }, '💾 Lưu vào kho'),
        h('button', { type: 'button', class: 'btn small danger', onclick: () => { if (!confirm(`Xoá kỹ năng "${a.name}"?`)) return; delete abilities[state.id]; state.id = null; save(true); } }, '🗑')),
      h('input', { class: 'forge-desc', placeholder: 'Mô tả ngắn (hiện khi nhặt kỹ năng)', value: a.desc, maxlength: 200, onchange: (e) => ((a.desc = e.target.value), save()) }),
      a.ejected ? h('div', { class: 'banner' }, '✍ Kỹ năng này đã chuyển thành mã - đang chạy theo file ở Xưởng mã. ', h('button', { type: 'button', class: 'btn small', onclick: () => window.dispatchEvent(new CustomEvent('tg-open-code', { detail: ejectPath(code, state.id) })) }, 'Mở mã'), h('button', { type: 'button', class: 'btn small', onclick: () => ((a.ejected = false), save(true)) }, 'Dùng lại bản lắp ghép')) : null,
      (() => {
        // 🔍 kiểm tra kỹ năng có đủ hiệu ứng / âm thanh / động tác
        const checks = abilityChecks(a);
        return h('section', { class: `card forge-checks${checks.length ? '' : ' ok'}`, id: 'forge-checks' },
          checks.length ? h('div', {},
            h('strong', {}, `🔍 Kiểm tra kỹ năng: còn ${checks.length} chỗ nên thêm`),
            ...checks.map(([text, fix], i) => h('div', { class: 'forge-check' }, h('span', { class: 'grow' }, `• ${text}`), h('button', { type: 'button', class: 'btn small', 'data-check-fix': i, onclick: () => { fix(a); save(true); } }, 'Thêm'))),
            h('button', { type: 'button', class: 'btn small primary', id: 'forge-fix-all', onclick: () => { for (const [, fix] of abilityChecks(a)) fix(a); save(true); } }, '✓ Thêm tất cả'))
            : h('strong', {}, '✓ Kỹ năng đủ âm thanh, hình / hạt, hiệu ứng va chạm và động tác.'));
      })(),
      h('details', { class: 'card forge-ai-edit', open: !a.actions.length },
        h('summary', {}, '🤖 AI tạo / sửa kỹ năng này theo mô tả (cả kiểu kỹ năng chưa có trong danh sách)'),
        h('p', { class: 'muted small' }, 'Mô tả điều bạn nghĩ ra - AI lắp dụng cụ, chỗ nào dụng cụ chưa làm được thì tự viết mã (dụng cụ ✍). Luôn kèm hình, hạt, âm thanh, động tác. Xem trước rồi mới thay.'),
        (() => { const t = h('textarea', { id: 'forge-ai-desc', rows: 3, placeholder: 'Ví dụ: tàng hình 5 giây, hiện ra thì đâm lén gây x3 sát thương kèm vệt chém tím' }, state.desc ?? ''); t.addEventListener('input', () => (state.desc = t.value)); return t; })(),
        h('div', { class: 'row' },
          h('button', { type: 'button', class: 'btn small primary', id: 'forge-ai-make', disabled: state.aiBusy, onclick: () => aiMake() }, state.aiBusy ? '⏳ AI đang làm…' : '✨ AI làm kỹ năng này'),
          state.aiDraft ? h('span', { class: 'small' }, `AI đề xuất: "${state.aiDraft.name}" - ${state.aiDraft.desc}`) : null,
          state.aiDraft ? h('button', { type: 'button', class: 'btn small primary', id: 'forge-ai-apply', onclick: () => {
            const d = state.aiDraft;
            Object.assign(a, { name: d.name, desc: d.desc, actions: d.actions, cooldown: d.cooldown, icon: d.icon });
            if (a.owner !== 'env' && d.owner !== 'env') { a.trigger = { ...a.trigger, ...d.trigger }; }
            state.aiDraft = null;
            save(true);
          } }, '✔ Dùng bản này') : null)),
      h('div', { class: 'forge-top' }, card(1, 'Ai dùng', ...who), card(2, 'Khi nào', ...when)),
      card(3, 'Làm gì - lắp dụng cụ (chạy từ trên xuống, lồng vào ô ↳)',
        h('p', { class: 'muted small' }, 'Vị trí và hướng truyền theo dụng cụ: trong ô "khi trúng" là chỗ mục tiêu trúng chiêu, trong "khi đạn biến mất" là chỗ đạn dừng. "Chờ" làm các dụng cụ phía sau chạy chậm lại.'),
        listEl(a.actions, '')),
      h('details', { class: 'card forge-code' },
        h('summary', {}, '</> Mã sinh ra (can thiệp sâu)'),
        h('p', { class: 'muted small' }, 'Kỹ năng được dịch thành mã như dưới. Muốn sửa sâu hơn: chuyển thành file mã rồi sửa tự do ở Xưởng mã (AI viết / sửa giúp).'),
        h('pre', { class: 'code-src', id: 'forge-code' }, codeText),
        h('button', { type: 'button', class: 'btn small', id: 'forge-eject', onclick: () => {
          if (!confirm('Chuyển kỹ năng này thành file mã? Sau đó kỹ năng chạy theo mã (sửa ở Xưởng mã); bản lắp ghép tạm ngưng.')) return;
          project.code ??= { files: {}, tiles: {} };
          for (const m of mods) {
            const path = ejectPath(m, state.id);
            const old = project.code.files[path]?.code;
            project.code.files[path] = { code: old ? `${old}\n\n// ---- thêm từ Xưởng kỹ năng: ${a.name}\n${m.code}` : m.code, on: true };
          }
          a.ejected = true;
          save();
          window.dispatchEvent(new CustomEvent('tg-open-code', { detail: ejectPath(code, state.id) }));
        } }, '✍ Chuyển thành mã để sửa sâu')),
    );
  }

  // ---- cột phải: hộp đồ nghề + AI
  const slotHit = a ? inHit(state.slot) : false;
  const toolbox = h('section', { class: 'card forge-toolbox', id: 'forge-toolbox' },
    h('h3', {}, '🧰 Hộp đồ nghề'),
    h('p', { class: 'muted small' }, a ? (state.slot ? `Đang lắp vào ô ↳ ${labelOf(a, state.slot)}` : 'Đang lắp vào: chương trình chính. Bấm "＋ lắp vào đây" ở một ô ↳ để lắp vào trong đó.') : 'Tạo / chọn một kỹ năng để bắt đầu lắp.'),
    ...Object.entries(TOOL_GROUPS).map(([g, gl]) => h('div', { class: 'forge-tgroup' },
      h('small', { class: 'forge-tgroup-name' }, gl, g === 'target' ? ' (trong ô "khi trúng")' : ''),
      h('div', { class: 'forge-tools' }, ...Object.entries(TOOLS).filter(([, t]) => t.group === g).map(([k, t]) => h('button', {
        type: 'button', class: `forge-pick g-${g}${g === 'target' && !slotHit ? ' dim' : ''}`, 'data-tool': k, title: t.desc || t.name, disabled: !a,
        onclick: () => {
          const list = listAt(a, state.slot);
          if (!list) return;
          if (t.group === 'target' && !slotHit && !confirm(`"${t.name}" chỉ có tác dụng trong ô "khi trúng mục tiêu". Vẫn lắp vào đây?`)) return;
          list.push(newTool(k));
          save(true);
        },
      }, h('span', {}, t.icon), h('small', {}, t.name)))))));
  const prompt = h('textarea', { id: 'forge-ai-prompt', rows: 3, placeholder: 'Ví dụ: kỹ năng kiếm hiệp cho nhân vật; phép băng giá; quái độc trong đầm lầy; bẫy núi lửa' }, state.prompt);
  prompt.addEventListener('input', () => (state.prompt = prompt.value));
  slotKeys(prompt);
  const STYLES = ['Kiếm hiệp (chưởng, kiếm khí)', 'Phép thuật nguyên tố', 'Khoa học viễn tưởng', 'Quái vật & trùm', 'Bẫy môi trường'];
  const aiCard = h('section', { class: 'card' },
    h('h3', {}, '🤖 AI tổng hợp kỹ năng'),
    h('p', { class: 'muted small' }, 'Mô tả phong cách - AI liệt kê một danh sách kỹ năng lắp từ đúng các dụng cụ trong hộp. Thêm cái bạn thích rồi tháo lắp tiếp.'),
    h('div', { class: 'chips' }, ...STYLES.map((t) => h('button', { type: 'button', class: 'chip', onclick: () => { prompt.value = `5 kỹ năng phong cách ${t} cho [nhân vật / kẻ địch / môi trường]`; state.prompt = prompt.value; selectFirstSlot(prompt); } }, t))),
    prompt,
    h('button', { type: 'button', class: 'btn primary small', id: 'forge-ai-run', disabled: state.aiBusy, onclick: () => aiSuggest() }, state.aiBusy ? '⏳ AI đang nghĩ…' : '🤖 Gợi ý danh sách kỹ năng'),
    h('div', { class: 'forge-ai-list', id: 'forge-ai-list' },
      state.aiMsg ? h('p', { class: 'small' }, state.aiMsg) : null,
      ...state.aiList.map((ab, i) => h('div', { class: 'forge-ai-card' },
        h('strong', {}, `${summary(ab.actions).slice(0, 8)} ${ab.name}`),
        h('small', { class: 'muted' }, `${userBadge(ab)} ${ab.desc}`),
        h('button', { type: 'button', class: 'btn small', 'data-forge-ai-add': i, onclick: () => { add(ab); state.aiList.splice(i, 1); save(true); } }, '＋ Thêm'))),
      state.aiList.length > 1 ? h('button', { type: 'button', class: 'btn small primary', onclick: () => { state.aiList.forEach((ab) => add(ab, false)); state.aiList = []; save(true); } }, '＋ Thêm tất cả') : null));
  host.replaceChildren(side, main, h('aside', { class: 'side right forge-help' }, toolbox, aiCard));

  // ---- AI
  function schemaFor(n) {
    const props = { t: { type: 'string', enum: Object.keys(TOOLS) } };
    for (const t of Object.values(TOOLS)) for (const p of t.params) props[p[0]] ??= { type: p[2] === 'num' ? 'number' : 'string' };
    const leaf = { type: 'object', properties: { ...props }, required: ['t'] };
    const mid = { type: 'object', properties: { ...props, hit: { type: 'array', items: leaf }, end: { type: 'array', items: leaf }, do: { type: 'array', items: leaf }, else: { type: 'array', items: leaf } }, required: ['t'] };
    const top = { type: 'object', properties: { ...props, hit: { type: 'array', items: mid }, end: { type: 'array', items: mid }, do: { type: 'array', items: mid }, else: { type: 'array', items: mid } }, required: ['t'] };
    const ability = { type: 'object', properties: {
      name: { type: 'string' }, desc: { type: 'string' }, owner: { type: 'string', enum: Object.keys(OWNERS) },
      trigger: { type: 'object', properties: { type: { type: 'string', enum: [...new Set(Object.values(TRIGGERS).flatMap((x) => Object.keys(x)))] }, every: { type: 'number' }, chance: { type: 'number' }, range: { type: 'number' } }, required: ['type'] },
      cooldown: { type: 'number' }, icon: { type: 'string', enum: ['bow', 'knives', 'bomb'] }, actions: { type: 'array', items: top },
    }, required: ['name', 'desc', 'owner', 'trigger', 'actions'] };
    return n === 1 ? ability : { type: 'object', properties: { abilities: { type: 'array', items: ability } }, required: ['abilities'] };
  }
  function system() {
    const tools = Object.entries(TOOLS).map(([k, t]) => `${k} = ${t.name} (${TOOL_GROUPS[t.group]}): ${t.desc} [tham số: ${t.params.map((p) => (p[2] === 'num' ? `${p[0]} ${p[3]}-${p[4]}` : p[2] === 'select' ? `${p[0]} ∈ {${Object.keys(p[3]).join(', ')}}` : `${p[0]} (${p[2]})`)).join('; ') || 'không'}]${t.slots ? ` [ô lồng: ${Object.entries(t.slots).map(([s, l]) => `${s} = ${l}`).join('; ')}]` : ''}`).join('\n');
    return `Bạn là nhà thiết kế kỹ năng game 2D pixel (thể loại ${td ? 'nhập vai nhìn từ trên xuống' : 'đi cảnh màn hình ngang'}). Kỹ năng được LẮP từ các dụng cụ có sẵn dưới đây (trường "t" = mã dụng cụ), nối tiếp nhau trong "actions" và lồng vào ô (hit / end / do / else). Không bịa dụng cụ mới.
Ai dùng (owner): ${Object.entries(OWNERS).map(([k, o]) => `${k} = ${o.name}`).join('; ')}.
Kích hoạt theo owner: ${Object.entries(TRIGGERS).map(([o, x]) => `${o}: ${Object.entries(x).map(([k, [l]]) => `${k} (${l})`).join(', ')}`).join(' | ')}.
Dụng cụ:
${tools}
Quy tắc: dụng cụ nhóm "Lên mục tiêu trúng" (hurt, knock, pull, stun, slow, burn, lifesteal) chỉ đặt trong ô "hit". Nên có âm thanh (sound) và hạt / rung cho cảm giác mạnh. Có thể kết hợp sáng tạo: đạn trúng thì nổ, đạn rơi xuống để lại vùng nguy hiểm, lặp lại nhiều loạt, nếu máu thấp thì hồi máu...
Hình đạn: ${Object.keys(SPRITES).join(', ')}. Hạt: ${Object.keys(FX_KINDS).join(', ')}. Âm thanh: ${Object.keys(SKILL_SOUNDS).join(', ')}. Màu dạng #rrggbb.
Cân bằng: sát thương 6-40 mỗi dụng cụ, hồi chiêu 0.8-8 giây; kỹ năng mạnh thì hồi chiêu lâu. Tên 2-4 từ tiếng Việt gợi hình. Mô tả 1 câu.`;
  }
  async function aiMake() {
    if (!aiReady()) { state.aiMsg = 'AI chưa sẵn sàng: mở trang 🤖 Trợ lý AI → Cài đặt AI để dán khoá Gemini miễn phí.'; return redraw(); }
    const desc = (state.desc ?? '').trim();
    if (!desc) return;
    state.aiBusy = true;
    redraw();
    try {
      const cur = abilities[state.id];
      const out = await askAI({ system: `${system()}\n\nNếu ý tưởng cần điều các dụng cụ chưa làm được, dùng dụng cụ "code" (src = thân hàm JavaScript chạy tại chỗ đó; có sẵn biến tg, caster, c với c.x, c.y, c.angle, c.target). Lệnh tg dùng được:\n${apiForAI('skill')}\nThêm tg.player.invisible(giây) (tàng hình), tg.player.hidden (đang tàng hình?), tg.pose(caster, 'attack'|'spin'|'hop'|'flash'|'grow'|'crouch'), tg.sticker({ sprite, x, y, size, duration, anim, color }).\nLUÔN kèm: âm thanh (sound), hình / hạt (sticker, fx), động tác (pose), và hiệu ứng ở cả 3 giai đoạn khi có đạn (fly / hit / end).`,
        prompt: `Làm kỹ năng theo mô tả: ${desc}\nNgười dùng: ${cur.owner === 'env' ? 'môi trường' : cur.users?.hero ? 'nhân vật chính' : 'kẻ địch'}.\nKỹ năng hiện tại (có thể sửa / làm lại): ${JSON.stringify({ name: cur.name, actions: cur.actions })}`,
        schema: schemaFor(1), temperature: 0.8 });
      state.aiDraft = cleanAbility({ ...out, owner: cur.owner === 'env' ? 'env' : 'hero' });
    } catch (err) {
      state.aiMsg = `✕ ${err.message}`;
    }
    state.aiBusy = false;
    redraw();
  }
  async function aiSuggest() {
    if (!aiReady()) { state.aiMsg = 'AI chưa sẵn sàng: mở trang 🤖 Trợ lý AI → Cài đặt AI để dán khoá Gemini miễn phí.'; return redraw(); }
    const req = prompt.value.trim() || 'Gợi ý 5 kỹ năng đa dạng cho nhân vật, kẻ địch và môi trường';
    if (!slotsOk(req)) return;
    state.aiBusy = true;
    state.aiMsg = '⏳ AI đang tổng hợp kỹ năng…';
    redraw();
    try {
      const out = await askAI({ system: system(), prompt: `Yêu cầu: ${req}\nTrả về 4-6 kỹ năng khác nhau, mỗi cái một ý tưởng rõ ràng, lắp từ các dụng cụ trên.`, schema: schemaFor(5), temperature: 0.9 });
      state.aiList = (out.abilities ?? []).slice(0, 8).map((x) => cleanAbility({ ...x, enemy: Object.keys(project.enemies)[0] })).filter((x) => x.actions.length);
      state.aiMsg = state.aiList.length ? `✓ AI gợi ý ${state.aiList.length} kỹ năng - bấm "＋ Thêm" cái bạn thích.` : 'AI không gợi ý được, thử mô tả khác.';
    } catch (err) {
      state.aiMsg = `✕ ${err.message}`;
    }
    state.aiBusy = false;
    redraw();
  }
  async function aiMix(ids) {
    if (!aiReady()) { state.aiMsg = 'AI chưa sẵn sàng: mở trang 🤖 Trợ lý AI → Cài đặt AI.'; return redraw(); }
    state.aiBusy = true;
    state.aiMsg = '⏳ AI đang trộn kỹ năng…';
    redraw();
    try {
      const src = ids.map((id) => JSON.stringify({ ...abilities[id], ejected: undefined }));
      const out = await askAI({ system: system(), prompt: `Trộn các kỹ năng sau thành MỘT kỹ năng mới sáng tạo, kết hợp điểm mạnh và hình ảnh của từng cái (lồng dụng cụ vào nhau, không chỉ nối dài). Đặt tên mới hay.\n${src.join('\n')}`, schema: schemaFor(1), temperature: 0.9 });
      add(cleanAbility({ ...out, enemy: abilities[ids[0]].users?.enemies?.[0] ?? Object.keys(project.enemies)[0] }));
      state.mix.clear();
      state.aiMsg = '✓ AI đã trộn xong - kỹ năng mới đang mở ở giữa.';
      save();
    } catch (err) {
      state.aiMsg = `✕ ${err.message}`;
    }
    state.aiBusy = false;
    redraw();
  }
}

/** Nhãn ô đang chọn: "Bắn đạn → khi trúng mục tiêu". */
function labelOf(a, path) {
  const k = path.split('.');
  let list = a.actions;
  const names = [];
  for (let i = 0; i < k.length; i += 2) {
    const x = list[Number(k[i])];
    names.push(`${TOOLS[x.t].name} → ${TOOLS[x.t].slots[k[i + 1]]}`);
    list = x[k[i + 1]];
  }
  return names.join(' › ');
}
