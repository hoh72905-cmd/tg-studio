// Xưởng kỹ năng - hộp đồ nghề: dụng cụ rời (bắn, nổ, tia, sét, lướt, choáng, đốt, hồi máu, chờ, lặp, nếu...) lắp ghép
// và lồng vào nhau tự do thành kỹ năng / cơ chế mới cho nhân vật, kẻ địch, môi trường. Mẫu chỉ là "đồ đóng sẵn" để tham khảo.
// AI gợi ý danh sách kỹ năng, trộn kỹ năng; mỗi kỹ năng xem / chuyển được thành mã ở Xưởng mã.
import { askAI, aiReady } from './ai.js';
import { animCanvas, assetInfo, imageAssets } from './assets.js';
import { setSelection } from './selection.js';
import { field, h, selectFirstSlot, slotKeys, slotsOk } from './ui.js';
import {
  FX_KINDS, OWNERS, SKILL_SOUNDS, SPRITES, TOOLS, TOOL_GROUPS, TRIGGERS, TRIGGER_PARAMS,
  abilityDamage, cleanAbility, compileAbility, mixAbilities, newAbility, newTool,
} from '../runtime/abilities.js';
import { initAudio, setVolumes, sfx } from '../runtime/audio.js';
import { LIBRARY } from '../runtime/library.js';

const state = { id: null, slot: '', mix: new Set(), prompt: '', aiBusy: false, aiMsg: '', aiList: [] };
const uid = () => Math.random().toString(36).slice(2, 8);
/** File mã nhận kỹ năng khi "chuyển thành mã". */
const ejectPath = (code, id) => (code.kind === 'skill' ? code.path : code.kind === 'enemy' ? `enemy/${code.id}.js` : code.kind === 'tile' ? `tile/${code.id}.js` : `game/forge-${id}.js`);
/** Thông số ít dùng của "Bắn đạn": gom vào mục "thêm thông số". */
const ADVANCED = new Set(['speed', 'range', 'pierce', 'homing', 'gravity', 'size', 'trail']);

// ---------------------------------------------------------------- đồ đóng sẵn (mẫu) - ghép từ chính các dụng cụ
const T = newTool;
export const PRESETS = [
  ['🔥 Chưởng lửa', newAbility('hero', { name: 'Chưởng Lửa', desc: 'Quả cầu lửa lớn; trúng thì nổ và đốt cháy.', cooldown: 1.5, actions: [T('sound', { name: 'fire' }), T('shoot', { sprite: 'fireball', color: '#ff7a3d', size: 1.4, damage: 18, speed: 300, hit: [T('burn', { dps: 6, sec: 3 })], end: [T('area', { radius: 34, damage: 8, color: '#ff9a3d' }), T('shake', { power: 0.006 })] })] })],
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

/** Nút "▶ Thử phần này" / khung xem song song ở Xưởng kỹ năng: { label, build(), note }. */
export function forgeTestTarget(p, { testArena, enemyT }) {
  const a = p.abilities?.[state.id];
  if (!a) return null;
  const name = a.name;
  const users = a.users ?? {};
  if (a.owner === 'env') {
    const i = a.tile ? p.biomes.findIndex((b) => b.map?.rows?.some((r) => r.includes(a.tile))) : Math.max(0, p.biomes.findIndex((b) => b.id === a.biome));
    return { label: `Thử "${name}" (môi trường)`, build: () => testArena(p, { biomeIndex: Math.max(0, i), keepMap: true }), note: `Đang thử kỹ năng môi trường "${name}". ` };
  }
  if (!users.hero && users.enemies?.length) return { ...enemyT(users.enemies[0]), label: `Thử "${name}" (kẻ địch)` };
  return {
    label: `Thử kỹ năng "${name}"`,
    build: () => {
      const t = testArena(p, users.enemies?.length ? { enemyId: users.enemies[0] } : {});
      if (a.trigger.type === 'key' && t.skills[state.id]) t.hero.startSkill = state.id;
      return t;
    },
    note: a.trigger.type === 'key' ? `Sân tập: bấm K để dùng "${name}". ` : `Sân tập: kỹ năng "${name}" kích hoạt ${TRIGGERS.hero[a.trigger.type]?.[0].toLowerCase()}. `,
  };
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
  const spriteOptions = { ...SPRITES, ...Object.fromEntries(imageAssets(project).map(([id, a]) => [id, `🎨 ${a.name}`])), ...Object.fromEntries(LIBRARY.slice(0, 40).map((e) => [`lib:${e.id}`, `📚 ${e.name}`])) };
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
        input = h('span', { class: 'row tight-row' }, select(x[k], spriteOptions, (v) => set(v, true), { 'data-param': k }), info ? h('span', { class: 'forge-thumb' }, animCanvas(info, 28)) : null);
      } else if (type === 'enemy') input = select(x[k], enemyOptions, (v) => set(v), { 'data-param': k });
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
      const params = spec.params.filter((p) => !(x.t === 'shoot' && ADVANCED.has(p[0])) && !(x.t === 'shoot' && p[0] === 'spread' && !['fan', 'rain'].includes(x.pattern))).map((p) => paramEl(x, p));
      const adv = x.t === 'shoot' ? h('details', { class: 'forge-adv' }, h('summary', {}, 'thêm thông số (tốc độ, tầm, xuyên, đuổi mục tiêu, vòng cung, cỡ, vệt hạt)'), h('div', { class: 'forge-params' }, ...spec.params.filter((p) => ADVANCED.has(p[0])).map((p) => paramEl(x, p)))) : null;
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
        ...Object.entries(spec.slots ?? {}).map(([k, label]) => h('div', { class: 'forge-slot' }, h('div', { class: 'forge-slot-label' }, `↳ ${label}`), listEl(x[k], `${me}.${k}`))));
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
        h('button', { type: 'button', class: 'btn small danger', onclick: () => { if (!confirm(`Xoá kỹ năng "${a.name}"?`)) return; delete abilities[state.id]; state.id = null; save(true); } }, '🗑')),
      h('input', { class: 'forge-desc', placeholder: 'Mô tả ngắn (hiện khi nhặt kỹ năng)', value: a.desc, maxlength: 200, onchange: (e) => ((a.desc = e.target.value), save()) }),
      a.ejected ? h('div', { class: 'banner' }, '✍ Kỹ năng này đã chuyển thành mã - đang chạy theo file ở Xưởng mã. ', h('button', { type: 'button', class: 'btn small', onclick: () => window.dispatchEvent(new CustomEvent('tg-open-code', { detail: ejectPath(code, state.id) })) }, 'Mở mã'), h('button', { type: 'button', class: 'btn small', onclick: () => ((a.ejected = false), save(true)) }, 'Dùng lại bản lắp ghép')) : null,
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
