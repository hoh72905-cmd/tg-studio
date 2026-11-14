// Xưởng kỹ năng - hộp đồ nghề: dụng cụ rời (bắn, nổ, tia, sét, lướt, choáng, đốt, hồi máu, chờ, lặp, nếu...) lắp ghép
// và lồng vào nhau tự do thành kỹ năng / cơ chế mới cho nhân vật, kẻ địch, môi trường. Mẫu chỉ là "đồ đóng sẵn" để tham khảo.
// AI gợi ý danh sách kỹ năng, trộn kỹ năng; mỗi kỹ năng xem / chuyển được thành mã ở Xưởng mã.
import { askAI, aiReady } from './ai.js';
import { apiForAI } from './code-api.js';
import { animCanvas, assetInfo, imageAssets, importFiles } from './assets.js';
import { setSelection } from './selection.js';
import { field, h, selectFirstSlot, slotKeys, slotsOk } from './ui.js';
import {
  FX_KINDS, OWNERS, SKILL_SOUNDS, SPRITES, STICKERS, TOOLS, TOOL_GROUPS, TRIGGERS, TRIGGER_PARAMS,
  EMOJI, POSES, abilityDamage, cleanAbility, cleanTool, cleanToolDef, compileAbility, toolParams, eachTool, mixAbilities, newAbility, newTool,
} from '../runtime/abilities.js';
import { colorPicker, fxPreview, posePreview, spriteThumb, visualPicker } from './fxpreview.js';
import { labCastNow, labOpts, labRefresh, mountLabPreview } from './lab.js';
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
  // đang sửa một đồ nghề tự tạo: thử bằng một kỹ năng tạm chỉ chứa đồ nghề đó
  if (String(id).startsWith('__tool:')) {
    const tid = id.slice(7);
    if (!p.toolkit?.[tid]) return null;
    p = { ...p, abilities: { ...(p.abilities ?? {}), __tooltest: cleanAbility(newAbility('hero', { name: `Đồ nghề: ${p.toolkit[tid].name}`, cooldown: 0.5, actions: [newTool('pose'), newTool('custom', { tool: tid })] })) } };
    id = '__tooltest';
  }
  // đang trộn: xem trước kỹ năng trộn nhanh từ các kỹ năng đã chọn
  if (String(id).startsWith('__mix:')) {
    const ids = id.slice(6).split(',').filter((k) => p.abilities?.[k]);
    if (ids.length < 2) return null;
    p = { ...p, abilities: { ...(p.abilities ?? {}), __mixtest: cleanAbility({ ...mixAbilities(ids.map((k) => p.abilities[k])), owner: 'char', users: { hero: true, enemies: [] }, trigger: { type: 'key' } }) } };
    id = '__mixtest';
  }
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
export const currentAbility = () => (state.editTool ? `__tool:${state.editTool}` : state.mixMode && state.mix.size >= 2 ? `__mix:${[...state.mix].join(',')}` : state.id);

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

// ---------------------------------------------------------------- ⭐ đồ nghề tự tạo: kho dùng chung mọi game
const TOOL_LIB_KEY = 'tg-web.toolLib';
const TOOL_ICONS = ['⭐', '🔥', '❄', '⚡', '🌪', '💧', '🌙', '☀', '💀', '🗡', '🛡', '🌀', '💥', '🎯', '🌿', '🔮', '🐉', '👊'];
export function toolLibrary() {
  try {
    return JSON.parse(localStorage.getItem(TOOL_LIB_KEY) ?? '{}') ?? {};
  } catch {
    return {};
  }
}
function saveToolToLibrary(project, id) {
  const def = project.toolkit?.[id];
  if (!def) return false;
  const lib = toolLibrary();
  lib[id] = { def: structuredClone(def), assets: abilityAssets(project, def), savedAt: Date.now() };
  try {
    localStorage.setItem(TOOL_LIB_KEY, JSON.stringify(lib));
    return true;
  } catch {
    alert('Kho đồ nghề đầy (bộ nhớ trình duyệt) - xoá bớt.');
    return false;
  }
}
function addToolFromLibrary(project, id) {
  const it = toolLibrary()[id];
  if (!it) return;
  project.assets ??= {};
  for (const [k, a] of Object.entries(it.assets ?? {})) project.assets[k] ??= a;
  project.toolkit ??= {};
  project.toolkit[id] = structuredClone(it.def);
}
/** Danh sách theo đường dẫn ô, tính từ danh sách gốc (kỹ năng hoặc đồ nghề đang sửa). */
function listIn(root, path) {
  let list = root;
  const k = path ? path.split('.') : [];
  for (let i = 0; i < k.length; i += 2) {
    const x = list?.[Number(k[i])];
    if (!x || !Array.isArray(x[k[i + 1]])) return null;
    list = x[k[i + 1]];
  }
  return list;
}
function slotLabel(root, path) {
  const k = path.split('.');
  let list = root;
  const names = [];
  for (let i = 0; i < k.length; i += 2) {
    const x = list[Number(k[i])];
    names.push(`${TOOLS[x.t].name} → ${TOOLS[x.t].slots[k[i + 1]]}`);
    list = x[k[i + 1]];
  }
  return names.join(' › ');
}
/** Dòng tóm tắt một dụng cụ (hiện khi thu gọn khối). */
function blockSummary(project, x) {
  const sel = (k) => {
    const p = TOOLS[x.t].params.find((q) => q[0] === k);
    return p?.[2] === 'select' ? p[3][x[k]] : x[k];
  };
  switch (x.t) {
    case 'shoot': return `${sel('pattern')} ×${x.count} · ${x.damage} sát thương`;
    case 'area': case 'trap': return `bán kính ${x.radius} · ${x.damage} sát thương`;
    case 'beam': return `dài ${x.length} · ${x.damage} sát thương`;
    case 'chain': return `nảy ${x.count} lần · ${x.damage} sát thương`;
    case 'sticker': return `${STICKERS[x.sprite] ?? SPRITES[x.sprite] ?? project.assets?.[x.sprite]?.name ?? x.sprite} · ${x.duration}s · ${sel('anim')}`;
    case 'fx': return FX_KINDS[x.kind] ?? '';
    case 'sound': return SKILL_SOUNDS[x.name] ?? project.assets?.[x.name?.slice(6)]?.name ?? '';
    case 'wait': return `${x.sec} giây`;
    case 'repeat': return `${x.times} lần, cách ${x.every}s`;
    case 'custom': return `${project.toolkit?.[x.tool]?.name ?? '(chưa chọn)'} · ×${x.power}`;
    case 'code': return String(x.src).split('\n')[0].slice(0, 40);
    default: return TOOLS[x.t].params.slice(0, 2).map((p) => `${p[1]} ${sel(p[0])}`).join(' · ');
  }
}

