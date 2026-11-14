// Xưởng kỹ năng: kỹ năng = kích hoạt + cách tung chiêu (khối cơ chế) + hiệu ứng lên mục tiêu / bản thân + hoạt ảnh, hạt, âm thanh.
// Dùng cho nhân vật chính, kẻ địch và môi trường. Mỗi kỹ năng được dịch thành mã (giống file ở Xưởng mã) rồi chạy bằng scripting.js,
// nên người làm game có thể "chuyển thành mã" để sửa sâu bất cứ lúc nào.

/** Ai dùng kỹ năng. */
export const OWNERS = {
  hero: { icon: '🧍', name: 'Nhân vật chính', side: 'player' },
  enemy: { icon: '👹', name: 'Kẻ địch / trùm', side: 'enemy' },
  env: { icon: '🌋', name: 'Môi trường (bẫy, thời tiết, ô cơ chế)', side: 'enemy' },
};

/** Kích hoạt theo người dùng: [tên, tham số ('every' giây | 'chance' % | 'range' tầm)]. */
export const TRIGGERS = {
  hero: {
    key: ['Bấm K (thành kỹ năng phím K)', []],
    attack: ['Mỗi lần vung vũ khí (tỉ lệ %)', ['chance']],
    jump: ['Khi nhảy', []],
    hurt: ['Khi bị đánh trúng', []],
    kill: ['Khi hạ một kẻ địch', []],
    timer: ['Tự động mỗi N giây', ['every']],
    lowhp: ['Khi máu dưới 30% (một lần mỗi vùng)', []],
  },
  enemy: {
    timer: ['Mỗi N giây khi người chơi trong tầm', ['every', 'range']],
    hurt: ['Khi bị đánh (tỉ lệ %)', ['chance']],
    rage: ['Khi còn dưới nửa máu (một lần)', []],
    die: ['Khi gục ngã', []],
  },
  env: {
    timer: ['Mỗi N giây (quanh người chơi)', ['every']],
    start: ['Khi bắt đầu vùng', []],
    touch: ['Khi chạm ô cơ chế tự tạo', []],
    use: ['Khi bấm E ở ô cơ chế tự tạo', []],
  },
};
export const TRIGGER_PARAMS = { every: ['Mỗi (giây)', 1, 60, 0.5, 6], chance: ['Tỉ lệ (%)', 1, 100, 1, 30], range: ['Tầm kích hoạt', 40, 400, 10, 200] };

