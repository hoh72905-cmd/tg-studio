// Tab "🧪 Luật chơi sáng tạo" (nâng cao): tự tạo cách chơi riêng - kiểu chơi, chỉnh luật, quy tắc "Khi ... thì ...".
import { GOALS, RULE_DEFAULTS, TRIGGER_ACTIONS, TRIGGER_EVENTS, TRIGGER_PRESETS } from '../runtime/rules.js';
import { bound, card, field, h, row } from './ui.js';

/** Bộ luật dựng sẵn: áp một lần ra một "cách chơi" khác hẳn. */
const RECIPES = [
  { icon: '🛡', name: 'Sinh tồn', desc: 'Trụ 90 giây trước các đợt quái, hồi máu khi hạ quái.', rules: { goal: 'survive', goalValue: 90, lifesteal: 3, triggers: [] } },
  { icon: '⏱', name: 'Đua tốc độ', desc: 'Tới cổng trong 60 giây, chạy nhanh ×1.3.', rules: { goal: 'timeattack', goalValue: 60, heroSpeed: 1.3 } },
  { icon: '💰', name: 'Săn vàng', desc: 'Nhặt 80 vàng mới mở cổng, vàng rơi ×2.', rules: { goal: 'collect', goalValue: 80, goldMul: 2 } },
  { icon: '🌙', name: 'Bóng đêm', desc: 'Chỉ thấy quanh mình, quái chậm hơn nhưng đau hơn.', rules: { darkness: true, enemySpeed: 0.8, enemyDamage: 1.3 } },
  { icon: '🪶', name: 'Mặt trăng', desc: 'Trọng lực thấp - nhảy cao, rơi chậm.', rules: { gravity: 0.45 } },
  { icon: '💀', name: 'Một mạng', desc: 'Không có bình máu, quái nhiều máu hơn - cho cao thủ.', rules: { hardcore: true, enemyHp: 1.3 } },
  { icon: '💥', name: 'Phản ứng dây chuyền', desc: 'Quái nổ khi chết, cuốn theo quái xung quanh.', rules: { explode: true, goal: 'kills', goalValue: 15 } },
  { icon: '🧛', name: 'Ma cà rồng', desc: 'Máu tự hồi, hút máu khi hạ quái, quái trâu hơn.', rules: { regen: 1, lifesteal: 5, enemyHp: 1.5 } },
];
const SLIDERS = [
  ['gravity', 'Trọng lực (màn hình ngang)', 0.3, 2, 0.05, 'Thấp = nhảy cao, rơi chậm'],
  ['heroSpeed', 'Tốc độ nhân vật', 0.5, 2, 0.05, ''],
  ['enemySpeed', 'Tốc độ kẻ địch', 0.3, 2.5, 0.05, ''],
  ['enemyHp', 'Máu kẻ địch', 0.3, 4, 0.1, ''],
  ['enemyDamage', 'Sát thương kẻ địch', 0, 4, 0.1, '0 = kẻ địch không gây sát thương'],
  ['goldMul', 'Vàng rơi ra', 0, 5, 0.1, ''],
  ['lifesteal', 'Hồi máu khi hạ 1 kẻ địch', 0, 30, 1, 'máu'],
  ['regen', 'Tự hồi máu mỗi giây', 0, 10, 0.5, 'máu / giây'],
];
const x = (v) => `×${Number(v).toFixed(2).replace(/\.?0+$/, '')}`;

