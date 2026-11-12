// Bước ① - thiết kế thể loại game: góc nhìn (màn hình ngang / nhìn từ trên) + thể loại mẫu + AI thiết kế thể loại.
// Phần luật chi tiết (kiểu chơi, chỉnh luật, quy tắc Khi…thì…) nằm ngay dưới, dùng chung với rules.js.
import { GENRES } from '../runtime/defaults.js';
import { GOALS, RULE_DEFAULTS, TRIGGER_ACTIONS, TRIGGER_EVENTS } from '../runtime/rules.js';
import { aiReady } from './ai.js';
import { aiGenre } from './ai-gen.js';
import { h } from './ui.js';

const TO_TD = { shambler: 'td-chaser', brute: 'td-tank', archer: 'td-shooter', bat: 'td-chaser', warden: 'td-boss' };
const TO_PF = { 'td-chaser': 'shambler', 'td-tank': 'brute', 'td-shooter': 'archer', 'td-boss': 'warden' };
const TD_SPRITE = { 'td-chaser': 123, 'td-tank': 109, 'td-shooter': 121, 'td-boss': 110 };

/** Đổi góc nhìn của dự án: kẻ địch đổi hành vi theo vai trò, bản đồ vẽ tay của góc nhìn cũ tạm tắt. */
export function convertGenre(p, target) {
  const q = structuredClone(p);
  if (q.genre === target) return q;
  const map = target === 'topdown' ? TO_TD : TO_PF;
  for (const e of Object.values(q.enemies)) {
    e.archetype = map[e.archetype] ?? e.archetype;
    if (target === 'topdown' && e.sprite == null) e.sprite = TD_SPRITE[e.archetype] ?? 123;
  }
  q.genre = target;
  if (target === 'topdown') q.hero.sprite ??= 97;
  for (const b of q.biomes) b.useMap = false;
  return q;
}

/** Thể loại mẫu: góc nhìn + luật + chỉnh nhân vật. */
export const GENRE_PRESETS = [
  { icon: '⚔', name: 'Hành động đi cảnh', view: 'platformer', desc: 'Chạy, nhảy, chém combo, tìm cổng ra. Kiểu Dead Cells.', rules: {} },
  { icon: '🏃', name: 'Đua tốc độ', view: 'platformer', desc: 'Tới cổng trong 75 giây, chạy nhanh, nhảy xa.', rules: { goal: 'timeattack', goalValue: 75, heroSpeed: 1.3, gravity: 0.9 } },
  { icon: '💰', name: 'Săn kho báu', view: 'platformer', desc: 'Nhặt 60 vàng mới mở cổng, vàng rơi gấp đôi.', rules: { goal: 'collect', goalValue: 60, goldMul: 2 } },
  { icon: '🌙', name: 'Phiêu lưu mặt trăng', view: 'platformer', desc: 'Trọng lực thấp: nhảy cao, rơi chậm, nhảy đôi.', rules: { gravity: 0.45, heroSpeed: 1.1 }, hero: { doubleJump: true } },
  { icon: '🛡', name: 'Đấu trường sinh tồn', view: 'topdown', desc: 'Trụ 120 giây, quái kéo tới từng đợt, hút máu khi hạ quái.', rules: { goal: 'survive', goalValue: 120, lifesteal: 3, triggers: [{ when: 'timer', every: 20, do: 'spawn', value: 2 }] } },
  { icon: '🕯', name: 'Hầm ngục kinh dị', view: 'topdown', desc: 'Chỉ thấy quanh mình, quái chậm nhưng đánh rất đau.', rules: { darkness: true, enemySpeed: 0.85, enemyDamage: 1.4 } },
  { icon: '🎯', name: 'Săn quái dây chuyền', view: 'topdown', desc: 'Hạ 15 quái, quái nổ khi chết cuốn theo quái xung quanh.', rules: { goal: 'kills', goalValue: 15, explode: true } },
  { icon: '💀', name: 'Thử thách một mạng', view: 'platformer', desc: 'Không bình máu, quái trâu hơn - dành cho cao thủ.', rules: { hardcore: true, enemyHp: 1.2 } },
];