/** Cách tung chiêu (khối cơ chế). params: [khoá, nhãn, min, max, bước, mặc định]. */
export const DELIVERIES = {
  bolt: { icon: '➶', name: 'Đạn thẳng', desc: 'Bắn một (hoặc vài) viên thẳng về phía trước.', params: [['count', 'Số viên', 1, 5, 1, 1], ['speed', 'Tốc độ', 100, 600, 10, 340], ['pierce', 'Xuyên thêm (mục tiêu)', 0, 10, 1, 0], ['homing', 'Đuổi mục tiêu', 0, 8, 0.5, 0]] },
  fan: { icon: '🪭', name: 'Toả hình quạt', desc: 'Nhiều viên toả ra như cánh quạt.', params: [['count', 'Số viên', 2, 12, 1, 5], ['spread', 'Độ toả (độ)', 10, 180, 5, 50], ['speed', 'Tốc độ', 100, 600, 10, 320], ['pierce', 'Xuyên thêm', 0, 10, 1, 0]] },
  ring: { icon: '✺', name: 'Vòng toả ra', desc: 'Bắn ra mọi hướng quanh mình.', params: [['count', 'Số viên', 4, 24, 1, 10], ['speed', 'Tốc độ', 80, 500, 10, 220], ['pierce', 'Xuyên thêm', 0, 10, 1, 0]] },
  rain: { icon: '☄', name: 'Mưa từ trời', desc: 'Đạn rơi từ trên xuống quanh mục tiêu (thiên thạch, mưa tên...).', params: [['count', 'Số viên', 2, 20, 1, 8], ['area', 'Bề rộng vùng', 40, 320, 10, 140], ['speed', 'Tốc độ rơi', 100, 600, 10, 300]] },
  wave: { icon: '🌙', name: 'Kiếm khí / sóng xuyên', desc: 'Một luồng lớn bay xa, xuyên qua mọi kẻ địch.', params: [['speed', 'Tốc độ', 150, 600, 10, 380], ['size', 'Độ lớn', 1, 4, 0.25, 2], ['range', 'Tầm bay', 60, 500, 10, 240]] },
  beam: { icon: '⚡', name: 'Tia tức thì (laze / chưởng thẳng)', desc: 'Một tia trúng ngay mọi mục tiêu trên đường thẳng.', params: [['length', 'Chiều dài', 40, 400, 10, 200], ['width', 'Bề rộng', 4, 40, 2, 10]] },
  nova: { icon: '💥', name: 'Vùng nổ quanh mình', desc: 'Sóng nổ quanh người tung chiêu.', params: [['radius', 'Bán kính', 20, 160, 5, 56], ['delay', 'Báo trước (giây)', 0, 2, 0.1, 0]] },
  chain: { icon: '🌩', name: 'Sét dây chuyền', desc: 'Đánh mục tiêu gần nhất rồi nảy sang mục tiêu kế tiếp.', params: [['count', 'Số lần nảy', 1, 8, 1, 3], ['range', 'Tầm nảy', 40, 260, 10, 140]] },
  dash: { icon: '💨', name: 'Lướt chém', desc: 'Lao nhanh về phía trước, gây sát thương trên đường lướt.', params: [['distance', 'Quãng lướt', 40, 220, 10, 110]] },
  orbit: { icon: '🪐', name: 'Vệ tinh xoay quanh', desc: 'Các quả cầu xoay quanh người tung chiêu, chạm là gây sát thương.', params: [['count', 'Số quả', 1, 8, 1, 3], ['radius', 'Bán kính xoay', 14, 80, 2, 28], ['duration', 'Thời gian (giây)', 1, 20, 0.5, 5]] },
  trap: { icon: '⊛', name: 'Đặt bẫy / mìn', desc: 'Đặt xuống, sau một lúc phát nổ (nhấp nháy báo trước).', params: [['delay', 'Nổ sau (giây)', 0.3, 5, 0.1, 1.2], ['radius', 'Bán kính nổ', 20, 140, 5, 48]] },
  summon: { icon: '👥', name: 'Triệu hồi đồng bọn', desc: 'Gọi thêm kẻ địch (dùng cho kẻ địch / môi trường).', params: [['count', 'Số con', 1, 6, 1, 2]] },
  buff: { icon: '✨', name: 'Chỉ tự cường hoá', desc: 'Không tấn công - chỉ áp hiệu ứng lên bản thân (hồi máu, khiên, tăng tốc).', params: [] },
};

/** Hiệu ứng lên mục tiêu trúng chiêu: [nhãn, min, max, bước, mặc định khi bật, khoá thời gian (nếu có)]. */
export const EFFECTS = {
  knock: ['Đẩy lùi', 20, 400, 10, 160],
  stun: ['Choáng (giây)', 0.1, 3, 0.1, 0.6],
  slow: ['Làm chậm (%)', 10, 90, 5, 50, 'slowTime'],
  burn: ['Đốt / độc (sát thương mỗi giây)', 1, 40, 1, 6, 'burnTime'],
  lifesteal: ['Hút máu (% sát thương)', 5, 100, 5, 30],
  pull: ['Kéo lại gần', 20, 300, 10, 140],
};
export const EFFECT_TIMES = { slowTime: ['trong (giây)', 0.5, 8, 0.5, 2], burnTime: ['trong (giây)', 0.5, 8, 0.5, 3] };
/** Hiệu ứng lên bản thân người tung chiêu. */
export const SELF_EFFECTS = {
  heal: ['Hồi máu', 1, 100, 1, 15],
  shield: ['Bất tử (giây)', 0.2, 5, 0.1, 1.5],
  haste: ['Tăng tốc (%)', 10, 150, 5, 50, 'hasteTime'],
};
export const SELF_TIMES = { hasteTime: ['trong (giây)', 0.5, 10, 0.5, 3] };

/** Hình đạn có sẵn (ngoài hình tự vẽ / thư viện). */
export const SPRITES = { fireball: 'Cầu lửa', orb: 'Quả cầu sáng', arrow: 'Mũi tên', knife: 'Dao', bomb: 'Bom' };
/** Hiệu ứng hạt có sẵn. */
export const FX_KINDS = { magic: 'Phép (xanh sáng)', embers: 'Lửa', sparks: 'Tia lửa', dust: 'Bụi', blood: 'Máu' };
/** Âm thanh có sẵn cho kỹ năng. */
export const SKILL_SOUNDS = { magic: 'Phép thuật', fire: 'Lửa', ice: 'Băng', zap: 'Sét / điện', laser: 'Laze', whoosh: 'Gió / kiếm khí', charge: 'Tụ lực', explode: 'Nổ', arrow: 'Bắn', swing: 'Vung', heavy: 'Đòn nặng', hit: 'Trúng', crit: 'Chí mạng', heal: 'Hồi máu', roar: 'Gầm' };