export function rulesPanel(host, p, changed, { header } = {}) {
  const R = p.rules;
  const redraw = () => rulesPanel(host, p, changed, { header });
  const set = (patch) => {
    Object.assign(R, patch);
    changed('rules');
    redraw();
  };
  const isDefault = SLIDERS.every(([k]) => R[k] === RULE_DEFAULTS[k]) && R.goal === 'exit' && !R.hardcore && !R.explode && !R.darkness && !R.triggers.length;

  const goalCards = h('div', { class: 'wz-grid four' }, ...Object.entries(GOALS).filter(([k]) => k !== 'boss').map(([k, g]) =>
    h('button', { type: 'button', class: `wz-choice${R.goal === k ? ' active' : ''}`, 'data-goal': k, onclick: () => set({ goal: k, goalValue: k === 'kills' ? 12 : k === 'collect' ? 60 : k === 'timeattack' ? 90 : 60 }) },
      h('strong', {}, g.name), h('small', {}, g.desc))));

  const sliders = h('div', { class: 'rule-sliders' }, ...SLIDERS.map(([key, label, min, max, step, hint]) => {
    const out = h('strong', {}, key === 'lifesteal' || key === 'regen' ? String(R[key]) : x(R[key]));
    const input = h('input', { type: 'range', min, max, step, value: R[key] });
    input.addEventListener('input', () => {
      R[key] = Number(input.value);
      out.textContent = key === 'lifesteal' || key === 'regen' ? String(R[key]) : x(R[key]);
      changed('rules');
    });
    return h('label', { class: 'rule-slider' }, h('span', {}, label), input, out, hint ? h('small', { class: 'muted' }, hint) : null);
  }));

  const triggerRow = (t, i) => {
    const when = h('select', {}, ...Object.entries(TRIGGER_EVENTS).map(([k, v]) => h('option', { value: k }, v)));
    when.value = t.when;
    const act = h('select', {}, ...Object.entries(TRIGGER_ACTIONS).map(([k, v]) => h('option', { value: k }, v.name)));
    act.value = t.do;
    const every = h('input', { type: 'number', min: 1, max: 999, value: t.every ?? 1, class: 'num' });
    const value = h('input', { type: 'number', min: 0, max: 999, value: t.value ?? 0, class: 'num' });
    const text = h('input', { type: 'text', value: t.text ?? '', placeholder: 'Nội dung thông báo' });
    const sync = () => {
      Object.assign(t, { when: when.value, do: act.value, every: Number(every.value) || 1, value: Number(value.value) || 0, text: text.value });
      changed('rules');
    };
    for (const el of [when, act, every, value, text]) el.addEventListener('change', () => (sync(), redraw()));
    text.addEventListener('input', sync);
    const a = TRIGGER_ACTIONS[t.do];
    return h('div', { class: 'trigger-row', 'data-trigger': i },
      h('span', { class: 'kw' }, 'Khi'), when,
      t.when === 'timer' ? h('span', { class: 'kw' }, 'mỗi') : h('span', { class: 'kw' }, 'lần thứ'), every, t.when === 'timer' ? h('span', {}, 'giây') : h('span', { class: 'muted' }, '(cứ N lần)'),
      h('span', { class: 'kw' }, 'thì'), act,
      a?.value ? [value, h('span', { class: 'muted' }, a.value)] : null,
      a?.text ? text : null,
      h('button', { type: 'button', class: 'btn small danger', title: 'Xoá quy tắc', onclick: () => (R.triggers.splice(i, 1), changed('rules'), redraw()) }, '✕'),
    );
  };

  host.replaceChildren(h('section', { class: 'main wide' },
    ...(header ? header(redraw) : []),
    header ? h('div', { class: 'section-head' }, h('h2', {}, 'Tinh chỉnh luật chơi'),
      isDefault ? h('span', { class: 'badge' }, 'Đang dùng luật mặc định') : h('button', { type: 'button', class: 'btn small', onclick: () => confirm('Đưa mọi luật về mặc định?') && set(structuredClone(RULE_DEFAULTS)) }, '↺ Về luật mặc định')) : null,
    header ? null : h('section', { class: 'hero-banner small' },
      h('div', { class: 'hero-text' },
        h('span', { class: 'eyebrow' }, 'Nâng cao · Luật chơi sáng tạo'),
        h('h1', {}, 'Tự tạo ', h('span', { class: 'grad' }, 'cách chơi của riêng bạn')),
        h('p', {}, 'Đổi mục tiêu, trọng lực, tốc độ, độ khó và đặt quy tắc "Khi … thì …" để game của bạn chơi khác hẳn. Áp dụng cho chế độ chơi tự do; màn chiến dịch có thể chọn kiểu chơi riêng ở tab 🗺 Chiến dịch.'),
        h('div', { class: 'row' },
          isDefault ? h('span', { class: 'badge' }, 'Đang dùng luật mặc định') : h('button', { type: 'button', class: 'btn', onclick: () => confirm('Đưa mọi luật về mặc định?') && set(structuredClone(RULE_DEFAULTS)) }, '↺ Về luật mặc định'),
        ),
      ),
    ),
    card(header ? 'Bộ luật nhanh (giữ nguyên góc nhìn)' : 'Bộ luật dựng sẵn - bấm để áp dụng',
      h('div', { class: 'recipe-grid' }, ...RECIPES.map((r) => h('button', { type: 'button', class: 'recipe', 'data-recipe': r.name, onclick: () => set({ ...structuredClone(RULE_DEFAULTS), ...structuredClone(r.rules), triggers: [...(r.rules.triggers ?? R.triggers)] }) },
        h('span', { class: 'recipe-icon' }, r.icon), h('strong', {}, r.name), h('small', {}, r.desc)))),
    ),
    card('1. Kiểu chơi mỗi vùng',
      goalCards,
      GOALS[R.goal]?.value ? row(field(GOALS[R.goal].value, bound(R, 'goalValue', () => changed('rules'), { type: 'number', min: 1, max: 999 }))) : null,
    ),
    card('2. Chỉnh luật', sliders,
      row(
        field('Một mạng (không có bình máu)', bound(R, 'hardcore', () => changed('rules'), { type: 'checkbox' })),
        field('Kẻ địch nổ khi chết', bound(R, 'explode', () => changed('rules'), { type: 'checkbox' })),
        field('Bóng tối (chỉ thấy quanh mình)', bound(R, 'darkness', () => changed('rules'), { type: 'checkbox' })),
      ),
    ),
    card('3. Quy tắc "Khi … thì …"',
      h('p', { class: 'muted small' }, 'Mỗi quy tắc: khi một sự kiện xảy ra (đủ N lần, hoặc mỗi N giây) thì làm một việc. Kết hợp nhiều quy tắc để tạo cơ chế mới.'),
      h('div', { class: 'triggers' }, ...(R.triggers.length ? R.triggers.map(triggerRow) : [h('p', { class: 'muted' }, 'Chưa có quy tắc nào.')])),
      row(
        h('button', { type: 'button', class: 'btn primary', id: 'add-trigger', onclick: () => (R.triggers.push({ when: 'kill', every: 3, do: 'heal', value: 10 }), changed('rules'), redraw()) }, '＋ Thêm quy tắc'),
        h('span', { class: 'muted small' }, 'hoặc thêm mẫu:'),
        ...TRIGGER_PRESETS.map((pre) => h('button', { type: 'button', class: 'chip', title: pre.desc, onclick: () => (R.triggers.push(structuredClone(pre.trigger)), changed('rules'), redraw()) }, `＋ ${pre.name}`)),
      ),
    ),
  ));
}