let aiState = { busy: false, result: null, error: '', prompt: '' };

/**
 * Phần đầu của bước ①: góc nhìn, thể loại mẫu, AI thiết kế. actions: { replace(project), changed(reason), onTest() }
 */
export function genreHeader(p, { replace, changed, onTest, redraw, go }) {
  const applyPreset = (preset, extraHero = {}) => {
    let q = structuredClone(p);
    if (preset.view && preset.view !== p.genre) {
      if (!confirm(`Thể loại này dùng góc nhìn "${GENRES[preset.view]}". Đổi góc nhìn cho game? (Kẻ địch tự đổi hành vi theo vai trò; hoàn tác được.)`)) return;
      q = convertGenre(q, preset.view);
    }
    q.rules = { ...structuredClone(RULE_DEFAULTS), ...structuredClone(preset.rules ?? {}) };
    q.rules.triggers ??= [];
    Object.assign(q.hero, preset.hero ?? {}, extraHero);
    q.meta = { ...q.meta, genreName: preset.name };
    replace(q);
  };
  const viewCard = (view, icon, desc) => h('button', { type: 'button', class: `wz-choice${p.genre === view ? ' active' : ''}`, 'data-view': view, onclick: () => {
    if (p.genre === view) return;
    if (!confirm(`Đổi góc nhìn sang "${GENRES[view]}"? Kẻ địch tự đổi hành vi theo vai trò, nhân vật / vùng đất / chiến dịch giữ nguyên. Hoàn tác được.`)) return;
    replace(convertGenre(p, view));
  } }, h('strong', {}, `${icon} ${GENRES[view]}`), h('small', {}, desc));

  // ---- AI thiết kế thể loại
  const ta = h('textarea', { rows: 2, placeholder: 'Mô tả cách chơi bạn muốn, ví dụ: ninja chạy trên mái nhà, càng nhanh càng nhiều điểm, rơi xuống là thua', id: 'genre-ai-prompt' });
  ta.value = aiState.prompt;
  ta.addEventListener('input', () => (aiState.prompt = ta.value));
  const r = aiState.result;
  const aiCard = h('section', { class: 'card ai-card genre-ai' },
    h('div', { class: 'ai-card-head' }, h('span', { class: 'ai-icon' }, '🤖'), h('div', {}, h('h3', {}, 'AI thiết kế thể loại game của bạn'), h('p', { class: 'muted small' }, 'Mô tả bằng lời - AI chọn góc nhìn, kiểu chơi, luật, quy tắc và chỉ số nhân vật cho hợp. Xem trước rồi mới áp dụng.'))),
    ta,
    h('div', { class: 'chips' }, ...['Sinh tồn ban đêm, quái kéo tới từng đợt', 'Đua nhặt kho báu trên các tầng mây', 'Hầm ngục kinh dị, ánh sáng yếu, quái mạnh', 'Đấu trường hỗn loạn, giết càng nhiều càng mạnh'].map((ex) => h('button', { type: 'button', class: 'chip', onclick: () => ((aiState.prompt = ex), redraw()) }, ex))),
    h('div', { class: 'row' }, h('button', { type: 'button', class: 'btn primary', id: 'genre-ai-run', disabled: aiState.busy, onclick: async () => {
      if (!aiReady()) return go?.('ai');
      if (!ta.value.trim()) return ta.focus();
      aiState = { ...aiState, busy: true, error: '' };
      redraw();
      try {
        aiState.result = await aiGenre(ta.value.trim(), p);
      } catch (err) {
        aiState.error = err.message;
      }
      aiState.busy = false;
      redraw();
    } }, aiState.busy ? '⏳ AI đang thiết kế…' : '✨ Thiết kế bằng AI')),
    aiState.error ? h('p', { class: 'warn' }, `✕ ${aiState.error}`) : null,
    r ? h('div', { class: 'ai-result' },
      h('h4', {}, `${r.genreName} · ${GENRES[r.view]?.split(' (')[0]}`),
      h('p', {}, r.pitch),
      h('p', { class: 'muted small' }, `Kiểu chơi: ${GOALS[r.goal]?.name}${GOALS[r.goal]?.value ? ` (${r.goalValue})` : ''} · trọng lực ×${r.gravity} · tốc độ ×${r.heroSpeed} · máu quái ×${r.enemyHp} · sát thương quái ×${r.enemyDamage}${r.darkness ? ' · bóng tối' : ''}${r.hardcore ? ' · một mạng' : ''}${r.explode ? ' · quái nổ' : ''}`),
      r.triggers.length ? h('ul', { class: 'small' }, ...r.triggers.map((t) => h('li', {}, `Khi ${TRIGGER_EVENTS[t.when]?.toLowerCase()} (${t.when === 'timer' ? `mỗi ${t.every} giây` : `cứ ${t.every} lần`}) → ${TRIGGER_ACTIONS[t.do]?.name}${t.value ? ` ${t.value}` : ''}${t.text ? `: "${t.text}"` : ''}`))) : null,
      h('p', { class: 'small' }, `Nhân vật: ${r.hero.hp} máu, tốc độ ${r.hero.speed}${p.genre === 'platformer' || r.view === 'platformer' ? `, lực nhảy ${r.hero.jump}${r.hero.doubleJump ? ', nhảy đôi' : ''}` : ''}`),
      r.tips?.length ? h('p', { class: 'muted small' }, '💡 ', r.tips.join(' · ')) : null,
      h('div', { class: 'row tight-row' },
        h('button', { type: 'button', class: 'btn primary small', id: 'genre-ai-apply', onclick: () => {
          const { genreName, pitch, view, hero, tips, ...rules } = r;
          applyPreset({ name: genreName, view, rules: { ...rules, triggers: rules.triggers.filter((t) => !(t.do === 'win' && ['area', 'timer'].includes(t.when))) } }, { hp: hero.hp, speed: hero.speed, jump: hero.jump, doubleJump: hero.doubleJump });
          aiState.result = null;
        } }, '✓ Áp dụng thể loại này'),
        h('button', { type: 'button', class: 'btn small', onclick: () => ((aiState.result = null), redraw()) }, 'Bỏ'),
      ),
    ) : null,
  );

  return [
    h('section', { class: 'hero-banner small' },
      h('div', { class: 'hero-text' },
        h('span', { class: 'eyebrow' }, 'Bước 1 · Thể loại & luật chơi'),
        h('h1', {}, 'Game của bạn ', h('span', { class: 'grad' }, 'chơi như thế nào?')),
        h('p', {}, 'Chọn góc nhìn, một thể loại mẫu hoặc mô tả cho AI - rồi tinh chỉnh luật bên dưới. Bấm ▶ Thử ngay để chơi thử cách chơi vừa chọn.'),
        h('div', { class: 'row' },
          p.meta?.genreName ? h('span', { class: 'badge' }, `Thể loại: ${p.meta.genreName}`) : null,
          h('button', { type: 'button', class: 'btn primary', id: 'genre-test', onclick: () => onTest?.() }, '▶ Thử cách chơi này'),
        ),
      ),
    ),
    h('section', { class: 'card' }, h('h3', {}, 'Góc nhìn'), h('div', { class: 'wz-grid two' },
      viewCard('platformer', '⚔', 'Nhìn ngang: chạy, nhảy, trọng lực, bục gỗ, gai. Bản đồ ghép phòng hoặc vẽ tay.'),
      viewCard('topdown', '🗝', 'Nhìn từ trên: đi 8 hướng, ngắm chuột, hầm ngục tự tạo hoặc vẽ tay.'),
    )),
    aiCard,
    h('section', { class: 'card' }, h('h3', {}, 'Thể loại mẫu - bấm để áp dụng'),
      h('div', { class: 'recipe-grid' }, ...GENRE_PRESETS.map((g) => h('button', { type: 'button', class: `recipe${p.meta?.genreName === g.name ? ' active' : ''}`, 'data-genre-preset': g.name, onclick: () => applyPreset(g) },
        h('span', { class: 'recipe-icon' }, g.icon), h('strong', {}, g.name), h('small', {}, g.desc), h('span', { class: 'view-badge' }, g.view === 'topdown' ? 'Nhìn từ trên' : 'Màn hình ngang')))),
    ),
  ];
}