const num = (v, d, min = -Infinity, max = Infinity) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : d;
};
const str = (v) => JSON.stringify(String(v ?? ''));
const idOk = (s) => /^[\w-]{1,48}$/.test(String(s));

/** Giá trị mặc định của một khối tung chiêu. */
export function deliveryDefaults(type) {
  const d = DELIVERIES[type] ?? DELIVERIES.bolt;
  return { type: DELIVERIES[type] ? type : 'bolt', ...Object.fromEntries(d.params.map(([k, , , , , v]) => [k, v])), sprite: 'fireball', color: '#ff8a3d', size: 1, trail: 'embers' };
}
/** Kỹ năng mới trống. */
export function newAbility(owner = 'hero', extra = {}) {
  return {
    name: 'Kỹ năng mới', desc: '', icon: 'bow', owner,
    enemy: null, biome: 'all', tile: null,
    trigger: { type: owner === 'hero' ? 'key' : owner === 'enemy' ? 'timer' : 'timer', every: 6, chance: 30, range: 200 },
    cooldown: 1.2, damage: 14,
    deliveries: [deliveryDefaults('bolt')],
    effects: {}, self: {},
    fx: { cast: 'magic', hit: 'sparks', shake: 0, flash: '' },
    sound: { cast: 'magic', hit: 'hit' },
    ...extra,
  };
}

