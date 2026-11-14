// Xưởng kỹ năng: bộ công cụ ghép kỹ năng mới cho nhân vật, kẻ địch và môi trường.
// Kỹ năng = ai dùng + kích hoạt + cách tung chiêu (khối cơ chế, ghép được tối đa 3) + hiệu ứng + hoạt ảnh / hạt / âm thanh.
// AI gợi ý danh sách kỹ năng, trộn nhiều kỹ năng thành kỹ năng mới; mỗi kỹ năng xem / chuyển được thành mã ở Xưởng mã.
import { askAI, aiReady } from './ai.js';
import { animCanvas, assetInfo, imageAssets } from './assets.js';
import { setSelection } from './selection.js';
import { field, h, selectFirstSlot, slotKeys, slotsOk } from './ui.js';
import {
  DELIVERIES, EFFECTS, EFFECT_TIMES, FX_KINDS, OWNERS, SELF_EFFECTS, SELF_TIMES, SKILL_SOUNDS, SPRITES, TRIGGERS, TRIGGER_PARAMS,
  cleanAbility, compileAbility, deliveryDefaults, mixAbilities, newAbility,
} from '../runtime/abilities.js';
import { initAudio, setVolumes, sfx } from '../runtime/audio.js';
import { LIBRARY } from '../runtime/library.js';

const state = { id: null, mix: new Set(), prompt: '', aiBusy: false, aiMsg: '', aiList: [] };
const uid = () => Math.random().toString(36).slice(2, 8);
/** File mã nhận kỹ năng khi "chuyển thành mã". */
const ejectPath = (code, id) => (code.kind === 'skill' ? code.path : code.kind === 'enemy' ? `enemy/${code.id}.js` : code.kind === 'tile' ? `tile/${code.id}.js` : `game/forge-${id}.js`);