// ---------------------------------------------------------------- giao diện
export function forgePanel(host, project, changed, { go, onTest } = {}) {
  project.abilities ??= {};
  project.toolkit ??= {};
  const abilities = project.abilities;
  const toolkit = project.toolkit;
  const redraw = () => forgePanel(host, project, changed, { go, onTest });
  if (state.id && !abilities[state.id]) state.id = null;
  if (state.editTool && !toolkit[state.editTool]) state.editTool = null;
  state.id ??= Object.keys(abilities)[0] ?? null;
  state.collapsed ??= new Set();
  setSelection('ability', state.id);
  for (const [id, x] of Object.entries(abilities)) if (!Array.isArray(x.actions)) abilities[id] = cleanAbility(x); // kỹ năng kiểu cũ → hộp đồ nghề
  if (state.id && abilities[state.id]) abilities[state.id] = cleanAbility(abilities[state.id]); // dữ liệu sửa tay / nhập file: đủ ô lồng
  const td = project.genre === 'topdown';
  const a = state.editTool ? null : abilities[state.id];
  const tool = state.editTool ? toolkit[state.editTool] : null;
  if (tool) tool.actions = (tool.actions ?? []).map((x) => cleanTool(x)).filter(Boolean);
  /** Danh sách gốc đang chỉnh: chương trình của kỹ năng hoặc của đồ nghề đang sửa. */
  const root = tool ? tool.actions : a?.actions;
  if (root && !listIn(root, state.slot)) state.slot = '';
  const save = (structural = false) => {
    if (a && abilities[state.id]) abilities[state.id] = cleanAbility(abilities[state.id]);
    if (tool) tool.actions = tool.actions.map((x) => cleanTool(x)).filter(Boolean);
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
      state.editTool = null;
    }
    return id;
  };
  const newCodeTool = () => {
    const id = `dn-${uid()}`;
    toolkit[id] = cleanToolDef({ name: 'Cơ chế mới', icon: '🧬', desc: '', mode: 'code', code: CODE_TOOL_START, params: [{ k: 'damage', label: 'Sát thương', min: 0, max: 200, step: 1, def: 20 }, { k: 'count', label: 'Số lượng', min: 1, max: 20, step: 1, def: 5 }] });
    state.editTool = id;
    state.slot = '';
    state.mixMode = false;
    syncForgeSkills(project);
    changed('abilities');
    return id;
  };
  const soundOptions = { '': '(không)', ...SKILL_SOUNDS, ...Object.fromEntries(Object.entries(project.assets ?? {}).filter(([, x]) => x.kind === 'sound').map(([id, x]) => [`asset:${id}`, `🎵 ${x.name}`])) };
  const enemyOptions = { '': '(cùng loại / theo vùng)', ...Object.fromEntries(Object.entries(project.enemies).map(([id, e]) => [id, e.name])) };
  const spriteItems = () => [
    ...Object.entries(STICKERS).map(([v, l]) => ({ value: v, label: l })),
    ...Object.entries(SPRITES).map(([v, l]) => ({ value: v, label: l })),
    ...imageAssets(project).map(([id, x]) => ({ value: id, label: `🎨 ${x.name}` })),
    ...LIBRARY.slice(0, 40).map((e) => ({ value: `lib:${e.id}`, label: e.name })),
  ];
  const userBadge = (ab) => (ab.owner === 'env' ? '🌋' : `${ab.users.hero ? '🧍' : ''}${ab.users.enemies.length ? `👹${ab.users.enemies.length > 1 ? `×${ab.users.enemies.length}` : ''}` : ''}` || '⚠');

  // ---- khung cố định 3 cột: khung xem trực tiếp KHÔNG tải lại khi sửa
  let shell = host.querySelector(':scope > .forge-shell');
  if (!shell) {
    shell = h('div', { class: 'forge-shell' },
      h('aside', { class: 'side fs-tools', id: 'forge-toolbox' }),
      h('section', { class: 'fs-main' }),
      h('aside', { class: 'side right fs-preview' }, h('div', { class: 'fs-ph' }), h('div', { class: 'fs-stage', id: 'forge-stage' }), h('div', { class: 'fs-pb' })));
    host.replaceChildren(shell);
  }
  const toolsCol = shell.querySelector(':scope > .fs-tools');
  const mainCol = shell.querySelector(':scope > .fs-main');
  const prevCol = shell.querySelector(':scope > .fs-preview');

  // ================================================================ cột trái: 🧰 hộp đồ nghề (thẻ kéo thả)
  const slotHit = root ? inHit(state.slot) : false;
  const addTool = (t) => {
    const list = root && listIn(root, state.slot);
    if (!list) return;
    if (TOOLS[t]?.group === 'target' && !slotHit && !confirm(`"${TOOLS[t].name}" chỉ có tác dụng trong ô "khi trúng mục tiêu". Vẫn lắp vào đây?`)) return;
    list.push(t.startsWith('custom:') ? newTool('custom', { tool: t.slice(7) }) : newTool(t));
    save(true);
  };
  const toolCard = (key, icon, name, desc, group, extra = null) => {
    const b = h('button', { type: 'button', class: `fs-tool g-${group}${group === 'target' && !slotHit ? ' dim' : ''}`, 'data-tool': key, draggable: 'true', title: `${desc || name}\n(bấm để lắp vào ô đang chọn, hoặc kéo thả vào chỗ muốn lắp)`, disabled: !root, onclick: () => addTool(key) },
      h('span', { class: 'fs-tool-icon' }, icon), h('span', { class: 'fs-tool-name' }, name), extra);
    b.addEventListener('dragstart', (e) => {
      e.dataTransfer.setData('text/x-tg-tool', key);
      e.dataTransfer.effectAllowed = 'copy';
    });
    return b;
  };
  const q = norm(state.toolQuery ?? '');
  const match = (txt) => !q || norm(txt).includes(q);
  const search = h('input', { type: 'search', class: 'fs-search', id: 'forge-tool-search', placeholder: 'Tìm dụng cụ (nổ, băng, tàng hình...)', value: state.toolQuery ?? '' });
  search.addEventListener('input', () => {
    state.toolQuery = search.value;
    const keep = search.selectionStart;
    redraw();
    const s2 = document.querySelector('#forge-tool-search');
    s2?.focus();
    s2?.setSelectionRange(keep, keep);
  });
  const lib = toolLibrary();
  const mine = Object.entries(toolkit);
  const sharedOnly = Object.entries(lib).filter(([id]) => !toolkit[id]);
  toolsCol.replaceChildren(
    h('h3', {}, '🧰 Hộp đồ nghề'),
    h('p', { class: 'fs-target small', id: 'forge-target' }, root ? (state.slot ? `▼ Đang lắp vào: ${slotLabel(root, state.slot)}` : '▼ Đang lắp vào: chương trình chính') : 'Tạo / chọn một kỹ năng để lắp.'),
    search,
    // ⭐ đồ nghề của tôi
    h('div', { class: 'fs-group g-mine', id: 'forge-mine' },
      h('div', { class: 'fs-group-head' }, h('strong', {}, '⭐ Đồ nghề của tôi'),
        h('button', { type: 'button', class: 'btn small', id: 'forge-new-tool', title: 'Tạo đồ nghề trống rồi lắp dụng cụ vào', onclick: () => {
          const name = prompt('Tên đồ nghề mới:', 'Đồ nghề của tôi');
          if (!name?.trim()) return;
          const id = `dn-${uid()}`;
          toolkit[id] = { name: name.trim().slice(0, 40), icon: '⭐', desc: '', actions: [] };
          state.editTool = id;
          state.slot = '';
          save(true);
        } }, '＋')),
      ...mine.filter(([, d]) => match(`${d.name} ${d.desc}`)).map(([id, d]) => h('div', { class: 'fs-mine-row' },
        toolCard(`custom:${id}`, d.icon ?? '⭐', d.name, d.desc, 'mine'),
        h('button', { type: 'button', class: 'icon', title: 'Sửa đồ nghề (lắp lại dụng cụ bên trong)', 'data-edit-tool': id, onclick: () => ((state.editTool = id), (state.slot = ''), redraw()) }, '✏'),
        h('button', { type: 'button', class: 'icon', title: 'Lưu vào kho dùng chung mọi game', onclick: () => saveToolToLibrary(project, id) && (alert(`Đã lưu đồ nghề "${d.name}" vào kho - game khác dùng được.`), redraw()) }, lib[id] ? '✓' : '💾'))),
      ...sharedOnly.filter(([, it]) => match(it.def.name)).map(([id, it]) => h('div', { class: 'fs-mine-row shared' },
        h('span', { class: 'grow small' }, `${it.def.icon ?? '⭐'} ${it.def.name}`, h('small', { class: 'muted' }, ' · trong kho')),
        h('button', { type: 'button', class: 'btn small', title: 'Thêm vào game này', 'data-tool-lib-add': id, onclick: () => (addToolFromLibrary(project, id), save(true)) }, '＋'))),
      !mine.length && !sharedOnly.length ? h('p', { class: 'muted small' }, 'Tự tạo đồ nghề: gom một khối / cả chương trình bằng nút ⭐, bấm ＋ để lắp từ đầu, hoặc nhờ AI tạo bên dưới.') : null,
      h('details', { class: 'fs-ai-tool' },
        h('summary', {}, '🤖 AI tạo đồ nghề mới'),
        (() => { const t = h('textarea', { id: 'forge-ai-tool', rows: 2, placeholder: 'Ví dụ: hố đen hút kẻ địch vào giữa rồi nổ tung' }, state.toolDesc ?? ''); t.addEventListener('input', () => (state.toolDesc = t.value)); return t; })(),
        h('div', { class: 'row tight-row' },
          h('button', { type: 'button', class: 'btn small primary', id: 'forge-ai-tool-run', disabled: state.aiBusy, title: 'AI ghép các dụng cụ có sẵn thành đồ nghề', onclick: () => aiTool() }, state.aiBusy ? '⏳…' : '✨ Ghép đồ nghề'),
          h('button', { type: 'button', class: 'btn small', id: 'forge-ai-mech-new', disabled: state.aiBusy, title: 'AI viết mã cho một cơ chế mới hoàn toàn', onclick: () => { const id = newCodeTool(); state.mechDesc = state.toolDesc; aiMechanic(toolkit[id]); } }, '🧬 Cơ chế mới')))),
      h('button', { type: 'button', class: 'btn small fs-build', id: 'forge-new-mech', title: 'Tự xây một cơ chế mới hoàn toàn bằng mã (có AI giúp)', onclick: () => { newCodeTool(); redraw(); } }, '🧬 Xây cơ chế mới (mã + AI)'),
    ...Object.entries(TOOL_GROUPS).filter(([g]) => g !== 'mine').map(([g, gl]) => {
      const list = Object.entries(TOOLS).filter(([k, t]) => t.group === g && k !== 'custom' && match(`${t.name} ${t.desc}`));
      if (!list.length) return null;
      return h('div', { class: `fs-group g-${g}` },
        h('div', { class: 'fs-group-head' }, h('strong', {}, gl), g === 'target' ? h('small', { class: 'muted' }, 'trong ô "khi trúng"') : null),
        h('div', { class: 'fs-tools-grid' }, ...list.map(([k, t]) => toolCard(k, t.icon, t.name, t.desc, g))));
    }),
  );

  // ================================================================ cột giữa: chương trình kỹ năng
  const card = (num, title, ...children) => h('section', { class: 'card forge-step' }, h('h3', {}, num ? h('span', { class: 'forge-n' }, String(num)) : null, title), ...children);
  /** Ảnh biểu tượng của kỹ năng (cung / dao / bom, emoji, hình vẽ sẵn, hình tự vẽ). */
  const abilityIcon = (ab, size = 34) => spriteThumb(project, ab.icon === 'bow' ? 'arrow' : ab.icon === 'knives' ? 'knife' : ab.icon || 'arrow', size);
  // ---- thanh chọn kỹ năng
  const abilityBar = h('div', { class: 'fs-bar' },
    ...Object.entries(abilities).map(([id, ab]) => {
      const chip = h('button', { type: 'button', class: `fs-chip${id === state.id && !tool ? ' active' : ''}${ab.on === false ? ' off' : ''}`, 'data-ability': id, title: ab.desc || ab.name, onclick: () => ((state.id = id), (state.slot = ''), (state.editTool = null), redraw()) },
        abilityIcon(ab, 20), h('span', { class: 'forge-item-name' }, ab.name), h('span', { class: 'fs-chip-icons' }, summary(ab.actions).slice(0, 4)), h('small', {}, userBadge(ab)));
      return chip;
    }),
    h('details', { class: 'fs-new' },
      h('summary', { class: 'btn small primary', id: 'forge-new' }, '＋ Kỹ năng'),
      h('div', { class: 'fs-new-menu' },
        h('button', { type: 'button', class: 'btn small', 'data-forge-new': 'char', onclick: () => (add(newAbility('hero', { actions: [] })), save(true)) }, '🧍👹 Trống - cho nhân vật / kẻ địch'),
        h('button', { type: 'button', class: 'btn small', 'data-forge-new': 'env', onclick: () => (add(newAbility('env', { actions: [] })), save(true)) }, '🌋 Trống - cho môi trường'),
        h('strong', { class: 'small' }, '🪑 Đồ đóng sẵn (mẫu):'),
        h('div', { class: 'chips' }, ...PRESETS.map(([label, ab]) => h('button', { type: 'button', class: 'chip', 'data-forge-preset': label, onclick: () => (add(ab), save(true)) }, label))),
        (() => {
          const libs = Object.entries(skillLibrary()).sort((x, y) => y[1].savedAt - x[1].savedAt);
          return h('div', { id: 'forge-lib' },
            h('strong', { class: 'small' }, `📚 Kho kỹ năng của tôi (${libs.length}):`),
            ...libs.map(([key, it]) => h('div', { class: 'forge-item', 'data-lib': key },
              h('span', { class: 'grow small' }, it.ability.name),
              h('button', { type: 'button', class: 'btn small', 'data-lib-add': key, title: 'Thêm vào game này', onclick: () => { const id = addFromLibrary(project, key); if (id) { state.id = id; state.slot = ''; state.editTool = null; changed('abilities'); redraw(); } } }, '＋'),
              h('button', { type: 'button', class: 'btn small danger', title: 'Xoá khỏi kho', onclick: () => confirm(`Xoá "${it.ability.name}" khỏi kho?`) && (removeFromLibrary(key), redraw()) }, '🗑'))),
            !libs.length ? h('p', { class: 'muted small' }, 'Bấm "💾 Lưu vào kho" ở một kỹ năng để dùng ở mọi game.') : null);
        })())),
    h('button', { type: 'button', class: `btn small${state.mixMode ? ' on' : ''}`, id: 'forge-mix-mode', title: 'Mở bàn trộn: chọn 2-4 kỹ năng để trộn thành kỹ năng mới', onclick: () => ((state.mixMode = !state.mixMode), (state.editTool = null), redraw()) }, state.mixMode ? '✕ Đóng bàn trộn' : '🔀 Trộn kỹ năng'),
  );

  // ---- sửa thông số là thấy ngay: kéo thanh trượt → khung xem cập nhật + tung chiêu luôn
  const liveSave = () => {
    clearTimeout(state.liveT);
    state.liveT = setTimeout(() => {
      if (tool) tool.actions = tool.actions.map((y) => cleanTool(y)).filter(Boolean);
      syncForgeSkills(project);
      changed('abilities');
      labRefresh(project);
      clearTimeout(state.castT);
      state.castT = setTimeout(labCastNow, 380);
    }, 90);
  };
  /** Chọn file ảnh từ máy → thêm vào hình của game, trả về mã hình (hoặc null). */
  const importImage = () => new Promise((resolve) => {
    const f = h('input', { type: 'file', accept: 'image/png,image/gif,image/jpeg,image/webp' });
    f.addEventListener('change', async () => {
      const before = new Set(Object.keys(project.assets ?? {}));
      const errs = await importFiles(project, [...f.files]);
      if (errs.length) alert(errs.join('\n'));
      resolve(Object.keys(project.assets ?? {}).find((k) => !before.has(k)) ?? null);
    });
    f.click();
  });
  /** Ô chọn hình bằng lưới ảnh + nút ✏ Vẽ / 📥 Nhập ảnh. */
  const imagePicker = (value, onPick, { title = 'Chọn hình', attrs = {}, color = '#ffffff', drawName = 'Hình mới', icons = false, allowNone = false } = {}) => {
    const items = [
      ...(allowNone ? [{ value: '', label: '(không)', preview: () => h('span', { class: 'fx-thumb none' }, '∅') }] : []),
      ...(icons ? [['bow', '🏹 Cung'], ['knives', '🔪 Dao'], ['bomb', '💣 Bom']].map(([v, l]) => ({ value: v, label: l, preview: () => spriteThumb(project, v === 'bow' ? 'arrow' : v === 'knives' ? 'knife' : 'bomb', 40) })) : []),
      ...imageAssets(project).map(([id, x]) => ({ value: id, label: `🎨 ${x.name}`, preview: () => spriteThumb(project, id, 40) })),
      ...Object.entries(STICKERS).map(([v, l]) => ({ value: v, label: l, preview: () => spriteThumb(project, v, 40, color) })),
      ...EMOJI.map((e) => ({ value: `em:${e}`, label: e, preview: () => spriteThumb(project, `em:${e}`, 40) })),
      ...(icons ? [] : Object.entries(SPRITES).map(([v, l]) => ({ value: v, label: l, preview: () => spriteThumb(project, v, 40, color) }))),
      ...LIBRARY.slice(0, 60).map((e) => ({ value: `lib:${e.id}`, label: e.name, preview: () => spriteThumb(project, `lib:${e.id}`, 40) })),
    ];
    const mine = project.assets?.[value]?.kind === 'image';
    return h('span', { class: 'row tight-row img-pick' },
      visualPicker({ value, title, attrs, items, onPick }),
      h('button', { type: 'button', class: 'btn small', 'data-draw-new': attrs['data-param'] ?? 'icon', title: 'Vẽ một hình / hoạt ảnh mới ở Xưởng vẽ (vẽ xong lưu rồi bấm "← Quay lại")', onclick: () => {
        const id = newDrawing(project, drawName);
        onPick(id);
        window.dispatchEvent(new CustomEvent('tg-draw-asset', { detail: { id, back: 'forge' } }));
      } }, '✏ Vẽ'),
      h('button', { type: 'button', class: 'btn small', title: 'Nhập ảnh từ máy (PNG / GIF / JPG; dải nhiều khung tự cắt thành hoạt ảnh)', onclick: async () => { const id = await importImage(); if (id) onPick(id); } }, '📥 Nhập'),
      mine ? h('button', { type: 'button', class: 'btn small', title: 'Sửa hình này ở Xưởng vẽ', onclick: () => window.dispatchEvent(new CustomEvent('tg-draw-asset', { detail: { id: value, back: 'forge' } })) }, '✏ Sửa') : null);
  };
  // ---- trình chỉnh một dụng cụ (thông số chọn bằng hình) + ô lồng (3 giai đoạn) có thả được
  const paramEl = (x, p, owner) => {
    const [k, label, type] = p;
    const set = (v, structural = false) => ((x[k] = v), save(structural));
    let input;
    if (type === 'num') {
      const soft = Math.min(p[4], Math.max(p[6] * 4, Math.abs(x[k]) * 1.5, p[3] + p[5] * 20));
      const rng = h('input', { type: 'range', min: p[3], max: soft, step: p[5], value: x[k], class: 'forge-range', 'data-range': k, title: 'Kéo để xem thay đổi ngay ở khung bên phải' });
      input = h('input', { type: 'number', min: p[3], max: p[4], step: p[5], value: x[k], class: 'forge-num', 'data-param': k });
      rng.addEventListener('input', () => { input.value = rng.value; x[k] = Number(rng.value); liveSave(); });
      input.addEventListener('change', () => { const v = Math.max(p[3], Math.min(p[4], Number(input.value) || 0)); rng.value = v; set(v); labCastNow(); });
      return h('label', { class: 'forge-param' }, h('small', {}, label), h('span', { class: 'num-slide' }, rng, input));
    }
    else if (type === 'pose') input = visualPicker({ value: x[k], title: 'Chọn động tác (xem hình nhân diễn thử)', attrs: { 'data-param': k }, items: Object.entries(POSES).map(([v, l]) => ({ value: v, label: l, preview: () => posePreview(v, 44) })), onPick: (v) => set(v, true) }); else if (type === 'select') input = select(x[k], p[3], (v) => set(v, true), { 'data-param': k });
    else if (type === 'color') input = colorPicker(x[k], (v) => set(v, true));
    else if (type === 'colorOpt') input = colorPicker(x[k], (v) => set(v, true), { allowEmpty: true });
    else if (type === 'fx') input = visualPicker({ value: x[k], title: 'Chọn hiệu ứng hạt (xem chuyển động thật)', attrs: { 'data-param': k }, items: [{ value: '', label: '(không)', preview: () => h('span', { class: 'fx-thumb none' }, '∅') }, ...Object.entries(FX_KINDS).map(([v, l]) => ({ value: v, label: l, preview: () => fxPreview(v, 44) }))], onPick: (v) => set(v, true) });
    else if (type === 'sound') input = h('span', { class: 'row tight-row' }, select(x[k], soundOptions, (v) => (set(v), preview(project, v)), { 'data-param': k }), h('button', { type: 'button', class: 'btn small', title: 'Nghe thử', onclick: () => preview(project, x[k]) }, '🔊'));
    else if (type === 'sprite') {
      if (x.t === 'pose' && x.kind !== 'custom') return null;
      input = imagePicker(x[k], (v) => set(v, true), { title: 'Chọn hình (xem trước) - hoặc ✏ vẽ / 📥 nhập ảnh của bạn', attrs: { 'data-param': k }, color: x.color || '#ffffff', drawName: `${owner} - ${TOOLS[x.t].name}`, allowNone: x.t === 'pose' });
    } else if (type === 'enemy') input = select(x[k], enemyOptions, (v) => set(v), { 'data-param': k });
    else if (type === 'ability') input = select(x[k], { '': '(chọn kỹ năng)', ...Object.fromEntries(Object.entries(abilities).filter(([id]) => id !== state.id).map(([id, ab]) => [id, ab.name])) }, (v) => set(v, true), { 'data-param': k });
    else if (type === 'tooldef') input = select(x[k], { '': '(chọn đồ nghề)', ...Object.fromEntries(Object.entries(toolkit).filter(([id]) => id !== state.editTool).map(([id, d]) => [id, `${d.icon ?? '⭐'} ${d.name}`])) }, (v) => set(v, true), { 'data-param': k });
    else if (type === 'code') {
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
    } else {
      input = h('input', { value: x[k], maxlength: 60, 'data-param': k });
      input.addEventListener('change', () => set(input.value));
    }
    return h('label', { class: `forge-param${['color', 'colorOpt', 'sprite', 'pose'].includes(type) ? ' wide' : ''}` }, h('small', {}, label), input);
  };
  const ownerName = tool ? tool.name : a?.name ?? '';
  const dropTo = (el, list, path) => {
    el.addEventListener('dragover', (e) => {
      if (![...e.dataTransfer.types].includes('text/x-tg-tool')) return;
      e.preventDefault();
      e.stopPropagation();
      el.classList.add('drop');
    });
    el.addEventListener('dragleave', () => el.classList.remove('drop'));
    el.addEventListener('drop', (e) => {
      const key = e.dataTransfer.getData('text/x-tg-tool');
      if (!key) return;
      e.preventDefault();
      e.stopPropagation();
      el.classList.remove('drop');
      state.slot = path;
      list.push(key.startsWith('custom:') ? newTool('custom', { tool: key.slice(7) }) : newTool(key));
      save(true);
    });
  };
  const listEl = (list, path) => {
    const el = h('div', { class: `forge-list${state.slot === path ? ' active' : ''}`, 'data-list': path },
      ...list.map((x, i) => blockEl(x, i, list, path, inHit(path))),
      h('button', { type: 'button', class: `forge-add${state.slot === path ? ' active' : ''}`, 'data-slot-add': path, title: 'Chọn ô này - bấm dụng cụ ở Hộp đồ nghề để lắp vào, hoặc kéo thả dụng cụ vào đây', onclick: () => ((state.slot = path), redraw()) },
        state.slot === path ? '▼ Bấm / kéo dụng cụ vào đây' : '＋ lắp vào đây'));
    dropTo(el, list, path);
    return el;
  };
  const blockEl = (x, i, list, path, hitCtx) => {
    const spec = TOOLS[x.t];
    const me = path ? `${path}.${i}` : String(i);
    const bad = spec.group === 'target' && !hitCtx;
    const collapsed = state.collapsed.has(x._k);
    const [advSet, advLabel] = ADVANCED[x.t] ?? [new Set(), ''];
    const hidePose = (k) => x.t === 'pose' && ((x.kind !== 'custom' && ['sprite', 'size', 'hide'].includes(k)) || (k === 'color' && !['glow', 'ghost', 'custom'].includes(x.kind)));
    const params = spec.params.filter((p) => !advSet.has(p[0]) && !hidePose(p[0]) && !(x.t === 'shoot' && p[0] === 'spread' && !['fan', 'rain'].includes(x.pattern))).map((p) => paramEl(x, p, ownerName)).filter(Boolean);
    // cơ chế viết bằng mã: thanh trượt riêng của nó (lưu ở x.args)
    if (x.t === 'custom' && toolkit[x.tool]?.mode === 'code') {
      x.args ??= {};
      for (const q of toolParams(toolkit[x.tool])) {
        x.args[q.k] ??= q.def;
        params.push(paramEl(new Proxy(x, { get: (o, key) => (key === q.k ? o.args[q.k] : o[key]), set: (o, key, v) => ((key === q.k ? (o.args[q.k] = v) : (o[key] = v)), true) }), [q.k, `🧬 ${q.label}`, 'num', q.min, q.max, q.step, q.def], ownerName));
      }
    }
    const adv = advSet.size ? h('details', { class: 'forge-adv' }, h('summary', {}, `thêm thông số (${advLabel})`), h('div', { class: 'forge-params' }, ...spec.params.filter((p) => advSet.has(p[0])).map((p) => paramEl(x, p, ownerName)))) : null;
    const move = (d) => {
      const j = i + d;
      if (j < 0 || j >= list.length) return;
      [list[i], list[j]] = [list[j], list[i]];
      save(true);
    };
    const look = x.sprite ? spriteThumb(project, x.sprite, 26, x.color ?? '#ffffff') : x.kind && FX_KINDS[x.kind] ? fxPreview(x.kind, 26) : null;
    return h('div', { class: `forge-tool g-${spec.group}${bad ? ' bad' : ''}${collapsed ? ' collapsed' : ''}`, 'data-block-path': me, 'data-tool-type': x.t },
      h('div', { class: 'forge-tool-head' },
        h('button', { type: 'button', class: 'icon fold', title: collapsed ? 'Mở khối' : 'Thu gọn khối', 'data-fold': me, onclick: () => (collapsed ? state.collapsed.delete(x._k) : state.collapsed.add(x._k), redraw()) }, collapsed ? '▸' : '▾'),
        h('span', { class: 'forge-tool-icon' }, x.t === 'custom' ? toolkit[x.tool]?.icon ?? '⭐' : spec.icon), h('strong', {}, x.t === 'custom' ? toolkit[x.tool]?.name ?? spec.name : spec.name),
        look, h('span', { class: 'muted small fs-sum' }, blockSummary(project, x)),
        bad ? h('span', { class: 'warn small' }, ' ⚠ chỉ có tác dụng trong ô "khi trúng mục tiêu"') : null,
        h('span', { class: 'spacer' }),
        h('button', { type: 'button', class: 'icon', title: 'Lên', onclick: () => move(-1) }, '↑'),
        h('button', { type: 'button', class: 'icon', title: 'Xuống', onclick: () => move(1) }, '↓'),
        h('button', { type: 'button', class: 'icon', title: 'Nhân đôi', onclick: () => (list.splice(i + 1, 0, { ...structuredClone(x), _k: undefined }), save(true)) }, '⧉'),
        h('button', { type: 'button', class: 'icon', title: '⭐ Gom khối này thành đồ nghề của tôi (dùng lại ở mọi kỹ năng)', 'data-save-tool': me, onclick: () => {
          const name = prompt('Tên đồ nghề mới (gom từ khối này):', `${spec.name} của tôi`);
          if (!name?.trim()) return;
          toolkit[`dn-${uid()}`] = { name: name.trim().slice(0, 40), icon: TOOLS[x.t].icon, desc: blockSummary(project, x), actions: [structuredClone(x)] };
          save(true);
        } }, '⭐'),
        h('button', { type: 'button', class: 'icon', title: 'Tháo ra', 'data-remove': me, onclick: () => (list.splice(i, 1), (state.slot = ''), save(true)) }, '✕')),
      collapsed ? null : h('div', { class: 'forge-tool-body' },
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
        })));
  };

  /** Trình sửa cơ chế viết bằng mã: thanh trượt riêng + mã + AI viết giúp. */
  function codeToolEditor(t) {
    t.params = toolParams(t);
    const ok = h('small', { class: 'forge-code-ok' });
    const src = h('textarea', { rows: Math.min(22, Math.max(8, String(t.code ?? '').split('\n').length + 2)), class: 'forge-code-src', id: 'tool-code', spellcheck: 'false' }, t.code ?? '');
    const check = () => {
      try {
        new Function('tg', 'caster', 'c', 'P', 'side', src.value);
        ok.textContent = '✓ mã hợp lệ - khung bên phải đang chạy';
        ok.className = 'forge-code-ok good';
        return true;
      } catch (err) {
        ok.textContent = `✕ ${err.message}`;
        ok.className = 'forge-code-ok bad';
        return false;
      }
    };
    src.addEventListener('input', check);
    src.addEventListener('change', () => { t.code = src.value; if (check()) save(); });
    check();
    const pRow = (q, i) => {
      const inp = (key, type = 'number', w = 'num') => {
        const el = h('input', { type, value: q[key], class: w, title: key });
        el.addEventListener('change', () => { t.params[i][key] = type === 'number' ? Number(el.value) : el.value; t.params = toolParams(t); save(true); });
        return el;
      };
      return h('div', { class: 'fs-prow', 'data-tool-param': q.k }, h('code', {}, 'P.'), inp('k', 'text', 'fs-pk'), inp('label', 'text', 'fs-pl'), h('small', {}, 'từ'), inp('min'), h('small', {}, 'đến'), inp('max'), h('small', {}, 'mặc định'), inp('def'),
        h('button', { type: 'button', class: 'icon', title: 'Bỏ thanh trượt này', onclick: () => { t.params.splice(i, 1); save(true); } }, '✕'));
    };
    const aiBox = h('textarea', { id: 'forge-ai-mech', rows: 2, placeholder: 'Mô tả cơ chế: vd "ném 3 quả bom nảy trên đất rồi nổ thành vòng lửa", "đóng băng thời gian 2 giây, kẻ địch đứng im xám lại"' }, state.mechDesc ?? '');
    aiBox.addEventListener('input', () => (state.mechDesc = aiBox.value));
    return h('section', { class: 'card fs-code-tool' },
      h('h3', {}, '🧬 Cơ chế mới - mã'),
      h('div', { class: 'fs-ai-inline' }, aiBox,
        h('button', { type: 'button', class: 'btn primary small', id: 'forge-ai-mech-run', disabled: state.aiBusy, onclick: () => aiMechanic(t) }, state.aiBusy ? '⏳ AI đang viết…' : '🤖 AI viết / sửa cơ chế')),
      state.aiMsg ? h('p', { class: 'small' }, state.aiMsg) : null,
      h('strong', { class: 'small' }, '🎚 Thanh trượt riêng (dùng trong mã là P.khoá; lắp vào kỹ năng thì chỉnh được):'),
      ...t.params.map(pRow),
      h('button', { type: 'button', class: 'btn small', id: 'tool-param-add', onclick: () => { t.params.push({ k: `v${t.params.length + 1}`, label: 'Giá trị mới', min: 0, max: 100, step: 1, def: 10 }); save(true); } }, '＋ Thanh trượt'),
      h('small', { class: 'muted' }, 'Có sẵn: tg (mọi lệnh game), caster (người tung), c.x c.y c.angle c.target (vị trí, hướng, mục tiêu), P (thanh trượt + P.power, P.scale, P.color), side ("player" / "enemy"). Ví dụ: tg.nova({ side, caster, x: c.x, y: c.y, radius: 40 * P.scale, damage: P.damage * P.power }).'),
      src, ok,
      h('details', {}, h('summary', { class: 'small' }, '📚 Lệnh tg hay dùng'), h('pre', { class: 'code-src small' }, MECH_API)));
  }
  let main;
  if (state.mixMode) {
    // ---- bàn trộn: chọn kỹ năng bằng thẻ, xem trước bản trộn ngay ở khung bên phải
    const ids = [...state.mix].filter((id) => abilities[id]);
    main = [h('section', { class: 'card fs-mix', id: 'forge-mix-studio' },
      h('h3', {}, '🔀 Bàn trộn kỹ năng'),
      h('p', { class: 'muted small' }, 'Bấm chọn 2-4 kỹ năng theo thứ tự muốn nối. Khung bên phải chạy thử ngay bản trộn. "Trộn nhanh" nối chương trình thành combo; "AI trộn" lồng dụng cụ vào nhau thành chiêu mới hẳn. Trộn xong vẫn sửa tiếp như mọi kỹ năng.'),
      h('div', { class: 'fs-mix-grid' }, ...Object.entries(abilities).map(([id, ab]) => {
        const order = ids.indexOf(id);
        return h('button', { type: 'button', class: `fs-mix-card${order >= 0 ? ' on' : ''}`, 'data-mix': id, onclick: () => { if (state.mix.has(id)) state.mix.delete(id); else if (state.mix.size < 4) state.mix.add(id); redraw(); } },
          order >= 0 ? h('span', { class: 'fs-mix-n' }, String(order + 1)) : null,
          abilityIcon(ab, 38),
          h('strong', {}, ab.name),
          h('span', { class: 'fs-chip-icons' }, summary(ab.actions).slice(0, 10)),
          h('small', { class: 'muted' }, ab.desc || userBadge(ab)));
      })),
      h('div', { class: 'fs-mix-eq' }, ids.length ? ids.map((id) => abilities[id].name).join('  ＋  ') : 'Chưa chọn kỹ năng nào', ids.length >= 2 ? '  ＝  ✨ kỹ năng mới' : ''),
      h('div', { class: 'row' },
        h('button', { type: 'button', class: 'btn primary', id: 'forge-mix', disabled: ids.length < 2, onclick: () => { add(mixAbilities(ids.map((id) => abilities[id]))); state.mix.clear(); state.mixMode = false; save(true); } }, '🔀 Trộn nhanh (nối thành combo)'),
        h('button', { type: 'button', class: 'btn', id: 'forge-ai-mix', disabled: ids.length < 2 || state.aiBusy, onclick: () => aiMix(ids) }, state.aiBusy ? '⏳ AI đang trộn…' : '🤖 AI trộn sáng tạo'),
        h('button', { type: 'button', class: 'btn small', onclick: () => (state.mix.clear(), redraw()) }, 'Bỏ chọn')),
      state.aiMsg ? h('p', { class: 'small' }, state.aiMsg) : null)];
  } else if (tool) {
    // ---- đang sửa một đồ nghề tự tạo
    main = [
      h('section', { class: 'card fs-tool-editor' },
        h('div', { class: 'forge-head' },
          h('span', { class: 'fs-big-icon' }, tool.icon ?? '⭐'),
          h('input', { class: 'forge-name', id: 'tool-name', value: tool.name, maxlength: 40, onchange: (e) => ((tool.name = e.target.value.trim() || tool.name), save(true)) }),
          h('span', { class: 'spacer' }),
          h('button', { type: 'button', class: 'btn small primary', id: 'tool-done', onclick: () => ((state.editTool = null), (state.slot = ''), redraw()) }, '✓ Xong, về kỹ năng'),
          h('button', { type: 'button', class: 'btn small danger', onclick: () => { if (!confirm(`Xoá đồ nghề "${tool.name}"? (Kỹ năng đang dùng nó sẽ bỏ qua chỗ đó)`)) return; delete toolkit[state.editTool]; state.editTool = null; save(true); } }, '🗑')),
        h('details', { class: 'fs-emoji' }, h('summary', { class: 'small' }, `Biểu tượng: ${tool.icon ?? '⭐'} (bấm để đổi)`),
          h('div', { class: 'fs-emoji-grid' }, ...[...new Set([...TOOL_ICONS, ...EMOJI])].map((ic) => h('button', { type: 'button', class: `chip${tool.icon === ic ? ' active' : ''}`, onclick: () => ((tool.icon = ic), save(true)) }, ic)))),
        h('input', { class: 'forge-desc', placeholder: 'Mô tả đồ nghề (hiện khi rê chuột)', value: tool.desc ?? '', maxlength: 120, onchange: (e) => ((tool.desc = e.target.value), save()) }),
        h('div', { class: 'seg-group' },
          h('button', { type: 'button', class: `seg${tool.mode !== 'code' ? ' active' : ''}`, 'data-tool-mode': 'blocks', onclick: () => { delete tool.mode; save(true); } }, '🧩 Ghép từ dụng cụ'),
          h('button', { type: 'button', class: `seg${tool.mode === 'code' ? ' active' : ''}`, 'data-tool-mode': 'code', onclick: () => { tool.mode = 'code'; tool.code ??= CODE_TOOL_START; tool.params ??= [{ k: 'damage', label: 'Sát thương', min: 0, max: 200, step: 1, def: 20 }, { k: 'count', label: 'Số lượng', min: 1, max: 20, step: 1, def: 5 }]; save(true); } }, '🧬 Cơ chế mới (viết mã)')),
        h('p', { class: 'muted small' }, tool.mode === 'code'
          ? '🧬 Cơ chế mới hoàn toàn: tự viết mã (hoặc nhờ AI) - làm được mọi thứ dụng cụ có sẵn chưa có. Thêm thanh trượt riêng (P.<khoá>) để chỉnh khi lắp vào kỹ năng. Khung bên phải đang thử cơ chế này.'
          : '⭐ Đồ nghề = một nhóm dụng cụ đóng gói lại. Lắp nó vào bất kỳ kỹ năng nào ở ngăn "⭐ Đồ nghề của tôi", chỉnh Sức mạnh (×), Độ lớn (×), Đổi màu cho từng lần dùng. Khung bên phải đang thử đồ nghề này.')),
      tool.mode === 'code' ? codeToolEditor(tool) : card(null, '🛠 Bên trong đồ nghề', listEl(tool.actions, '')),
    ];
  } else if (!a) {
    main = [h('div', { class: 'forge-empty fs-hero' },
      h('h2', {}, '🧰 Xưởng kỹ năng'),
      h('p', {}, 'Lắp dụng cụ (cột trái) thành chương trình kỹ năng (giữa) - khung bên phải chạy kỹ năng ngay khi bạn lắp. Tự tạo đồ nghề riêng bằng ⭐, nhờ AI cho ý tưởng chưa có.'),
      h('div', { class: 'row' },
        h('button', { type: 'button', class: 'btn primary', onclick: () => (add(newAbility('hero', { actions: [newTool('pose'), newTool('sound', { name: 'magic' })] })), save(true)) }, '＋ Kỹ năng mới cho nhân vật'),
        h('button', { type: 'button', class: 'btn', onclick: () => (add(newAbility('env', { actions: [] })), save(true)) }, '🌋 Kỹ năng môi trường')),
      h('div', { class: 'fs-preset-grid' }, ...PRESETS.map(([label, ab]) => h('button', { type: 'button', class: 'fs-preset', 'data-forge-preset': label, onclick: () => (add(ab), save(true)) }, h('strong', {}, label), h('small', { class: 'muted' }, ab.desc)))))];
  } else {
    // ---- ai dùng · khi nào (gọn, mở ra khi cần)
    const who = [h('div', { class: 'seg-group' },
      h('button', { type: 'button', class: `seg${a.owner !== 'env' ? ' active' : ''}`, 'data-forge-owner': 'char', onclick: () => { a.owner = 'char'; a.trigger.type = 'key'; save(true); } }, '🧍👹 Nhân vật / kẻ địch'),
      h('button', { type: 'button', class: `seg${a.owner === 'env' ? ' active' : ''}`, 'data-forge-owner': 'env', onclick: () => { a.owner = 'env'; a.trigger.type = 'timer'; save(true); } }, '🌋 Môi trường'))];
    const tiles = Object.entries(project.code?.tiles ?? {});
    if (a.owner !== 'env') {
      const chip = (key, label, on, toggle) => h('button', { type: 'button', class: `chip${on ? ' active' : ''}`, 'data-forge-user': key, onclick: () => (toggle(), save(true)) }, `${on ? '✓ ' : ''}${label}`);
      who.push(h('div', { class: 'chips' },
        chip('hero', `🧍 ${project.hero.name}`, a.users.hero, () => (a.users.hero = !a.users.hero)),
        ...Object.entries(project.enemies).map(([id, e]) => chip(`enemy:${id}`, `👹 ${e.name}`, a.users.enemies.includes(id), () => (a.users.enemies = a.users.enemies.includes(id) ? a.users.enemies.filter((y) => y !== id) : [...a.users.enemies, id])))),
        !a.users.hero && !a.users.enemies.length ? h('p', { class: 'warn small' }, '⚠ Chưa gán cho ai - kỹ năng sẽ không xuất hiện trong game.') : null);
    } else if (['touch', 'use'].includes(a.trigger.type)) {
      who.push(tiles.length
        ? field('Ô cơ chế tự tạo', select(a.tile ?? '', { '': '(chọn ô)', ...Object.fromEntries(tiles.map(([ch, t]) => [ch, `${ch} · ${t.name}`])) }, (v) => ((a.tile = v || null), save())))
        : h('p', { class: 'warn small' }, 'Chưa có ô cơ chế tự tạo. ', h('button', { type: 'button', class: 'btn small', onclick: () => window.dispatchEvent(new CustomEvent('tg-open-code', { detail: 'tile/new' })) }, '＋ Tạo ô cơ chế')));
    } else who.push(field('Ở vùng đất', select(a.biome ?? 'all', { all: 'Mọi vùng', ...Object.fromEntries(project.biomes.map((b) => [b.id, b.name])) }, (v) => ((a.biome = v), save()))));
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
    let boundKey = '';
    if (a.owner !== 'env' && a.users.hero) {
      project.hero.slots = { ...SLOT_DEF, ...(project.hero.slots ?? {}) };
      boundKey = Object.entries(project.hero.slots).find(([, b]) => b === `ability:${state.id}`)?.[0] ?? '';
      when.push(field('⌨ Gắn vào nút của nhân vật', select(boundKey, { '': '(không gắn - dùng theo "khi nào")', J: 'Nút J', K: 'Nút K', L: 'Nút L', U: 'Nút U', I: 'Nút I', O: 'Nút O' }, (k) => {
        for (const [key, b] of Object.entries(project.hero.slots)) if (b === `ability:${state.id}`) project.hero.slots[key] = SLOT_DEF[key];
        if (k) project.hero.slots[k] = `ability:${state.id}`;
        changed('hero');
        redraw();
      }, { id: 'forge-bind' })));
      if (a.trigger.type === 'key') {
        when.push(h('div', { class: 'row' },
          project.hero.startSkill === state.id ? h('span', { class: 'ok-line small' }, '✓ Là kỹ năng phím K ban đầu') : h('button', { type: 'button', class: 'btn small', id: 'forge-equip', onclick: () => ((project.hero.startSkill = state.id), changed('hero'), redraw()) }, 'Dùng làm kỹ năng phím K ban đầu'),
));
      }
    }
    const whoLine = a.owner === 'env' ? `🌋 Môi trường · ${TRIGGERS.env[a.trigger.type]?.[0]}` : `${a.users.hero ? `🧍 ${project.hero.name}` : ''}${a.users.enemies.length ? ` · 👹 ${a.users.enemies.map((e) => project.enemies[e]?.name).join(', ')}` : ''} · ${a.users.hero ? TRIGGERS.hero[a.trigger.type]?.[0] : TRIGGERS.enemy[a.etrigger.type]?.[0]}${boundKey ? ` · nút ${boundKey}` : ''}`;
    const mods = compileAbility(a, state.id, project);
    const code = mods[0] ?? { kind: 'game', id: state.id, path: '', code: '// (chưa gán cho ai)' };
    const codeText = mods.map((m) => (mods.length > 1 ? `// ===== ${m.kind === 'enemy' ? `kẻ địch ${project.enemies[m.id]?.name}` : m.kind === 'skill' || m.kind === 'hero' ? 'nhân vật chính' : 'môi trường'} =====\n${m.code}` : m.code)).join('\n') || code.code;
    main = [
      h('section', { class: 'card fs-head-card' },
        h('div', { class: 'forge-head' },
          h('span', { class: 'fs-icon-pick', title: 'Biểu tượng kỹ năng (hiện trên thanh kỹ năng trong game)' }, imagePicker(a.icon, (v) => ((a.icon = v || 'bow'), save(true)), { title: 'Biểu tượng kỹ năng - chọn, ✏ vẽ hoặc 📥 nhập ảnh', attrs: { id: 'forge-icon' }, drawName: `Biểu tượng - ${a.name}`, icons: true })),
          h('input', { class: 'forge-name', id: 'forge-name', value: a.name, maxlength: 40, onchange: (e) => ((a.name = e.target.value.trim() || a.name), save(true)) }),
          h('label', { class: 'check small', title: 'Tắt để tạm không dùng' }, (() => { const c = h('input', { type: 'checkbox' }); c.checked = a.on !== false; c.addEventListener('change', () => ((a.on = c.checked), save(true))); return c; })(), 'Bật'),
          h('span', { class: 'spacer' }),
          h('button', { type: 'button', class: 'btn small primary', id: 'forge-test', title: 'Mở to ở trang Chơi thử', onclick: () => (save(), onTest?.()) }, '▶ Chơi thử to'),
          h('button', { type: 'button', class: 'btn small', title: 'Nhân bản', onclick: () => (add({ ...structuredClone(a), name: `${a.name} 2` }), save(true)) }, '⧉'),
          h('button', { type: 'button', class: 'btn small', id: 'forge-save-lib', title: 'Lưu vào kho dùng chung mọi game', onclick: () => saveToLibrary(project, state.id) && (alert(`Đã lưu "${a.name}" vào 📚 Kho kỹ năng - mở game khác là lấy ra dùng được.`), redraw()) }, '💾 Kho'),
          h('button', { type: 'button', class: 'btn small', id: 'forge-save-tool', title: '⭐ Gom cả chương trình thành đồ nghề của tôi', onclick: () => {
            const name = prompt('Tên đồ nghề (gom cả chương trình kỹ năng này):', a.name);
            if (!name?.trim()) return;
            toolkit[`dn-${uid()}`] = { name: name.trim().slice(0, 40), icon: '⭐', desc: a.desc, actions: structuredClone(a.actions) };
            save(true);
          } }, '⭐ Thành đồ nghề'),
          h('button', { type: 'button', class: 'btn small danger', title: 'Xoá kỹ năng', onclick: () => { if (!confirm(`Xoá kỹ năng "${a.name}"?`)) return; delete abilities[state.id]; state.id = null; save(true); } }, '🗑')),
        h('input', { class: 'forge-desc', placeholder: 'Mô tả ngắn (hiện khi nhặt kỹ năng)', value: a.desc, maxlength: 200, onchange: (e) => ((a.desc = e.target.value), save()) }),
        a.ejected ? h('div', { class: 'banner' }, '✍ Kỹ năng này đã chuyển thành mã - đang chạy theo file ở Xưởng mã. ', h('button', { type: 'button', class: 'btn small', onclick: () => window.dispatchEvent(new CustomEvent('tg-open-code', { detail: ejectPath(code, state.id) })) }, 'Mở mã'), h('button', { type: 'button', class: 'btn small', onclick: () => ((a.ejected = false), save(true)) }, 'Dùng lại bản lắp ghép')) : null,
        h('details', { class: 'fs-who', open: state.whoOpen ?? false, ontoggle: (e) => (state.whoOpen = e.target.open) },
          h('summary', {}, h('strong', {}, 'Ai dùng · khi nào: '), h('span', { class: 'muted' }, whoLine)),
          h('div', { class: 'forge-top' }, card(1, 'Ai dùng', ...who), card(2, 'Khi nào', ...when)))),
      card(null, h('span', {}, '🛠 Chương trình kỹ năng ', h('small', { class: 'muted' }, '- chạy từ trên xuống; khối có ô ↳ lồng được dụng cụ khác (GĐ1 trước va chạm · GĐ2 va chạm · GĐ3 tàn ảnh)')),
        listEl(a.actions, '')),
      h('details', { class: 'card forge-code' },
        h('summary', {}, '</> Mã sinh ra (can thiệp sâu)'),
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
    ];
  }
  mainCol.replaceChildren(abilityBar, ...main);

  // ================================================================ cột phải: ▶ xem trực tiếp + kiểm tra + AI
  const ph = prevCol.querySelector('.fs-ph');
  const auto = h('input', { type: 'checkbox', id: 'lab-auto' });
  auto.checked = labOpts.auto;
  auto.addEventListener('change', () => ((labOpts.auto = auto.checked), labRefresh(project)));
  const every = h('input', { type: 'number', min: 0.3, max: 10, step: 0.1, value: labOpts.every, class: 'num', title: 'Tung chiêu mỗi … giây' });
  every.addEventListener('change', () => ((labOpts.every = Math.max(0.3, Math.min(10, Number(every.value) || 1.6))), labRefresh(project)));
  ph.replaceChildren(
    h('strong', {}, tool ? `▶ Thử đồ nghề "${tool.name}"` : a ? `▶ Xem trực tiếp: ${a.name}` : '▶ Xem trực tiếp'),
    h('div', { class: 'row tight-row' },
      h('button', { type: 'button', class: 'btn small primary', id: 'forge-cast', onclick: () => labCastNow() }, '⚡ Tung ngay'),
      h('label', { class: 'check small' }, auto, 'Tự tung mỗi'), every, h('span', { class: 'small muted' }, 's'),
      h('span', { class: 'seg-group lab-view' }, ...[['platformer', '🏃'], ['topdown', '🧭']].map(([v, l]) => h('button', { type: 'button', class: `seg${(labOpts.view ?? project.genre) === v ? ' active' : ''}`, 'data-lab-view': v, title: v === 'platformer' ? 'Xem ở bản đồ màn hình ngang' : 'Xem ở bản đồ đi tự do (nhìn từ trên)', onclick: () => { labOpts.view = v === project.genre ? null : v; redraw(); } }, l)))));
  const stage = prevCol.querySelector('.fs-stage');
  if (root) mountLabPreview(stage, project);
  else stage.replaceChildren(h('p', { class: 'muted small fs-stage-empty' }, 'Chọn hoặc tạo một kỹ năng - khung này sẽ chạy kỹ năng ngay khi bạn lắp.'));
  const checks = a ? abilityChecks(a) : [];
  const prompt2 = h('textarea', { id: 'forge-ai-prompt', rows: 2, placeholder: 'Ví dụ: kỹ năng kiếm hiệp; phép băng giá; quái độc; bẫy núi lửa' }, state.prompt);
  prompt2.addEventListener('input', () => (state.prompt = prompt2.value));
  slotKeys(prompt2);
  const promptEl = prompt2;
  prevCol.querySelector('.fs-pb').replaceChildren(
    a ? h('section', { class: `card forge-checks${checks.length ? '' : ' ok'}`, id: 'forge-checks' },
      checks.length ? h('div', {},
        h('strong', {}, `🔍 Còn ${checks.length} chỗ nên thêm cho đẹp`),
        ...checks.map(([text, fix], i) => h('div', { class: 'forge-check' }, h('span', { class: 'grow' }, `• ${text}`), h('button', { type: 'button', class: 'btn small', 'data-check-fix': i, onclick: () => { fix(a); save(true); } }, 'Thêm'))),
        h('button', { type: 'button', class: 'btn small primary', id: 'forge-fix-all', onclick: () => { for (const [, fix] of abilityChecks(a)) fix(a); save(true); } }, '✓ Thêm tất cả'))
        : h('strong', {}, '✓ Đủ âm thanh, hình / hạt, hiệu ứng va chạm và động tác')) : null,
    a ? h('section', { class: 'card forge-ai-edit' },
      h('h3', {}, '🤖 AI làm / sửa kỹ năng này'),
      h('p', { class: 'muted small' }, 'Ý tưởng chưa có dụng cụ? Mô tả - AI lắp dụng cụ và tự viết mã phần còn thiếu, luôn kèm hình, hạt, âm thanh, động tác.'),
      (() => { const t = h('textarea', { id: 'forge-ai-desc', rows: 2, placeholder: 'Ví dụ: tàng hình 5 giây, hiện ra thì đâm lén x3 sát thương kèm vệt chém tím' }, state.desc ?? ''); t.addEventListener('input', () => (state.desc = t.value)); return t; })(),
      h('div', { class: 'row' },
        h('button', { type: 'button', class: 'btn small primary', id: 'forge-ai-make', disabled: state.aiBusy, onclick: () => aiMake() }, state.aiBusy ? '⏳ AI đang làm…' : '✨ AI làm'),
        state.aiDraft ? h('button', { type: 'button', class: 'btn small primary', id: 'forge-ai-apply', onclick: () => {
          const d = state.aiDraft;
          Object.assign(a, { name: d.name, desc: d.desc, actions: d.actions, cooldown: d.cooldown, icon: d.icon });
          if (a.owner !== 'env' && d.owner !== 'env') a.trigger = { ...a.trigger, ...d.trigger };
          state.aiDraft = null;
          save(true);
        } }, '✔ Dùng bản AI') : null),
      state.aiDraft ? h('p', { class: 'small' }, `AI đề xuất: "${state.aiDraft.name}" - ${state.aiDraft.desc}`) : null) : null,
    h('details', { class: 'card' },
      h('summary', {}, h('strong', {}, '🤖 AI gợi ý cả danh sách kỹ năng')),
      h('div', { class: 'chips' }, ...['Kiếm hiệp', 'Phép nguyên tố', 'Khoa học viễn tưởng', 'Quái & trùm', 'Bẫy môi trường'].map((t) => h('button', { type: 'button', class: 'chip', onclick: () => { promptEl.value = `5 kỹ năng phong cách ${t} cho [nhân vật / kẻ địch / môi trường]`; state.prompt = promptEl.value; selectFirstSlot(promptEl); } }, t))),
      promptEl,
      h('button', { type: 'button', class: 'btn primary small', id: 'forge-ai-run', disabled: state.aiBusy, onclick: () => aiSuggest() }, state.aiBusy ? '⏳ AI đang nghĩ…' : '🤖 Gợi ý'),
      h('div', { class: 'forge-ai-list', id: 'forge-ai-list' },
        state.aiMsg ? h('p', { class: 'small' }, state.aiMsg) : null,
        ...state.aiList.map((ab, i) => h('div', { class: 'forge-ai-card' },
          h('strong', {}, `${summary(ab.actions).slice(0, 8)} ${ab.name}`),
          h('small', { class: 'muted' }, ab.desc),
          h('button', { type: 'button', class: 'btn small', 'data-forge-ai-add': i, onclick: () => { add(ab); state.aiList.splice(i, 1); save(true); } }, '＋ Thêm'))))),
  );

  // ================================================================ AI
  function schemaFor(n) {
    const props = { t: { type: 'string', enum: Object.keys(TOOLS).filter((k) => k !== 'custom') } };
    for (const t of Object.values(TOOLS)) for (const p of t.params) props[p[0]] ??= { type: p[2] === 'num' ? 'number' : 'string' };
    const slotsOf = (item) => Object.fromEntries(['fly', 'before', 'hit', 'end', 'do', 'else'].map((s) => [s, { type: 'array', items: item }]));
    const leaf = { type: 'object', properties: { ...props }, required: ['t'] };
    const mid = { type: 'object', properties: { ...props, ...slotsOf(leaf) }, required: ['t'] };
    const top = { type: 'object', properties: { ...props, ...slotsOf(mid) }, required: ['t'] };
    if (n === 'tool') return { type: 'object', properties: { name: { type: 'string' }, icon: { type: 'string' }, desc: { type: 'string' }, actions: { type: 'array', items: top } }, required: ['name', 'actions'] };
    const ability = { type: 'object', properties: {
      name: { type: 'string' }, desc: { type: 'string' }, owner: { type: 'string', enum: Object.keys(OWNERS) },
      trigger: { type: 'object', properties: { type: { type: 'string', enum: [...new Set(Object.values(TRIGGERS).flatMap((x) => Object.keys(x)))] }, every: { type: 'number' }, chance: { type: 'number' }, range: { type: 'number' } }, required: ['type'] },
      cooldown: { type: 'number' }, icon: { type: 'string', enum: ['bow', 'knives', 'bomb'] }, actions: { type: 'array', items: top },
    }, required: ['name', 'desc', 'owner', 'trigger', 'actions'] };
    return n === 1 ? ability : { type: 'object', properties: { abilities: { type: 'array', items: ability } }, required: ['abilities'] };
  }
  function system() {
    const tools = Object.entries(TOOLS).filter(([k]) => k !== 'custom').map(([k, t]) => `${k} = ${t.name} (${TOOL_GROUPS[t.group]}): ${t.desc} [tham số: ${t.params.map((p) => (p[2] === 'num' ? `${p[0]} ${p[3]}-${p[4]}` : p[2] === 'select' ? `${p[0]} ∈ {${Object.keys(p[3]).join(', ')}}` : `${p[0]} (${p[2]})`)).join('; ') || 'không'}]${t.slots ? ` [ô lồng: ${Object.entries(t.slots).map(([sl, l]) => `${sl} = ${l}`).join('; ')}]` : ''}`).join('\n');
    return `Bạn là nhà thiết kế kỹ năng game 2D pixel (thể loại ${td ? 'nhập vai nhìn từ trên xuống' : 'đi cảnh màn hình ngang'}). Kỹ năng được LẮP từ các dụng cụ có sẵn dưới đây (trường "t" = mã dụng cụ), nối tiếp nhau trong "actions" và lồng vào ô (fly / before / hit / end / do / else).
Ai dùng (owner): ${Object.entries(OWNERS).map(([k, o]) => `${k} = ${o.name}`).join('; ')}.
Kích hoạt theo owner: ${Object.entries(TRIGGERS).map(([o, x]) => `${o}: ${Object.entries(x).map(([k, [l]]) => `${k} (${l})`).join(', ')}`).join(' | ')}.
Dụng cụ:
${tools}
Quy tắc: dụng cụ nhóm "Lên mục tiêu trúng" (hurt, knock, pull, stun, slow, burn, lifesteal) chỉ đặt trong ô "hit". Luôn có âm thanh (sound), hình dán (sticker) / hạt (fx), động tác (pose); khi có đạn thì có hiệu ứng ở cả 3 giai đoạn (fly / hit / end). Kết hợp sáng tạo: đạn trúng thì nổ, đạn rơi để lại vùng nguy hiểm, lặp nhiều loạt, nếu máu thấp thì hồi máu... Nếu cần điều dụng cụ chưa làm được thì dùng dụng cụ "code" (src = thân hàm JavaScript; có sẵn tg, caster, c với c.x, c.y, c.angle, c.target). Lệnh tg:
${apiForAI('skill')}
Thêm: tg.player.invisible(giây), tg.player.hidden, tg.pose(caster, kiểu), tg.sticker({ sprite, x, y, size, duration, anim, color }), tg.shot / tg.nova / tg.beam / tg.chain / tg.wall / tg.hazard.
Động tác (pose.kind): ${Object.keys(POSES).join(', ')}. Hình dán: ${Object.keys(STICKERS).join(', ')}, hoặc emoji dạng em:🔥. Hình đạn: ${Object.keys(SPRITES).join(', ')}. Hạt: ${Object.keys(FX_KINDS).join(', ')}. Âm thanh: ${Object.keys(SKILL_SOUNDS).join(', ')}. Màu #rrggbb.
Cân bằng: sát thương 6-40 mỗi dụng cụ, hồi chiêu 0.8-8 giây. Tên 2-4 từ tiếng Việt gợi hình. Mô tả 1 câu.`;
  }
  const notReady = () => {
    state.aiMsg = 'AI chưa sẵn sàng: mở trang 🤖 Trợ lý AI → Cài đặt AI để dán khoá Gemini miễn phí.';
    redraw();
  };
  async function aiMake() {
    if (!aiReady()) return notReady();
    const desc = (state.desc ?? '').trim();
    if (!desc) return;
    state.aiBusy = true;
    redraw();
    try {
      const cur = abilities[state.id];
      const out = await askAI({ system: system(), prompt: `Làm kỹ năng theo mô tả: ${desc}\nNgười dùng: ${cur.owner === 'env' ? 'môi trường' : cur.users?.hero ? 'nhân vật chính' : 'kẻ địch'}.\nKỹ năng hiện tại (có thể sửa / làm lại): ${JSON.stringify({ name: cur.name, actions: cur.actions })}`, schema: schemaFor(1), temperature: 0.8 });
      state.aiDraft = cleanAbility({ ...out, owner: cur.owner === 'env' ? 'env' : 'hero' });
    } catch (err) {
      state.aiMsg = `✕ ${err.message}`;
    }
    state.aiBusy = false;
    redraw();
  }
  async function aiTool() {
    if (!aiReady()) return notReady();
    const desc = (state.toolDesc ?? '').trim();
    if (!desc) return;
    state.aiBusy = true;
    redraw();
    try {
      const out = await askAI({ system: system(), prompt: `Tạo một ĐỒ NGHỀ (nhóm dụng cụ đóng gói, dùng lại được trong nhiều kỹ năng) theo mô tả: ${desc}\nTrả về name (2-3 từ), icon (1 emoji), desc (1 câu) và actions.`, schema: schemaFor('tool'), temperature: 0.8 });
      const id = `dn-${uid()}`;
      toolkit[id] = { name: String(out.name ?? 'Đồ nghề AI').slice(0, 40), icon: String(out.icon ?? '⭐').slice(0, 4), desc: String(out.desc ?? '').slice(0, 120), actions: (out.actions ?? []).map((x) => cleanTool(x)).filter(Boolean) };
      state.editTool = id;
      state.slot = '';
      state.toolDesc = '';
      save();
    } catch (err) {
      state.aiMsg = `✕ ${err.message}`;
    }
    state.aiBusy = false;
    redraw();
  }
  async function aiMechanic(t) {
    if (!aiReady()) return notReady();
    const desc = (state.mechDesc ?? '').trim();
    if (!desc) { state.aiMsg = 'Gõ mô tả cơ chế trước đã.'; return redraw(); }
    state.aiBusy = true;
    state.aiMsg = '';
    redraw();
    try {
      const out = await askAI({ system: `${system()}\nNHIỆM VỤ RIÊNG: viết MÃ JavaScript cho một CƠ CHẾ MỚI (thân hàm, chạy mỗi lần tung chiêu). Biến có sẵn: tg, caster, c (c.x, c.y, c.angle, c.target), P (thanh trượt tự đặt, cùng P.power, P.scale, P.color), side ("player" khi nhân vật dùng - trúng kẻ địch; "enemy" khi kẻ địch dùng). Thêm lệnh: tg.meteor, tg.strike, tg.vortex, tg.boomerang, tg.slam, tg.spikes, tg.decoy, tg.rage(pct, sec), tg.mark(t, pct, sec), tg.bridge(x, y, angle, len, sec, màu), tg.targetsNear(side, x, y, r), tg.pose(caster, kiểu, { sec }). Luôn kèm hình (tg.sticker), hạt (tg.fx), âm thanh (tg.sound). Không dùng vòng lặp vô hạn; muốn kéo dài dùng tg.after / tg.every. Trả về name, icon (1 emoji), desc (1 câu), params (2-5 thanh trượt: k, label, min, max, step, def) và code.`, prompt: `Cơ chế cần làm: ${desc}\nMã hiện tại (có thể sửa / làm lại):\n${t.code ?? ''}`, schema: { type: 'object', properties: { name: { type: 'string' }, icon: { type: 'string' }, desc: { type: 'string' }, params: { type: 'array', items: { type: 'object', properties: { k: { type: 'string' }, label: { type: 'string' }, min: { type: 'number' }, max: { type: 'number' }, step: { type: 'number' }, def: { type: 'number' } }, required: ['k', 'label', 'min', 'max', 'def'] } }, code: { type: 'string' } }, required: ['name', 'code', 'params'] }, temperature: 0.7 });
      try { new Function('tg', 'caster', 'c', 'P', 'side', out.code); } catch (err) { throw new Error(`AI viết mã lỗi (${err.message}) - thử lại hoặc mô tả rõ hơn.`); }
      Object.assign(t, cleanToolDef({ ...out, mode: 'code' }));
      state.aiMsg = `✓ AI đã viết cơ chế "${t.name}" - xem ở khung bên phải, chỉnh thanh trượt hoặc sửa mã.`;
      save();
    } catch (err) {
      state.aiMsg = `✕ ${err.message}`;
    }
    state.aiBusy = false;
    redraw();
  }
  async function aiSuggest() {
    if (!aiReady()) return notReady();
    const req = promptEl.value.trim() || 'Gợi ý 5 kỹ năng đa dạng cho nhân vật, kẻ địch và môi trường';
    if (!slotsOk(req)) return;
    state.aiBusy = true;
    state.aiMsg = '⏳ AI đang tổng hợp kỹ năng…';
    redraw();
    try {
      const out = await askAI({ system: system(), prompt: `Yêu cầu: ${req}\nTrả về 4-6 kỹ năng khác nhau, mỗi cái một ý tưởng rõ ràng.`, schema: schemaFor(5), temperature: 0.9 });
      state.aiList = (out.abilities ?? []).slice(0, 8).map((x) => cleanAbility({ ...x, enemy: Object.keys(project.enemies)[0] })).filter((x) => x.actions.length);
      state.aiMsg = state.aiList.length ? `✓ AI gợi ý ${state.aiList.length} kỹ năng - bấm "＋ Thêm" cái bạn thích.` : 'AI không gợi ý được, thử mô tả khác.';
    } catch (err) {
      state.aiMsg = `✕ ${err.message}`;
    }
    state.aiBusy = false;
    redraw();
  }
  async function aiMix(ids) {
    if (!aiReady()) return notReady();
    state.aiBusy = true;
    redraw();
    try {
      const src = ids.map((id) => JSON.stringify({ ...abilities[id], ejected: undefined }));
      const out = await askAI({ system: system(), prompt: `Trộn các kỹ năng sau thành MỘT kỹ năng mới sáng tạo, kết hợp điểm mạnh và hình ảnh của từng cái (lồng dụng cụ vào nhau, không chỉ nối dài). Đặt tên mới hay.\n${src.join('\n')}`, schema: schemaFor(1), temperature: 0.9 });
      add(cleanAbility({ ...out, enemy: abilities[ids[0]].users?.enemies?.[0] ?? Object.keys(project.enemies)[0] }));
      state.mix.clear();
      state.mixMode = false;
      save();
    } catch (err) {
      state.aiMsg = `✕ ${err.message}`;
    }
    state.aiBusy = false;
    redraw();
  }
}
const CODE_TOOL_START = `// Cơ chế mới: chạy mỗi lần tung chiêu. P.damage, P.count = thanh trượt bên trên.
tg.sound('magic');
for (let i = 0; i < P.count; i++) {
  tg.after(i * 0.12, () => {
    const a = c.angle + (i - (P.count - 1) / 2) * 0.35;
    const x = c.x + Math.cos(a) * 40 * P.scale;
    const y = c.y + Math.sin(a) * 40 * P.scale;
    tg.sticker({ sprite: 'st:star', x, y, size: 1.2 * P.scale, duration: 0.4, anim: 'spin', color: P.color || '#ffd166' });
    tg.nova({ side, caster, x, y, radius: 22 * P.scale, damage: P.damage * P.power, color: P.color || '#ffd166' });
  });
}`;
const MECH_API = `tg.nova({ side, caster, x, y, radius, damage, color, onHit(t) })   nổ vùng
tg.shot({ side, caster, x, y, angle, pattern, count, damage, speed, sprite, color, onHit, onEnd })
tg.beam({ side, caster, x, y, angle, length, width, damage, color })
tg.chain({ side, caster, x, y, count, range, damage, color })
tg.meteor / tg.strike / tg.vortex / tg.boomerang / tg.slam / tg.spikes ({ side, caster, x, y, angle, ... })
tg.sticker({ sprite: 'st:ring' | 'em:🔥' | mã hình tự vẽ, x, y, size, duration, anim, color })
tg.fx('sparks', x, y, 12)   tg.sound('fire')   tg.shake(0.01, 200)   tg.flash('#fff', 90)
tg.after(giây, () => {...})   tg.every(giây, () => {...})   tg.targetsNear(side, x, y, r)
tg.pose(caster, 'spin')   caster.heal(10)   caster.invincible(1)   tg.player.invisible(3)
c.target?.stun(1)  c.target?.slow(0.5, 2)  c.target?.burn(5, 3)  c.target?.knock(200, c.x, c.y)`;
const norm = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').toLowerCase();