/** Làm sạch một kỹ năng (dữ liệu từ AI / file / người dùng). */
export function cleanAbility(a) {
  const base = newAbility(OWNERS[a?.owner] ? a.owner : 'hero');
  const out = { ...base, ...(a && typeof a === 'object' ? a : {}) };
  out.name = String(out.name || 'Kỹ năng').slice(0, 40);
  out.desc = String(out.desc ?? '').slice(0, 200);
  out.icon = ['bow', 'knives', 'bomb'].includes(out.icon) ? out.icon : 'bow';
  const trig = TRIGGERS[out.owner];
  out.trigger = { ...base.trigger, ...(out.trigger ?? {}) };
  if (!trig[out.trigger.type]) out.trigger.type = Object.keys(trig)[0];
  out.cooldown = num(out.cooldown, 1.2, 0.1, 30);
  out.damage = num(out.damage, 14, 0, 999);
  out.deliveries = (Array.isArray(out.deliveries) && out.deliveries.length ? out.deliveries : base.deliveries).slice(0, 3).map((d) => ({ ...deliveryDefaults(d?.type), ...d, type: DELIVERIES[d?.type] ? d.type : 'bolt' }));
  for (const d of out.deliveries) {
    for (const [k, , min, max, , v] of DELIVERIES[d.type].params) d[k] = num(d[k], v, min, max);
    d.size = num(d.size, 1, 0.25, 4);
    d.color = /^#[0-9a-f]{6}$/i.test(d.color) ? d.color : '#ff8a3d';
    if (typeof d.sprite !== 'string' || !d.sprite) d.sprite = 'fireball';
    if (d.trail && !FX_KINDS[d.trail]) d.trail = '';
  }
  const clean = (obj, table, times) => Object.fromEntries(Object.entries(obj && typeof obj === 'object' ? obj : {}).filter(([k, v]) => (table[k] || times[k]) && Number.isFinite(Number(v)) && Number(v) > 0).map(([k, v]) => {
    const t = table[k] ?? times[k];
    return [k, num(v, t[4], t[1], t[2])];
  }));
  out.effects = clean(out.effects, EFFECTS, EFFECT_TIMES);
  out.self = clean(out.self, SELF_EFFECTS, SELF_TIMES);
  out.fx = { cast: FX_KINDS[out.fx?.cast] ? out.fx.cast : '', hit: FX_KINDS[out.fx?.hit] ? out.fx.hit : 'sparks', shake: num(out.fx?.shake, 0, 0, 0.03), flash: /^#[0-9a-f]{6}$/i.test(out.fx?.flash ?? '') ? out.fx.flash : '' };
  const snd = (v) => (typeof v === 'string' && (SKILL_SOUNDS[v] || v.startsWith('asset:')) ? v : '');
  out.sound = { cast: snd(out.sound?.cast), hit: snd(out.sound?.hit) };
  if (out.enemy && !idOk(out.enemy)) out.enemy = null;
  if (out.biome !== 'all' && !idOk(out.biome)) out.biome = 'all';
  if (out.tile && !/^[1-9]$/.test(out.tile)) out.tile = null;
  out.ejected = Boolean(out.ejected);
  return out;
}

/** Mã cho một khối tung chiêu (dùng biến o = tuỳ chọn chung đã có vị trí, hướng, phe, onHit). */
function deliveryCode(d, i, a) {
  const vis = `sprite: ${str(d.sprite)}, color: ${str(d.color)}, size: ${d.size}, trail: ${str(d.trail ?? '')}`;
  const P = (k) => d[k];
  switch (d.type) {
    case 'bolt': return `tg.fan({ ...o, ${vis}, count: ${P('count')}, spread: ${P('count') > 1 ? 0.12 * (P('count') - 1) : 0}, speed: ${P('speed')}, pierce: ${P('pierce')}, homing: ${P('homing')} });`;
    case 'fan': return `tg.fan({ ...o, ${vis}, count: ${P('count')}, spread: ${(P('spread') * Math.PI / 180).toFixed(3)}, speed: ${P('speed')}, pierce: ${P('pierce')} });`;
    case 'ring': return `tg.ringShot({ ...o, ${vis}, count: ${P('count')}, speed: ${P('speed')}, pierce: ${P('pierce')} });`;
    case 'rain': return `tg.rain({ ...o, ${vis}, count: ${P('count')}, area: ${P('area')}, speed: ${P('speed')} });`;
    case 'wave': return `tg.wave({ ...o, ${vis}, speed: ${P('speed')}, scale: ${P('size')}, range: ${P('range')} });`;
    case 'beam': return `tg.beam({ ...o, color: ${str(d.color)}, length: ${P('length')}, width: ${P('width')} });`;
    case 'nova': return `tg.nova({ ...o, color: ${str(d.color)}, radius: ${P('radius')}, delay: ${P('delay')} });`;
    case 'chain': return `tg.chain({ ...o, color: ${str(d.color)}, count: ${P('count')}, range: ${P('range')} });`;
    case 'dash': return `tg.dash({ ...o, color: ${str(d.color)}, distance: ${P('distance')} });`;
    case 'orbit': return `tg.orbit({ ...o, ${vis}, count: ${P('count')}, radius: ${P('radius')}, duration: ${P('duration')} });`;
    case 'trap': return `tg.trap({ ...o, color: ${str(d.color)}, delay: ${P('delay')}, radius: ${P('radius')} });`;
    case 'summon': return a.owner === 'hero' ? '// (triệu hồi chỉ dùng cho kẻ địch / môi trường)' : `tg.summon({ ...o, count: ${P('count')} });`;
    default: return '// chỉ tự cường hoá';
  }
}

/** Mã hàm onHit: hiệu ứng lên mục tiêu trúng chiêu (t = kẻ địch hoặc người chơi). */
function onHitCode(a) {
  const e = a.effects;
  const lines = [];
  if (e.knock) lines.push(`t.knock(${e.knock}, o.x, o.y);`);
  if (e.pull) lines.push(`t.knock(-${e.pull}, o.x, o.y);`);
  if (e.stun) lines.push(`t.stun(${e.stun});`);
  if (e.slow) lines.push(`t.slow(${(1 - e.slow / 100).toFixed(2)}, ${e.slowTime ?? 2});`);
  if (e.burn) lines.push(`t.burn(${e.burn}, ${e.burnTime ?? 3});`);
  if (e.lifesteal) lines.push(`caster?.heal(Math.max(1, Math.round(o.damage * ${e.lifesteal / 100})));`);
  return lines.length ? `(t) => {\n      ${lines.join('\n      ')}\n    }` : 'null';
}

/** Dịch kỹ năng thành mã chạy được. Trả về { kind, id, path, code } (kind/id như file ở Xưởng mã). */
export function compileAbility(a, aid, p) {
  a = cleanAbility(a);
  const side = OWNERS[a.owner].side;
  const self = a.self;
  const selfLines = [];
  if (self.heal) selfLines.push(`caster?.heal(${self.heal});`);
  if (self.shield) selfLines.push(`caster?.invincible(${self.shield});`);
  if (self.haste) selfLines.push(`caster?.haste(${(1 + self.haste / 100).toFixed(2)}, ${self.hasteTime ?? 3});`);
  const castFx = [
    a.sound.cast ? `tg.sound(${str(a.sound.cast)});` : '',
    a.fx.cast ? `tg.fx(${str(a.fx.cast)}, o.x, o.y, 14);` : '',
    a.fx.shake ? `tg.shake(${a.fx.shake}, 180);` : '',
    a.fx.flash ? `tg.flash(${str(a.fx.flash)}, 90);` : '',
  ].filter(Boolean);
  const cast = `/** Tung chiêu "${a.name.replace(/\*\//g, '')}". caster = người tung (nhân vật / kẻ địch), x, y, angle = vị trí và hướng. */
function cast(tg, caster, x, y, angle) {
  const o = {
    side: ${str(side)}, caster, x, y, angle, damage: ${a.damage},
    hitFx: ${str(a.fx.hit)}, hitSound: ${str(a.sound.hit)},
  };
  o.onHit = ${onHitCode(a)};
  ${castFx.join('\n  ')}
  ${a.deliveries.map((d, i) => deliveryCode(d, i, a)).join('\n  ')}
  ${selfLines.join('\n  ')}
}
`;
  const head = `// Kỹ năng "${a.name.replace(/\n/g, ' ')}" - tạo bằng Xưởng kỹ năng (${OWNERS[a.owner].name}).${a.desc ? `\n// ${a.desc.replace(/\n/g, ' ')}` : ''}\n`;
  const T = a.trigger;
  const heroCaster = 'tg.player, tg.player.x, tg.player.y - 4, tg.player.aim';
  if (a.owner === 'hero') {
    if (T.type === 'key') {
      return { kind: 'skill', id: aid, path: `skill/${aid}.js`, code: `${head}${cast}
function use(tg, skill) {
  cast(tg, ${heroCaster});
}
` };
    }
    const hook = { attack: 'attack(tg)', jump: 'jump(tg)', hurt: 'hurt(tg, amount)', kill: 'kill(tg, enemy)', lowhp: 'lowhp(tg)' }[T.type];
    const body = T.type === 'timer'
      ? `function start(tg) {\n  tg.every(${num(T.every, 6, 1, 60)}, () => cast(tg, ${heroCaster}));\n}\n`
      : `function ${hook} {\n  ${T.type === 'attack' ? `if (!tg.chance(${num(T.chance, 30, 1, 100) / 100})) return;\n  ` : ''}const now = tg.time;\n  if (now - (tg.vars.cd_${aid.replace(/\W/g, '_')} ?? -99) < ${a.cooldown}) return;\n  tg.vars.cd_${aid.replace(/\W/g, '_')} = now;\n  cast(tg, ${heroCaster});\n}\n`;
    return { kind: 'hero', id: aid, path: `ability/${aid}.js`, code: `${head}${cast}\n${body}` };
  }
  if (a.owner === 'enemy') {
    const eid = a.enemy && p?.enemies?.[a.enemy] ? a.enemy : Object.keys(p?.enemies ?? {})[0];
    const fire = `cast(tg, e, e.x, e.y - 6, tg.angle(e, tg.player));`;
    const key = `k_${aid.replace(/\W/g, '_')}`;
    let body;
    if (T.type === 'timer') body = `function update(tg, e, dt) {\n  e.data.${key} = (e.data.${key} ?? tg.random(0.6, ${num(T.every, 6, 1, 60)})) - dt;\n  if (e.data.${key} > 0 || !e.active || tg.distance(e, tg.player) > ${num(T.range, 200, 40, 400)}) return;\n  e.data.${key} = ${num(T.every, 6, 1, 60)};\n  ${fire}\n}\n`;
    else if (T.type === 'hurt') body = `function hit(tg, e, dmg) {\n  if (tg.chance(${num(T.chance, 30, 1, 100) / 100}) && tg.time - (e.data.${key} ?? -99) > ${a.cooldown}) {\n    e.data.${key} = tg.time;\n    tg.after(0.05, () => !e.dead && ${fire.replace(/;$/, '')});\n  }\n  return dmg;\n}\n`;
    else if (T.type === 'rage') body = `function update(tg, e, dt) {\n  if (e.data.${key} || e.hp > e.maxHp / 2) return;\n  e.data.${key} = true;\n  tg.say(e.x, e.y - 20, '!!', 900, '#ff6a6a');\n  ${fire}\n}\n`;
    else body = `function die(tg, e) {\n  ${fire}\n}\n`;
    return { kind: 'enemy', id: eid, path: `ability/${aid}.js`, code: `${head}${cast}\n${body}` };
  }
  // môi trường
  const near = 'tg.player.x + tg.random(-60, 60), tg.player.y - 4';
  const inBiome = a.biome && a.biome !== 'all' ? `if (tg.level.biomeId !== ${str(a.biome)}) return;\n  ` : '';
  if ((T.type === 'touch' || T.type === 'use') && a.tile) {
    const body = T.type === 'touch'
      ? `function touch(tg, cell) {\n  if (tg.time - (cell.data.cd ?? -99) < ${a.cooldown}) return;\n  cell.data.cd = tg.time;\n  cast(tg, null, cell.px, cell.py, tg.angle({ x: cell.px, y: cell.py }, tg.player));\n}\n`
      : `function use(tg, cell) {\n  if (tg.time - (cell.data.cd ?? -99) < ${a.cooldown}) return;\n  cell.data.cd = tg.time;\n  cast(tg, null, cell.px, cell.py, tg.angle({ x: cell.px, y: cell.py }, tg.player));\n}\n`;
    return { kind: 'tile', id: a.tile, path: `ability/${aid}.js`, code: `${head}${cast}\n${body}` };
  }
  const body = T.type === 'start'
    ? `function start(tg) {\n  ${inBiome}cast(tg, null, ${near}, Math.PI / 2);\n}\n`
    : `function start(tg) {\n  ${inBiome}tg.every(${num(T.every, 6, 1, 60)}, () => cast(tg, null, ${near}, Math.PI / 2));\n}\n`;
  return { kind: 'game', id: aid, path: `ability/${aid}.js`, code: `${head}${cast}\n${body}` };
}

/** Các kỹ năng đã dịch (bỏ kỹ năng đã "chuyển thành mã" - lúc đó file mã chạy thay). */
export function compiledAbilities(p) {
  return Object.entries(p?.abilities ?? {}).filter(([id, a]) => idOk(id) && a && !a.ejected && a.on !== false).map(([id, a]) => compileAbility(a, id, p));
}

/** Trộn nhiều kỹ năng thành một kỹ năng mới (giữ người dùng / kích hoạt của kỹ năng đầu, gộp khối tung chiêu và hiệu ứng). */
export function mixAbilities(list) {
  const items = list.map(cleanAbility);
  const first = items[0];
  const out = cleanAbility({ ...structuredClone(first) });
  // tên: phần đầu tên kỹ năng thứ nhất + phần cuối tên kỹ năng cuối ("Chưởng Lửa" + "Băng Giá" → "Chưởng Giá" / thêm "Hợp Nhất")
  const w0 = items[0].name.split(/\s+/);
  const w1 = items.at(-1).name.split(/\s+/);
  const joined = `${w0.slice(0, Math.max(1, w0.length - 1)).join(' ')} ${w1.at(-1)}`.trim();
  out.name = (joined === items[0].name || joined === items.at(-1).name ? `${items[0].name} Hợp Nhất` : joined).slice(0, 40);
  out.desc = `Trộn từ: ${items.map((a) => a.name).join(' + ')}.`;
  const seen = new Set();
  out.deliveries = items.flatMap((a) => a.deliveries).filter((d) => {
    const k = d.type;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  }).slice(0, 3);
  const maxMerge = (key) => Object.assign({}, ...items.map((a) => a[key]), Object.fromEntries([...new Set(items.flatMap((a) => Object.keys(a[key])))].map((k) => [k, Math.max(...items.map((a) => a[key][k] ?? 0))])));
  out.effects = maxMerge('effects');
  out.self = maxMerge('self');
  out.damage = Math.round(items.reduce((n, a) => n + a.damage, 0) / items.length * 1.1);
  out.cooldown = Math.round(Math.max(...items.map((a) => a.cooldown)) * 1.2 * 10) / 10;
  out.fx = { ...first.fx, hit: items.at(-1).fx.hit || first.fx.hit, shake: Math.max(...items.map((a) => a.fx.shake)) };
  out.sound = { cast: first.sound.cast || items[1]?.sound.cast, hit: items.at(-1).sound.hit || first.sound.hit };
  out.ejected = false;
  return cleanAbility(out);
}
