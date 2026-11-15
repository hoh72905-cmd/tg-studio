// Thư viện tướng: 126 bộ kỹ năng có sẵn (21 hệ × 6 vai trò) - xem chiêu chạy trực tiếp, lấy cả bộ cho nhân vật chính,
// lấy chiêu lẻ về Xưởng kỹ năng để tháo ra sửa, và "🧩 Tướng tự ghép": chọn chiêu của nhiều tướng khác nhau ghép thành một bộ.
import { focusAbility, labProject, syncForgeSkills } from './forge.js';
import { labCastNow, labOpts, labRefresh, mountLabPreview } from './lab.js';
import { spriteThumb } from './fxpreview.js';
import { h } from './ui.js';
import { ELEMENTS, KIT_KEYS, ROLES, addKitSkill, applyKit, kitAbility, kitAbilityId, kitById, kitList } from '../runtime/kits.js';
import { cleanAbility } from '../runtime/abilities.js';

const SLOT_NAMES = ['K', 'U', 'I', 'O', 'Nội tại'];
const state = { role: '', el: '', q: '', id: 'mage-fire', preview: 0, pick: null, picks: [null, null, null, null, null], pickQuery: '' };
const norm = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').toLowerCase();

/** Mọi chiêu chọn được cho tướng tự ghép: chiêu của 126 tướng + kỹ năng đã có trong dự án. Mỗi mục: { ref, name, desc, icon, from }. */
function skillPool(project) {
  const out = [];
  for (const [id, ab] of Object.entries(project.abilities ?? {})) if (ab.owner !== 'env' && !id.startsWith('kit-')) out.push({ ref: `ab:${id}`, name: ab.name, desc: ab.desc, icon: ab.icon, from: 'Kỹ năng của tôi' });
  for (const k of kitList()) k.skills.forEach((s, i) => out.push({ ref: `kit:${k.id}:${i}`, name: s.n, desc: s.d, icon: s.ic, from: `${k.name} · ${SLOT_NAMES[i]}` }));
  return out;
}
/** Kỹ năng (dạng Xưởng kỹ năng) theo mã tham chiếu ở bộ ghép. */
function fromRef(project, ref) {
  if (!ref) return null;
  if (ref.startsWith('ab:')) return project.abilities?.[ref.slice(3)] ? cleanAbility(structuredClone(project.abilities[ref.slice(3)])) : null;
  const [, kid, i] = ref.split(':');
  return kitAbility(kid, Number(i));
}
const iconOf = (project, icon, size = 30) => spriteThumb(project, icon === 'bow' ? 'arrow' : icon === 'knives' ? 'knife' : icon || 'arrow', size);

/** Gắn một kỹ năng vào phím của nhân vật chính (bỏ gắn ở phím khác). */
function bindKey(project, key, abilityId) {
  project.hero.slots = { J: 'attack', K: 'skill', L: 'roll', U: '', I: '', O: '', ...(project.hero.slots ?? {}) };
  for (const [k, b] of Object.entries(project.hero.slots)) if (b === `ability:${abilityId}` && k !== key) project.hero.slots[k] = { J: 'attack', K: 'skill', L: 'roll' }[k] ?? '';
  project.hero.slots[key] = `ability:${abilityId}`;
}