/** Mẫu nhanh: kỹ năng làm sẵn để bắt đầu (bấm để thêm rồi sửa tuỳ ý). */
const D = (type, extra = {}) => ({ ...deliveryDefaults(type), ...extra });
export const PRESETS = [
  ['🔥 Chưởng lửa', newAbility('hero', { name: 'Chưởng Lửa', desc: 'Quả cầu lửa lớn, đốt cháy kẻ địch.', damage: 18, cooldown: 1.5, deliveries: [D('bolt', { sprite: 'fireball', color: '#ff7a3d', size: 1.4, trail: 'embers', speed: 300 })], effects: { burn: 6, burnTime: 3 }, fx: { cast: 'embers', hit: 'embers', shake: 0.004 }, sound: { cast: 'fire', hit: 'explode' } })],
  ['🌙 Kiếm khí', newAbility('hero', { name: 'Kiếm Khí', desc: 'Chém ra luồng kiếm khí xuyên mọi kẻ địch.', icon: 'knives', damage: 22, cooldown: 1.8, deliveries: [D('wave', { sprite: 'orb', color: '#bfe6ff', size: 2.5, trail: 'magic', range: 260 })], effects: { knock: 140 }, fx: { cast: 'magic', hit: 'sparks', shake: 0.006 }, sound: { cast: 'whoosh', hit: 'crit' } })],
  ['🌩 Sét dây chuyền', newAbility('hero', { name: 'Lôi Điện', desc: 'Sét nảy qua 4 kẻ địch, làm choáng.', damage: 16, cooldown: 2.5, deliveries: [D('chain', { color: '#bfe6ff', count: 4 })], effects: { stun: 0.5 }, fx: { cast: 'magic', hit: 'magic', flash: '#dff4ff' }, sound: { cast: 'zap', hit: 'zap' } })],
  ['❄ Băng giá vòng tròn', newAbility('hero', { name: 'Băng Phong', desc: 'Vòng băng toả ra, làm chậm kẻ địch.', damage: 10, cooldown: 3, deliveries: [D('ring', { sprite: 'orb', color: '#9fd8ff', count: 12, speed: 200, trail: 'magic' })], effects: { slow: 60, slowTime: 2.5 }, fx: { cast: 'magic', hit: 'magic' }, sound: { cast: 'ice', hit: 'ice' } })],
  ['☄ Mưa thiên thạch', newAbility('hero', { name: 'Thiên Thạch', desc: 'Thiên thạch rơi quanh kẻ địch gần nhất.', icon: 'bomb', damage: 20, cooldown: 4, deliveries: [D('rain', { sprite: 'fireball', color: '#ff9a3d', count: 8, size: 1.3, trail: 'embers' })], effects: { burn: 4, burnTime: 2 }, fx: { cast: 'embers', hit: 'embers', shake: 0.01 }, sound: { cast: 'charge', hit: 'explode' } })],
  ['💨 Lướt chém', newAbility('hero', { name: 'Ảnh Tốc', desc: 'Lướt xuyên qua kẻ địch, bất tử khi lướt.', icon: 'knives', damage: 16, cooldown: 1.2, deliveries: [D('dash', { color: '#ffffff', distance: 130, trail: 'magic' })], effects: { knock: 100 }, fx: { cast: 'dust', hit: 'sparks' }, sound: { cast: 'whoosh', hit: 'hit' } })],
  ['🪐 Vệ tinh lửa', newAbility('hero', { name: 'Hộ Thể Hoả Cầu', desc: '3 quả cầu lửa xoay quanh trong 6 giây.', damage: 9, cooldown: 7, deliveries: [D('orbit', { sprite: 'fireball', color: '#ff7a3d', count: 3, radius: 30, duration: 6, trail: 'embers' })], fx: { cast: 'embers', hit: 'embers' }, sound: { cast: 'fire', hit: 'hit' } })],
  ['✨ Khiên hồi máu', newAbility('hero', { name: 'Thánh Quang', desc: 'Hồi 20 máu, bất tử 2 giây và chạy nhanh.', damage: 0, cooldown: 8, deliveries: [D('buff')], self: { heal: 20, shield: 2, haste: 40, hasteTime: 3 }, fx: { cast: 'magic', hit: 'sparks', flash: '#fff4c0' }, sound: { cast: 'heal', hit: '' } })],
  ['⊛ Mìn hẹn giờ', newAbility('hero', { name: 'Địa Lôi', desc: 'Đặt mìn, nổ sau 1 giây.', icon: 'bomb', damage: 34, cooldown: 2, deliveries: [D('trap', { color: '#ff5050', delay: 1, radius: 52 })], effects: { knock: 220 }, fx: { cast: 'dust', hit: 'embers', shake: 0.012 }, sound: { cast: 'charge', hit: 'explode' } })],
  ['🧪 Quái phun độc', newAbility('enemy', { name: 'Phun Độc', desc: 'Kẻ địch phun 3 giọt độc mỗi 4 giây.', damage: 8, trigger: { type: 'timer', every: 4, range: 200 }, deliveries: [D('fan', { sprite: 'orb', color: '#7dff6a', count: 3, spread: 30, speed: 180, trail: 'magic' })], effects: { burn: 3, burnTime: 3 }, fx: { cast: 'magic', hit: 'magic' }, sound: { cast: 'shoot', hit: 'hit' } })],
  ['👥 Trùm triệu hồi', newAbility('enemy', { name: 'Gọi Bầy', desc: 'Nổi giận khi còn nửa máu: gọi đồng bọn và nổ vòng.', damage: 14, trigger: { type: 'rage' }, deliveries: [D('summon', { count: 3 }), D('nova', { color: '#ff4a4a', radius: 70, delay: 0.6 })], fx: { cast: 'embers', hit: 'embers', shake: 0.01 }, sound: { cast: 'roar', hit: 'explode' } })],
  ['🌋 Thiên thạch rơi (môi trường)', newAbility('env', { name: 'Mưa Đá Lửa', desc: 'Mỗi 8 giây đá lửa rơi quanh người chơi (có báo trước).', damage: 12, trigger: { type: 'timer', every: 8 }, deliveries: [D('rain', { sprite: 'fireball', color: '#ff7a3d', count: 5, area: 160, speed: 220, trail: 'embers' })], fx: { cast: '', hit: 'embers', shake: 0.006 }, sound: { cast: 'charge', hit: 'explode' } })],
  ['⚡ Ô bẫy điện (môi trường)', newAbility('env', { name: 'Bẫy Điện', desc: 'Chạm ô cơ chế tự tạo: sét đánh, làm chậm.', damage: 10, cooldown: 1.5, trigger: { type: 'touch' }, deliveries: [D('nova', { color: '#bfe6ff', radius: 30 })], effects: { slow: 50, slowTime: 1.5 }, fx: { cast: 'magic', hit: 'magic', flash: '#dff4ff' }, sound: { cast: 'zap', hit: 'zap' } })],
];

/** Kỹ năng phím K của nhân vật: thêm / cập nhật mục trong project.skills (kiểu "viết bằng mã") để chọn làm kỹ năng ban đầu, rơi từ rương... */
export function syncForgeSkills(p) {
  for (const [id, a] of Object.entries(p.abilities ?? {})) {
    const key = a.owner === 'hero' && a.trigger?.type === 'key' && a.on !== false && !a.ejected;
    if (key) p.skills[id] = { ...(p.skills[id] ?? {}), kind: 'code', forge: true, icon: a.icon ?? 'bow', name: a.name, desc: a.desc || 'Kỹ năng tạo ở Xưởng kỹ năng.', cooldown: a.cooldown, damage: a.damage, color: a.deliveries?.[0]?.color ?? '#7ae0ff' };
    else if (p.skills[id]?.forge && !a.ejected) delete p.skills[id];
  }
  for (const [id, s] of Object.entries(p.skills)) if (s.forge && !p.abilities?.[id]) delete p.skills[id];
  if (!p.skills[p.hero.startSkill]) p.hero.startSkill = Object.keys(p.skills)[0];
}

/** Nút "▶ Thử phần này" ở Xưởng kỹ năng. */
export function forgeTestTarget(p, { playTest, testArena, enemyTest }) {
  const a = p.abilities?.[state.id];
  if (!a) return null;
  const name = a.name;
  if (a.owner === 'enemy') {
    const r = enemyTest(a.enemy && p.enemies[a.enemy] ? a.enemy : Object.keys(p.enemies)[0]);
    return { label: `Thử "${name}" (kẻ địch)`, run: r.run };
  }
  if (a.owner === 'env') {
    const i = a.tile ? p.biomes.findIndex((b) => b.map?.rows?.some((r) => r.includes(a.tile))) : Math.max(0, p.biomes.findIndex((b) => b.id === a.biome));
    return { label: `Thử "${name}" (môi trường)`, run: () => playTest(testArena(p, { biomeIndex: Math.max(0, i), keepMap: true }), `Đang thử kỹ năng môi trường "${name}". `) };
  }
  return {
    label: `Thử kỹ năng "${name}"`,
    run: () => {
      const t = testArena(p);
      if (a.trigger.type === 'key' && t.skills[state.id]) t.hero.startSkill = state.id;
      playTest(t, a.trigger.type === 'key' ? `Sân tập: bấm K để dùng "${name}". ` : `Sân tập: kỹ năng "${name}" kích hoạt ${TRIGGERS.hero[a.trigger.type]?.[0].toLowerCase()}. `);
    },
  };
}

/** Ô số có thanh kéo. */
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
const select = (value, options, onChange, attrs = {}) => {
  const s = h('select', attrs, ...Object.entries(options).map(([v, l]) => h('option', { value: v }, l)));
  s.value = value ?? '';
  s.addEventListener('change', () => onChange(s.value));
  return s;
};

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