export function heroesPanel(host, project, changed, { go } = {}) {
  const redraw = () => heroesPanel(host, project, changed, { go });
  const kit = kitById(state.id) ?? kitList()[0];
  state.id = kit.id;
  const save = (what = 'abilities') => {
    syncForgeSkills(project);
    changed(what);
  };
  // ---- dự án cho khung xem: chiêu đang chọn (của tướng, hoặc của bộ tự ghép)
  const previewAbility = () => {
    const ab = state.pick != null ? fromRef(project, state.picks[state.pick]) : kitAbility(kit.id, state.preview);
    if (!ab) return null;
    return { ...ab, trigger: { type: 'key' }, users: { hero: true, enemies: [] } }; // nội tại cũng tung bằng phím để xem
  };
  const source = (p) => {
    const ab = previewAbility();
    if (!ab) return null;
    return labProject({ ...p, abilities: { ...(p.abilities ?? {}), __kit: ab } }, '__kit', labOpts);
  };

  let shell = host.querySelector(':scope > .forge-shell.heroes-shell');
  if (!shell) {
    shell = h('div', { class: 'forge-shell heroes-shell' },
      h('aside', { class: 'side fs-tools hs-list' }),
      h('section', { class: 'fs-main hs-main' }),
      h('aside', { class: 'side right fs-preview' }, h('div', { class: 'fs-ph' }), h('div', { class: 'fs-stage', id: 'heroes-stage' }), h('div', { class: 'fs-pb' })));
    host.replaceChildren(shell);
  }
  const listCol = shell.querySelector('.hs-list');
  const mainCol = shell.querySelector('.hs-main');
  const prevCol = shell.querySelector('.fs-preview');

  // ================================================================ cột trái: lọc + danh sách tướng
  const q = norm(state.q);
  const shown = kitList().filter((k) => (!state.role || k.role === state.role) && (!state.el || k.el === state.el) && (!q || norm(`${k.name} ${k.skills.map((s) => s.n).join(' ')}`).includes(q)));
  const search = h('input', { type: 'search', class: 'fs-search', id: 'heroes-search', placeholder: 'Tìm tướng / tên chiêu…', value: state.q });
  search.addEventListener('input', () => {
    state.q = search.value;
    const keep = search.selectionStart;
    redraw();
    const s2 = document.querySelector('#heroes-search');
    s2?.focus();
    s2?.setSelectionRange(keep, keep);
  });
  listCol.replaceChildren(
    h('h3', {}, `🦸 Thư viện tướng (${kitList().length})`),
    search,
    h('div', { class: 'chips hs-roles' },
      h('button', { type: 'button', class: `chip${!state.role ? ' active' : ''}`, onclick: () => ((state.role = ''), redraw()) }, 'Mọi vai trò'),
      ...Object.entries(ROLES).map(([k, r]) => h('button', { type: 'button', class: `chip${state.role === k ? ' active' : ''}`, 'data-role': k, onclick: () => ((state.role = state.role === k ? '' : k), redraw()) }, `${r.icon} ${r.name}`))),
    h('div', { class: 'hs-els' },
      ...Object.entries(ELEMENTS).map(([k, e]) => h('button', { type: 'button', class: `hs-el${state.el === k ? ' active' : ''}`, 'data-el': k, title: `Hệ ${e.name}`, style: `--c:${e.color}`, onclick: () => ((state.el = state.el === k ? '' : k), redraw()) }, iconOf(project, e.icon, 20)))),
    h('small', { class: 'muted' }, `${shown.length} tướng`),
    h('div', { class: 'hs-grid' }, ...shown.map((k) => h('button', { type: 'button', class: `hs-card${k.id === kit.id && state.pick == null ? ' active' : ''}`, 'data-kit': k.id, style: `--c:${k.color}`, onclick: () => { state.id = k.id; state.preview = 0; state.pick = null; redraw(); } },
      iconOf(project, k.icon, 26), h('strong', {}, k.name), h('small', {}, `${ROLES[k.role].icon} ${k.roleName}`)))),
  );

  // ================================================================ cột giữa: chi tiết tướng + tướng tự ghép
  const bound = (abId) => Object.entries(project.hero.slots ?? {}).find(([, b]) => b === `ability:${abId}`)?.[0] ?? '';
  const skillCard = (s, i) => {
    const abId = kitAbilityId(kit.id, i);
    const have = Boolean(project.abilities?.[abId]);
    const key = have ? bound(abId) : '';
    const keySel = h('select', { 'data-bind-kit': i, title: 'Lấy chiêu này về rồi gắn vào phím' },
      h('option', { value: '' }, key ? `⌨ Phím ${key}` : '⌨ Gắn phím…'),
      ...['K', 'U', 'I', 'O', 'J', 'L'].map((k) => h('option', { value: k }, `Phím ${k}`)));
    keySel.addEventListener('change', () => {
      if (!keySel.value) return;
      const id = addKitSkill(project, kit.id, i);
      bindKey(project, keySel.value, id);
      save('hero');
      redraw();
    });
    return h('div', { class: `hs-skill${state.pick == null && state.preview === i ? ' active' : ''}${i === 4 ? ' passive' : ''}`, 'data-kit-skill': i },
      h('div', { class: 'hs-skill-head', onclick: () => { state.preview = i; state.pick = null; redraw(); } },
        h('span', { class: 'hs-key' }, SLOT_NAMES[i]), iconOf(project, s.ic, 30), h('strong', {}, s.n), h('span', { class: 'spacer' }), h('small', { class: 'muted' }, `hồi ${s.cd}s`)),
      h('p', { class: 'small' }, s.d),
      h('div', { class: 'row tight-row' },
        h('button', { type: 'button', class: 'btn small', 'data-kit-preview': i, onclick: () => { state.preview = i; state.pick = null; redraw(); setTimeout(labCastNow, 600); } }, '▶ Xem'),
        h('button', { type: 'button', class: 'btn small', 'data-kit-take': i, title: 'Lấy về Xưởng kỹ năng để tháo ra sửa / ghép thêm', onclick: () => { const id = addKitSkill(project, kit.id, i); focusAbility(id); save(); go?.('forge'); } }, have ? '✏ Sửa ở Xưởng' : '➕ Lấy về Xưởng'),
        h('button', { type: 'button', class: 'btn small', title: 'Cho vào bộ tự ghép', onclick: () => { const slot = Math.min(i, 4); state.picks[slot] = `kit:${kit.id}:${i}`; state.pick = slot; redraw(); } }, '🧩 Vào bộ ghép'),
        keySel));
  };

  // ---- 🧩 tướng tự ghép
  const pool = skillPool(project);
  const pq = norm(state.pickQuery);
  const pickSlot = state.pick;
  const pickerList = pickSlot != null
    ? h('div', { class: 'hs-pool' },
      (() => { const i = h('input', { type: 'search', class: 'fs-search', id: 'mix-search', placeholder: 'Tìm chiêu trong 630+ chiêu (lửa, kéo, choáng, trụ...)', value: state.pickQuery }); i.addEventListener('input', () => { state.pickQuery = i.value; const k = i.selectionStart; redraw(); const i2 = document.querySelector('#mix-search'); i2?.focus(); i2?.setSelectionRange(k, k); }); return i; })(),
      h('div', { class: 'hs-pool-list' }, ...pool.filter((x) => !pq || norm(`${x.name} ${x.desc} ${x.from}`).includes(pq)).slice(0, 80).map((x) => h('button', { type: 'button', class: `hs-pool-item${state.picks[pickSlot] === x.ref ? ' active' : ''}`, 'data-pool': x.ref, title: x.desc, onclick: () => { state.picks[pickSlot] = x.ref; redraw(); setTimeout(labCastNow, 600); } },
        iconOf(project, x.icon, 22), h('span', {}, h('strong', {}, x.name), h('small', { class: 'muted' }, ` · ${x.from}`))))))
    : null;
  const mixer = h('section', { class: 'card hs-mixer', id: 'kit-mixer' },
    h('h3', {}, '🧩 Tướng tự ghép - lấy chiêu của nhiều tướng ghép thành bộ của bạn'),
    h('div', { class: 'hs-slots' }, ...SLOT_NAMES.map((name, i) => {
      const ab = fromRef(project, state.picks[i]);
      return h('button', { type: 'button', class: `hs-slot${state.pick === i ? ' active' : ''}${ab ? ' full' : ''}`, 'data-mix-slot': i, onclick: () => { state.pick = state.pick === i ? null : i; state.pickQuery = ''; redraw(); } },
        h('span', { class: 'hs-key' }, name), ab ? iconOf(project, ab.icon, 28) : h('span', { class: 'hs-empty' }, '＋'), h('small', {}, ab ? ab.name : 'Chọn chiêu'));
    })),
    pickerList,
    h('div', { class: 'row' },
      h('button', { type: 'button', class: 'btn primary', id: 'kit-mix-apply', disabled: !state.picks.some(Boolean), onclick: () => {
        state.picks.forEach((ref, i) => {
          const ab = fromRef(project, ref);
          if (!ab) return;
          const id = ref.startsWith('ab:') ? ref.slice(3) : `mix-${['k', 'u', 'i', 'o', 'p'][i]}`;
          if (!ref.startsWith('ab:')) project.abilities[id] = { ...ab, kit: undefined, trigger: i === 4 ? ab.trigger : { ...ab.trigger, type: 'key' } };
          if (i < 4) bindKey(project, KIT_KEYS[i], id);
        });
        save('hero');
        alert('Đã gắn bộ tự ghép cho nhân vật chính (K U I O + nội tại). Bấm ▶ Chơi thử để đánh thử.');
        redraw();
      } }, '⚡ Dùng bộ này cho nhân vật chính'),
      h('button', { type: 'button', class: 'btn', id: 'kit-mix-roster', disabled: !state.picks.slice(0, 4).some(Boolean), title: 'Lưu thành một tướng chọn được trong Đấu trường của game', onclick: () => {
        const name = prompt('Tên tướng tự ghép:', 'Tướng của tôi');
        if (!name?.trim()) return;
        project.roster ??= [];
        const skills = state.picks.map((ref, i) => {
          const ab = fromRef(project, ref);
          if (!ab) return null;
          const id = `rs-${Date.now().toString(36)}-${i}`;
          project.abilities[id] = { ...ab, kit: undefined, trigger: i === 4 ? ab.trigger : { ...ab.trigger, type: 'key' } };
          return id;
        });
        project.roster.push({ id: `t${Date.now().toString(36)}`, name: name.trim().slice(0, 30), icon: fromRef(project, state.picks[0])?.icon ?? 'em:⭐', hp: project.hero.hp, speed: project.hero.speed, skills: skills.slice(0, 4), passive: skills[4] ?? null });
        save('roster');
        alert(`Đã lưu tướng "${name.trim()}" vào đội hình Đấu trường của game.`);
        redraw();
      } }, '💾 Lưu thành tướng (Đấu trường)'),
      h('button', { type: 'button', class: 'btn small', onclick: () => { state.picks = [null, null, null, null, null]; state.pick = null; redraw(); } }, 'Làm lại')),
    h('p', { class: 'muted small' }, 'Bấm một ô (K / U / I / O / Nội tại) rồi chọn chiêu ở danh sách - khung bên phải chạy thử ngay. Chiêu lấy về vẫn tháo ra sửa được ở Xưởng kỹ năng.'));

  const R = ROLES[kit.role];
  mainCol.replaceChildren(
    h('section', { class: 'card hs-head', style: `--c:${kit.color}` },
      h('div', { class: 'forge-head' },
        iconOf(project, kit.icon, 48),
        h('div', {}, h('h2', { class: 'hs-name' }, kit.name), h('small', { class: 'muted' }, `${R.icon} ${R.name} · Hệ ${kit.elName} · máu gợi ý ${kit.stats.hp}, tốc độ ${kit.stats.speed}`)),
        h('span', { class: 'spacer' }),
        h('button', { type: 'button', class: 'btn primary', id: 'kit-apply', title: 'Thêm 5 chiêu vào dự án, gắn 4 chiêu vào phím K U I O', onclick: () => { applyKit(project, kit.id); save('hero'); alert(`Nhân vật chính đã mang bộ kỹ năng "${kit.name}" (K U I O + nội tại).`); redraw(); } }, '⚡ Dùng cả bộ cho nhân vật chính'),
        h('button', { type: 'button', class: 'btn', id: 'kit-apply-stats', title: 'Dùng cả bộ + đổi máu, tốc độ, vũ khí theo vai trò', onclick: () => { applyKit(project, kit.id, { stats: true }); save('hero'); redraw(); } }, '+ chỉ số vai trò')),
      h('p', {}, kit.desc)),
    h('div', { class: 'hs-skills' }, ...kit.skills.map(skillCard)),
    mixer,
  );

  // ================================================================ cột phải: xem chiêu chạy trực tiếp
  const cur = previewAbility();
  const auto = h('input', { type: 'checkbox', id: 'heroes-auto' });
  auto.checked = labOpts.auto;
  auto.addEventListener('change', () => ((labOpts.auto = auto.checked), labRefresh(project)));
  prevCol.querySelector('.fs-ph').replaceChildren(
    h('strong', {}, cur ? `▶ ${cur.name}` : '▶ Xem chiêu'),
    h('div', { class: 'row tight-row' },
      h('button', { type: 'button', class: 'btn small primary', id: 'heroes-cast', onclick: () => labCastNow() }, '⚡ Tung ngay'),
      h('label', { class: 'check small' }, auto, 'Tự tung'),
      h('span', { class: 'seg-group lab-view' }, ...[['platformer', '🏃'], ['topdown', '🧭']].map(([v, l]) => h('button', { type: 'button', class: `seg${(labOpts.view ?? project.genre) === v ? ' active' : ''}`, 'data-lab-view': v, title: v === 'platformer' ? 'Xem ở bản đồ màn hình ngang' : 'Xem ở bản đồ đi tự do', onclick: () => { labOpts.view = v === project.genre ? null : v; redraw(); } }, l)))));
  const stage = prevCol.querySelector('.fs-stage');
  if (cur) mountLabPreview(stage, project, source);
  prevCol.querySelector('.fs-pb').replaceChildren(
    cur ? h('section', { class: 'card' }, h('strong', {}, cur.name), h('p', { class: 'small' }, cur.desc), h('small', { class: 'muted' }, `Hồi chiêu ${cur.cooldown} giây · ${cur.actions.length} dụng cụ lắp ghép`)) : null,
    h('section', { class: 'card' },
      h('strong', {}, '💡 Gợi ý'),
      h('ul', { class: 'small' },
        h('li', {}, '"⚡ Dùng cả bộ": nhân vật chính có ngay 4 chiêu ở phím K U I O và một nội tại.'),
        h('li', {}, '"➕ Lấy về Xưởng": chiêu thành kỹ năng của bạn - tháo dụng cụ, đổi màu, đổi hình, ghép thêm tuỳ ý.'),
        h('li', {}, '🧩 Tướng tự ghép: chiêu của Pháp Sư Lửa ở K, móc kéo của Hộ Vệ Thép ở U... ghép thoải mái.'))),
  );
}