// ---------------------------------------------------------------- giao diện
export function forgePanel(host, project, changed, { go, onTest } = {}) {
  project.abilities ??= {};
  const abilities = project.abilities;
  const redraw = () => forgePanel(host, project, changed, { go, onTest });
  if (state.id && !abilities[state.id]) state.id = null;
  state.id ??= Object.keys(abilities)[0] ?? null;
  setSelection('ability', state.id);
  const td = project.genre === 'topdown';
  const save = (structural = false) => {
    if (state.id) abilities[state.id] = cleanAbility(abilities[state.id]);
    syncForgeSkills(project);
    changed('abilities');
    if (structural) redraw();
  };
  const add = (ab, open = true) => {
    const id = `kn-${uid()}`;
    abilities[id] = cleanAbility(structuredClone(ab));
    if (abilities[id].owner === 'enemy' && !project.enemies[abilities[id].enemy]) abilities[id].enemy = Object.keys(project.enemies)[0];
    if (open) state.id = id;
    return id;
  };
  const soundOptions = { '': '(không)', ...SKILL_SOUNDS, ...Object.fromEntries(Object.entries(project.assets ?? {}).filter(([, a]) => a.kind === 'sound').map(([id, a]) => [`asset:${id}`, `🎵 ${a.name}`])) };
  const spriteOptions = { ...SPRITES, ...Object.fromEntries(imageAssets(project).map(([id, a]) => [id, `🎨 ${a.name}`])), ...Object.fromEntries(LIBRARY.slice(0, 40).map((e) => [`lib:${e.id}`, `📚 ${e.name}`])) };

  // ---- cột trái: bộ sưu tập + trộn
  const groups = Object.entries(OWNERS).map(([owner, o]) => {
    const list = Object.entries(abilities).filter(([, a]) => a.owner === owner);
    return h('div', { class: 'forge-group', 'data-owner': owner },
      h('div', { class: 'forge-group-head' }, h('strong', {}, `${o.icon} ${owner === 'env' ? 'Môi trường' : o.name}`),
        h('button', { type: 'button', class: 'btn small', 'data-forge-new': owner, title: `Kỹ năng mới cho ${o.name.toLowerCase()}`, onclick: () => (add(newAbility(owner, owner === 'enemy' ? { enemy: Object.keys(project.enemies)[0] } : {})), save(true)) }, '＋')),
      ...list.map(([id, a]) => {
        const cb = h('input', { type: 'checkbox', title: 'Chọn để trộn' });
        cb.checked = state.mix.has(id);
        cb.addEventListener('change', () => (cb.checked ? state.mix.add(id) : state.mix.delete(id), redraw()));
        return h('div', { class: `forge-item${id === state.id ? ' active' : ''}${a.on === false ? ' off' : ''}`, 'data-ability': id },
          cb,
          h('button', { type: 'button', class: 'forge-item-name', onclick: () => ((state.id = id), redraw()) },
            h('span', {}, a.deliveries.map((d) => DELIVERIES[d.type]?.icon).join('')), ` ${a.name}`,
            a.ejected ? h('small', { class: 'muted' }, ' · đã thành mã') : null));
      }),
      !list.length ? h('p', { class: 'muted small' }, 'Chưa có - bấm ＋ hoặc dùng mẫu / AI.') : null);
  });
  const mixList = [...state.mix].filter((id) => abilities[id]);
  const side = h('aside', { class: 'side forge-side' },
    h('h3', {}, '⚗ Bộ sưu tập kỹ năng'),
    ...groups,
    h('div', { class: 'forge-mix' },
      h('strong', {}, `🔀 Trộn kỹ năng (${mixList.length} đã chọn)`),
      h('p', { class: 'muted small' }, 'Đánh dấu ô vuông ở 2-3 kỹ năng rồi trộn: gộp các khối tung chiêu và hiệu ứng thành kỹ năng mới.'),
      h('div', { class: 'row' },
        h('button', { type: 'button', class: 'btn small', id: 'forge-mix', disabled: mixList.length < 2, onclick: () => {
          add(mixAbilities(mixList.map((id) => abilities[id])));
          state.mix.clear();
          save(true);
        } }, '🔀 Trộn'),
        h('button', { type: 'button', class: 'btn small', id: 'forge-ai-mix', disabled: mixList.length < 2 || state.aiBusy, onclick: () => aiMix(mixList) }, '🤖 AI trộn sáng tạo'))),
    h('details', { class: 'forge-presets', open: !Object.keys(abilities).length },
      h('summary', {}, '📦 Mẫu nhanh (bấm để thêm)'),
      h('div', { class: 'chips' }, ...PRESETS.map(([label, a]) => h('button', { type: 'button', class: 'chip', 'data-forge-preset': label, onclick: () => (add(a), save(true)) }, label)))),
  );

  // ---- giữa: dây chuyền chế tạo
  const a = abilities[state.id];
  let main;
  if (!a) {
    main = h('section', { class: 'main forge-main' },
      h('div', { class: 'forge-empty' },
        h('h2', {}, '⚗ Bộ công cụ chế tạo kỹ năng'),
        h('p', {}, 'Giống bộ đồ nghề làm mộc: Xưởng cho sẵn các khối cơ chế (đạn, quạt, vòng, mưa, kiếm khí, tia, vùng nổ, sét, lướt, vệ tinh, bẫy, triệu hồi...), hiệu ứng (choáng, làm chậm, đốt, hút máu...), hình, hạt và âm thanh. Bạn ghép chúng thành chưởng phép, ma thuật, kiếm khí... cho nhân vật, kẻ địch hay môi trường.'),
        h('ol', {}, h('li', {}, 'Bấm một mẫu nhanh, ＋ ở cột trái, hoặc nhờ AI gợi ý cả danh sách (cột phải).'), h('li', {}, 'Sửa từng khâu: ai dùng → kích hoạt → cách tung chiêu → hiệu ứng → hình & âm thanh.'), h('li', {}, 'Bấm "▶ Thử kỹ năng" để chơi thử ngay. Chọn 2-3 kỹ năng để trộn thành kỹ năng mới.')),
        h('div', { class: 'chips' }, ...PRESETS.slice(0, 6).map(([label, ab]) => h('button', { type: 'button', class: 'chip', onclick: () => (add(ab), save(true)) }, label)))));
  } else {
    const T = TRIGGERS[a.owner];
    const card = (num, title, ...children) => h('section', { class: 'card forge-step' }, h('h3', {}, h('span', { class: 'forge-n' }, String(num)), title), ...children);
    // 1. ai dùng
    const ownerSeg = h('div', { class: 'seg-group' }, ...Object.entries(OWNERS).map(([k, o]) => h('button', { type: 'button', class: `seg${a.owner === k ? ' active' : ''}`, 'data-forge-owner': k, onclick: () => {
      a.owner = k;
      a.trigger.type = Object.keys(TRIGGERS[k])[0];
      if (k === 'enemy' && !project.enemies[a.enemy]) a.enemy = Object.keys(project.enemies)[0];
      save(true);
    } }, `${o.icon} ${k === 'env' ? 'Môi trường' : o.name}`)));
    const tiles = Object.entries(project.code?.tiles ?? {});
    const who = [ownerSeg];
    if (a.owner === 'enemy') who.push(field('Kẻ địch dùng kỹ năng này', select(a.enemy, Object.fromEntries(Object.entries(project.enemies).map(([id, e]) => [id, e.name])), (v) => ((a.enemy = v), save()), { id: 'forge-enemy' })));
    if (a.owner === 'env') {
      if (['touch', 'use'].includes(a.trigger.type)) {
        who.push(tiles.length
          ? field('Ô cơ chế tự tạo (đặt ô này trên bản đồ)', select(a.tile ?? '', { '': '(chọn ô)', ...Object.fromEntries(tiles.map(([ch, t]) => [ch, `${ch} · ${t.name}`])) }, (v) => ((a.tile = v || null), save())))
          : h('p', { class: 'warn small' }, 'Chưa có ô cơ chế tự tạo. ', h('button', { type: 'button', class: 'btn small', onclick: () => window.dispatchEvent(new CustomEvent('tg-open-code', { detail: 'tile/new' })) }, '＋ Tạo ô cơ chế'), ' rồi quay lại chọn.'));
      } else who.push(field('Ở vùng đất', select(a.biome ?? 'all', { all: 'Mọi vùng', ...Object.fromEntries(project.biomes.map((b) => [b.id, b.name])) }, (v) => ((a.biome = v), save()))));
    }
    // 2. kích hoạt
    const trig = [field('Khi nào tung chiêu', select(a.trigger.type, Object.fromEntries(Object.entries(T).map(([k, [l]]) => [k, l])), (v) => ((a.trigger.type = v), save(true)), { id: 'forge-trigger' }))];
    for (const k of T[a.trigger.type]?.[1] ?? []) trig.push(slider(TRIGGER_PARAMS[k][0], a.trigger[k] ?? TRIGGER_PARAMS[k][4], TRIGGER_PARAMS[k].slice(1, 4), (v) => ((a.trigger[k] = v), save())));
    if (!(a.owner === 'enemy' && a.trigger.type === 'timer') && !(a.owner === 'env' && a.trigger.type === 'timer')) trig.push(slider('Hồi chiêu (giây)', a.cooldown, [0.1, 30, 0.1], (v) => ((a.cooldown = v), save())));
    if (a.owner === 'hero' && a.trigger.type === 'key') {
      trig.push(h('div', { class: 'row' },
        project.hero.startSkill === state.id ? h('span', { class: 'ok-line small' }, '✓ Là kỹ năng phím K ban đầu') : h('button', { type: 'button', class: 'btn small', id: 'forge-equip', onclick: () => ((project.hero.startSkill = state.id), changed('hero'), redraw()) }, 'Dùng làm kỹ năng phím K ban đầu'),
        field('Biểu tượng', select(a.icon, { bow: 'Cung', knives: 'Dao', bomb: 'Bom' }, (v) => ((a.icon = v), save())))));
    }
    // 3. cách tung chiêu
    const deliveryBlock = (d, i) => {
      const spec = DELIVERIES[d.type];
      const visual = !['beam', 'nova', 'chain', 'dash', 'trap', 'summon', 'buff'].includes(d.type);
      const thumb = assetInfo(project, d.sprite) ? h('div', { class: 'forge-thumb' }, animCanvas(assetInfo(project, d.sprite), 40)) : null;
      return h('div', { class: 'forge-delivery', 'data-delivery': i },
        h('div', { class: 'forge-blocks' }, ...Object.entries(DELIVERIES).map(([k, x]) => h('button', { type: 'button', class: `forge-block${d.type === k ? ' active' : ''}`, 'data-block': k, title: x.desc, onclick: () => {
          a.deliveries[i] = { ...deliveryDefaults(k), sprite: d.sprite, color: d.color, size: d.size, trail: d.trail };
          save(true);
        } }, h('span', { class: 'forge-block-icon' }, x.icon), h('small', {}, x.name)))),
        h('p', { class: 'muted small' }, `${spec.icon} ${spec.desc}`),
        h('div', { class: 'forge-params' },
          ...spec.params.map(([k, l, min, max, step]) => slider(l, d[k], [min, max, step], (v) => ((d[k] = v), save()))),
          visual ? field('Hình (hoạt ảnh)', h('div', { class: 'row tight-row' }, select(d.sprite, spriteOptions, (v) => ((d.sprite = v), save(true)), { 'data-forge-sprite': i }), thumb)) : null,
          field('Màu', h('input', { type: 'color', value: d.color, onchange: (e) => ((d.color = e.target.value), save()) })),
          visual ? slider('Độ lớn', d.size, [0.25, 4, 0.25], (v) => ((d.size = v), save())) : null,
          visual || d.type === 'dash' ? field('Vệt hạt kéo theo', select(d.trail ?? '', { '': '(không)', ...FX_KINDS }, (v) => ((d.trail = v), save()))) : null,
        ),
        a.deliveries.length > 1 ? h('button', { type: 'button', class: 'btn small danger', onclick: () => (a.deliveries.splice(i, 1), save(true)) }, 'Bỏ khối này') : null);
    };
    // 4. hiệu ứng
    const effectRow = (table, times, obj, key) => {
      const [label, min, max, step, def, timeKey] = table[key];
      const on = obj[key] > 0;
      const cb = h('input', { type: 'checkbox', 'data-effect': key });
      cb.checked = on;
      cb.addEventListener('change', () => {
        if (cb.checked) { obj[key] = def; if (timeKey) obj[timeKey] = times[timeKey][4]; } else { delete obj[key]; if (timeKey) delete obj[timeKey]; }
        save(true);
      });
      return h('div', { class: `forge-effect${on ? ' on' : ''}` },
        h('label', { class: 'check' }, cb, label),
        on ? slider('', obj[key], [min, max, step], (v) => ((obj[key] = v), save())) : null,
        on && timeKey ? slider(times[timeKey][0], obj[timeKey] ?? times[timeKey][4], times[timeKey].slice(1, 4), (v) => ((obj[timeKey] = v), save())) : null);
    };
    const code = compileAbility(a, state.id, project);
    main = h('section', { class: 'main forge-main' },
      h('div', { class: 'forge-head' },
        h('input', { class: 'forge-name', id: 'forge-name', value: a.name, maxlength: 40, onchange: (e) => ((a.name = e.target.value.trim() || a.name), save(true)) }),
        h('label', { class: 'check small', title: 'Tắt để tạm không dùng' }, (() => { const c = h('input', { type: 'checkbox' }); c.checked = a.on !== false; c.addEventListener('change', () => ((a.on = c.checked), save(true))); return c; })(), 'Bật'),
        h('span', { class: 'spacer' }),
        h('button', { type: 'button', class: 'btn small primary', id: 'forge-test', onclick: () => (save(), onTest?.()) }, '▶ Thử kỹ năng'),
        h('button', { type: 'button', class: 'btn small', onclick: () => (add({ ...structuredClone(a), name: `${a.name} 2` }), save(true)) }, '⧉ Nhân bản'),
        h('button', { type: 'button', class: 'btn small danger', onclick: () => {
          if (!confirm(`Xoá kỹ năng "${a.name}"?`)) return;
          delete abilities[state.id];
          state.id = null;
          save(true);
        } }, '🗑')),
      h('input', { class: 'forge-desc', placeholder: 'Mô tả ngắn (hiện khi nhặt kỹ năng)', value: a.desc, maxlength: 200, onchange: (e) => ((a.desc = e.target.value), save()) }),
      a.ejected ? h('div', { class: 'banner' }, '✍ Kỹ năng này đã chuyển thành mã - đang chạy theo file ở Xưởng mã. ', h('button', { type: 'button', class: 'btn small', onclick: () => window.dispatchEvent(new CustomEvent('tg-open-code', { detail: ejectPath(code, state.id) })) }, 'Mở mã'), h('button', { type: 'button', class: 'btn small', onclick: () => ((a.ejected = false), save(true)) }, 'Dùng lại bản ghép khối')) : null,
      h('div', { class: 'forge-pipeline' },
        card(1, 'Ai dùng', ...who),
        card(2, 'Kích hoạt', ...trig),
        card(3, 'Cách tung chiêu (khối cơ chế)', ...a.deliveries.map(deliveryBlock),
          a.deliveries.length < 3 ? h('button', { type: 'button', class: 'btn small', id: 'forge-add-delivery', onclick: () => (a.deliveries.push(deliveryDefaults('nova')), save(true)) }, '＋ Ghép thêm khối (combo)') : null),
        card(4, 'Hiệu ứng',
          slider('Sát thương', a.damage, [0, 200, 1], (v) => ((a.damage = v), save())),
          h('h4', {}, a.owner === 'hero' ? 'Lên kẻ địch trúng chiêu' : 'Lên người chơi trúng chiêu'),
          h('div', { class: 'forge-effects' }, ...Object.keys(EFFECTS).filter((k) => a.owner !== 'env' || k !== 'lifesteal').map((k) => effectRow(EFFECTS, EFFECT_TIMES, a.effects, k))),
          a.owner !== 'env' ? h('h4', {}, 'Lên bản thân người tung chiêu') : null,
          a.owner !== 'env' ? h('div', { class: 'forge-effects' }, ...Object.keys(SELF_EFFECTS).map((k) => effectRow(SELF_EFFECTS, SELF_TIMES, a.self, k))) : null),
        card(5, 'Hoạt ảnh, hạt & âm thanh',
          h('div', { class: 'forge-params' },
            field('Hạt khi tung chiêu', select(a.fx.cast, { '': '(không)', ...FX_KINDS }, (v) => ((a.fx.cast = v), save()))),
            field('Hạt khi trúng', select(a.fx.hit, { '': '(không)', ...FX_KINDS }, (v) => ((a.fx.hit = v), save()))),
            slider('Rung màn hình', a.fx.shake, [0, 0.03, 0.002], (v) => ((a.fx.shake = v), save())),
            field('Chớp sáng màn hình', h('div', { class: 'row tight-row' },
              (() => { const c = h('input', { type: 'checkbox' }); c.checked = Boolean(a.fx.flash); c.addEventListener('change', () => ((a.fx.flash = c.checked ? '#ffffff' : ''), save(true))); return c; })(),
              a.fx.flash ? h('input', { type: 'color', value: a.fx.flash, onchange: (e) => ((a.fx.flash = e.target.value), save()) }) : null)),
            field('Âm thanh khi tung', h('div', { class: 'row tight-row' }, select(a.sound.cast, soundOptions, (v) => ((a.sound.cast = v), save(), preview(project, v)), { 'data-forge-sound': 'cast' }), h('button', { type: 'button', class: 'btn small', title: 'Nghe thử', onclick: () => preview(project, a.sound.cast) }, '🔊'))),
            field('Âm thanh khi trúng', h('div', { class: 'row tight-row' }, select(a.sound.hit, soundOptions, (v) => ((a.sound.hit = v), save(), preview(project, v))), h('button', { type: 'button', class: 'btn small', title: 'Nghe thử', onclick: () => preview(project, a.sound.hit) }, '🔊'))),
          ),
          h('p', { class: 'muted small' }, 'Hình đạn có thể là hình bạn tự vẽ ở 🎨 Xưởng vẽ (có hoạt ảnh nhiều khung) hoặc hình thư viện. Âm thanh riêng: nhập ở 🖼 Tài nguyên.')),
      ),
      h('details', { class: 'card forge-code' },
        h('summary', {}, '</> Mã sinh ra từ kỹ năng này (can thiệp sâu)'),
        h('p', { class: 'muted small' }, 'Kỹ năng được dịch thành mã như dưới (chạy bằng bộ máy của Xưởng mã). Muốn sửa sâu hơn: chuyển thành file mã rồi sửa tự do - AI ở Xưởng mã viết / sửa giúp.'),
        h('pre', { class: 'code-src', id: 'forge-code' }, code.code),
        h('button', { type: 'button', class: 'btn small', id: 'forge-eject', onclick: () => {
          if (!confirm('Chuyển kỹ năng này thành file mã? Sau đó kỹ năng chạy theo mã (sửa ở Xưởng mã); bảng ghép khối tạm ngưng.')) return;
          const path = ejectPath(code, state.id);
          project.code ??= { files: {}, tiles: {} };
          const old = project.code.files[path]?.code;
          project.code.files[path] = { code: old ? `${old}\n\n// ---- thêm từ Xưởng kỹ năng: ${a.name}\n${code.code}` : code.code, on: true };
          a.ejected = true;
          save();
          window.dispatchEvent(new CustomEvent('tg-open-code', { detail: path }));
        } }, '✍ Chuyển thành mã để sửa sâu')),
    );
  }

  // ---- cột phải: AI gợi ý danh sách / trộn
  const prompt = h('textarea', { id: 'forge-ai-prompt', rows: 3, placeholder: 'Ví dụ: kỹ năng kiếm hiệp cho nhân vật; phép băng giá; quái độc trong đầm lầy; bẫy môi trường núi lửa' }, state.prompt);
  prompt.addEventListener('input', () => (state.prompt = prompt.value));
  slotKeys(prompt);
  const STYLES = ['Kiếm hiệp (chưởng, kiếm khí)', 'Phép thuật nguyên tố', 'Khoa học viễn tưởng', 'Quái vật & trùm', 'Bẫy môi trường'];
  const aiOut = h('div', { class: 'forge-ai-list', id: 'forge-ai-list' },
    state.aiMsg ? h('p', { class: 'small' }, state.aiMsg) : null,
    ...state.aiList.map((ab, i) => h('div', { class: 'forge-ai-card' },
      h('strong', {}, `${ab.deliveries.map((d) => DELIVERIES[d.type]?.icon).join('')} ${ab.name}`),
      h('small', { class: 'muted' }, `${OWNERS[ab.owner].icon} ${ab.desc}`),
      h('button', { type: 'button', class: 'btn small', 'data-forge-ai-add': i, onclick: () => { add(ab); state.aiList.splice(i, 1); save(true); } }, '＋ Thêm'))),
    state.aiList.length > 1 ? h('button', { type: 'button', class: 'btn small primary', onclick: () => { state.aiList.forEach((ab) => add(ab, false)); state.aiList = []; save(true); } }, '＋ Thêm tất cả') : null,
  );
  const right = h('aside', { class: 'side right forge-help' },
    h('section', { class: 'card' },
      h('h3', {}, '🤖 AI tổng hợp kỹ năng'),
      h('p', { class: 'muted small' }, 'Mô tả phong cách - AI liệt kê một danh sách kỹ năng ghép từ đúng các khối của Xưởng. Thêm cái bạn thích rồi sửa / trộn tiếp.'),
      h('div', { class: 'chips' }, ...STYLES.map((t) => h('button', { type: 'button', class: 'chip', onclick: () => { prompt.value = `5 kỹ năng phong cách ${t} cho [nhân vật / kẻ địch / môi trường]`; state.prompt = prompt.value; selectFirstSlot(prompt); } }, t))),
      prompt,
      h('button', { type: 'button', class: 'btn primary small', id: 'forge-ai-run', disabled: state.aiBusy, onclick: () => aiSuggest() }, state.aiBusy ? '⏳ AI đang nghĩ…' : '🤖 Gợi ý danh sách kỹ năng'),
      aiOut),
    h('section', { class: 'card' },
      h('h3', {}, '🧰 Các khối có trong bộ đồ nghề'),
      ...Object.values(DELIVERIES).map((x) => h('div', { class: 'small' }, `${x.icon} `, h('strong', {}, x.name), h('span', { class: 'muted' }, ` - ${x.desc}`))),
    ),
  );
  host.replaceChildren(side, main, right);

  // ---- AI
  function schemaFor(n) {
    const effect = { type: 'object', properties: Object.fromEntries([...Object.keys(EFFECTS), ...Object.keys(EFFECT_TIMES)].map((k) => [k, { type: 'number' }])) };
    const selfE = { type: 'object', properties: Object.fromEntries([...Object.keys(SELF_EFFECTS), ...Object.keys(SELF_TIMES)].map((k) => [k, { type: 'number' }])) };
    const delivery = { type: 'object', properties: { type: { type: 'string', enum: Object.keys(DELIVERIES) }, count: { type: 'number' }, spread: { type: 'number' }, speed: { type: 'number' }, pierce: { type: 'number' }, homing: { type: 'number' }, area: { type: 'number' }, size: { type: 'number' }, range: { type: 'number' }, length: { type: 'number' }, width: { type: 'number' }, radius: { type: 'number' }, delay: { type: 'number' }, distance: { type: 'number' }, duration: { type: 'number' }, sprite: { type: 'string', enum: Object.keys(SPRITES) }, color: { type: 'string' }, trail: { type: 'string', enum: ['', ...Object.keys(FX_KINDS)] } }, required: ['type', 'sprite', 'color'] };
    const ability = { type: 'object', properties: {
      name: { type: 'string' }, desc: { type: 'string' }, owner: { type: 'string', enum: Object.keys(OWNERS) },
      trigger: { type: 'object', properties: { type: { type: 'string', enum: [...new Set(Object.values(TRIGGERS).flatMap((t) => Object.keys(t)))] }, every: { type: 'number' }, chance: { type: 'number' }, range: { type: 'number' } }, required: ['type'] },
      damage: { type: 'number' }, cooldown: { type: 'number' }, icon: { type: 'string', enum: ['bow', 'knives', 'bomb'] },
      deliveries: { type: 'array', items: delivery }, effects: effect, self: selfE,
      fx: { type: 'object', properties: { cast: { type: 'string', enum: ['', ...Object.keys(FX_KINDS)] }, hit: { type: 'string', enum: ['', ...Object.keys(FX_KINDS)] }, shake: { type: 'number' }, flash: { type: 'string' } } },
      sound: { type: 'object', properties: { cast: { type: 'string', enum: ['', ...Object.keys(SKILL_SOUNDS)] }, hit: { type: 'string', enum: ['', ...Object.keys(SKILL_SOUNDS)] } } },
    }, required: ['name', 'desc', 'owner', 'trigger', 'damage', 'deliveries'] };
    return n === 1 ? ability : { type: 'object', properties: { abilities: { type: 'array', items: ability } }, required: ['abilities'] };
  }
  function system() {
    return `Bạn là nhà thiết kế kỹ năng game 2D pixel (thể loại ${td ? 'nhập vai nhìn từ trên xuống' : 'đi cảnh màn hình ngang'}). Kỹ năng được GHÉP từ các khối có sẵn, không bịa khối mới.
Ai dùng (owner): ${Object.entries(OWNERS).map(([k, o]) => `${k} = ${o.name}`).join('; ')}.
Kích hoạt theo owner: ${Object.entries(TRIGGERS).map(([o, t]) => `${o}: ${Object.entries(t).map(([k, [l]]) => `${k} (${l})`).join(', ')}`).join(' | ')}.
Khối tung chiêu (deliveries, 1-3 khối ghép combo): ${Object.entries(DELIVERIES).map(([k, d]) => `${k} = ${d.name}: ${d.desc} [tham số: ${d.params.map((p) => `${p[0]} ${p[2]}-${p[3]}`).join(', ') || 'không'}]`).join('\n')}.
Hiệu ứng lên mục tiêu (effects): ${Object.entries(EFFECTS).map(([k, e]) => `${k} (${e[0]}, ${e[1]}-${e[2]})`).join(', ')}; slowTime, burnTime = số giây.
Hiệu ứng bản thân (self): ${Object.entries(SELF_EFFECTS).map(([k, e]) => `${k} (${e[0]}, ${e[1]}-${e[2]})`).join(', ')}; hasteTime = số giây.
Hình đạn: ${Object.entries(SPRITES).map(([k, v]) => `${k}=${v}`).join(', ')}. Hạt: ${Object.keys(FX_KINDS).join(', ')}. Âm thanh: ${Object.keys(SKILL_SOUNDS).join(', ')}. Màu dạng #rrggbb.
Kẻ địch có trong game: ${Object.values(project.enemies).map((e) => e.name).join(', ')}.
Cân bằng: sát thương 6-40 (trùm / môi trường có thể cao hơn), hồi chiêu 0.8-8 giây; kỹ năng mạnh thì hồi chiêu lâu. Tên ngắn 2-3 từ tiếng Việt, gợi hình (ví dụ "Hàn Băng Chưởng", "Kiếm Khí Tung Hoành"). Mô tả 1 câu.`;
  }
  async function aiSuggest() {
    if (!aiReady()) { state.aiMsg = 'AI chưa sẵn sàng: mở tab 🤖 Trợ lý AI → Cài đặt AI để dán khoá Gemini miễn phí.'; return redraw(); }
    const req = prompt.value.trim() || 'Gợi ý 5 kỹ năng đa dạng cho nhân vật, kẻ địch và môi trường';
    if (!slotsOk(req)) return;
    state.aiBusy = true;
    state.aiMsg = '⏳ AI đang tổng hợp kỹ năng…';
    redraw();
    try {
      const out = await askAI({ system: system(), prompt: `Yêu cầu: ${req}\nTrả về 4-6 kỹ năng khác nhau, mỗi cái một ý tưởng rõ ràng, ghép từ các khối trên.`, schema: schemaFor(5), temperature: 0.9 });
      state.aiList = (out.abilities ?? []).slice(0, 8).map((x) => cleanAbility({ ...x, enemy: Object.keys(project.enemies)[0] }));
      state.aiMsg = state.aiList.length ? `✓ AI gợi ý ${state.aiList.length} kỹ năng - bấm "＋ Thêm" cái bạn thích.` : 'AI không gợi ý được, thử mô tả khác.';
    } catch (err) {
      state.aiMsg = `✕ ${err.message}`;
    }
    state.aiBusy = false;
    redraw();
  }
  async function aiMix(ids) {
    if (!aiReady()) { state.aiMsg = 'AI chưa sẵn sàng: mở tab 🤖 Trợ lý AI → Cài đặt AI.'; return redraw(); }
    state.aiBusy = true;
    state.aiMsg = '⏳ AI đang trộn kỹ năng…';
    redraw();
    try {
      const src = ids.map((id) => JSON.stringify({ ...abilities[id], ejected: undefined }));
      const out = await askAI({ system: system(), prompt: `Trộn các kỹ năng sau thành MỘT kỹ năng mới sáng tạo, kết hợp điểm mạnh và hình ảnh của từng cái (không chỉ cộng dồn). Đặt tên mới hay.\n${src.join('\n')}`, schema: schemaFor(1), temperature: 0.9 });
      add({ ...cleanAbility({ ...out, enemy: abilities[ids[0]].enemy }) });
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

