// Tab "✨ Trợ lý tạo game": trả lời vài câu hỏi (thể loại, bối cảnh, ý tưởng, quy mô) là có ngay một game hoàn chỉnh
// với chiến dịch chinh phục, cốt truyện, kẻ địch, trùm, lời thoại. Không cần lập trình, không cần mạng.
import { GENRES } from '../runtime/defaults.js';
import { SETTINGS, buildGame } from '../runtime/generator.js';
import { gameTitle, heroName, premise, villainName } from '../runtime/ideas.js';
import { LIBRARY_BY_ID } from '../runtime/library.js';
import { themePreview } from './forms.js';
import { h } from './ui.js';

const DIFFS = { easy: ['Dễ', 'Kẻ địch yếu hơn, hợp người mới'], normal: ['Vừa', 'Cân bằng'], hard: ['Khó', 'Kẻ địch trâu, đánh đau'] };
const state = { genre: 'platformer', setting: 'kingdom', title: '', hero: '', premise: '', chapters: 3, stagesPer: 3, difficulty: 'normal' };
const rnd = Math.random;

function refreshIdeas(all = true) {
  if (all || !state.hero) state.hero = heroName(rnd);
  if (all || !state.title) state.title = gameTitle(rnd, state.setting);
  state.premise = premise(rnd, state.setting, state.hero, villainName(rnd, state.setting));
}

/** Ảnh nhỏ một nhân vật thư viện. */
function libThumb(id, size = 40) {
  const e = LIBRARY_BY_ID[id];
  const c = h('canvas', { width: size, height: size, class: 'wz-sprite' });
  if (!e) return c;
  const img = new Image();
  img.onload = () => {
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    const k = Math.min(size / e.frameW, size / e.frameH);
    ctx.drawImage(img, 0, 0, e.frameW, e.frameH, (size - e.frameW * k) / 2, size - e.frameH * k, e.frameW * k, e.frameH * k);
  };
  img.src = e.file;
  return c;
}

export function wizardPanel(host, { onCreate }) {
  if (!state.premise) refreshIdeas();
  const render = () => wizardPanel(host, { onCreate });
  const step = (n, title, ...children) => h('section', { class: 'card wz-step' }, h('div', { class: 'wz-step-head' }, h('span', { class: 'step-n' }, String(n)), h('h3', {}, title)), ...children);
  const choice = (key, value, content, extra = '') => h('button', { type: 'button', class: `wz-choice${state[key] === value ? ' active' : ''} ${extra}`, 'data-choice': `${key}:${value}`, onclick: () => {
    state[key] = value;
    if (key === 'setting') refreshIdeas();
    render();
  } }, ...content);
  const input = (key, attrs = {}) => {
    const el = h(attrs.textarea ? 'textarea' : 'input', { ...(attrs.textarea ? { rows: 3 } : { type: 'text' }), class: 'grow', id: `wz-${key}` });
    el.value = state[key];
    el.addEventListener('input', () => (state[key] = el.value));
    return el;
  };
  const dice = (fn, title = 'Gợi ý khác') => h('button', { type: 'button', class: 'btn', title, onclick: () => (fn(), render()) }, '🎲');
  const totalStages = state.chapters * state.stagesPer;
  const S = SETTINGS[state.setting];

  host.replaceChildren(h('section', { class: 'main wide wizard' },
    h('section', { class: 'hero-banner small' },
      h('div', { class: 'hero-text' },
        h('span', { class: 'eyebrow' }, 'Trợ lý tạo game'),
        h('h1', {}, 'Trả lời 4 câu - có ngay ', h('span', { class: 'grad' }, 'game hoàn chỉnh')),
        h('p', {}, 'Trợ lý dựng sẵn chiến dịch chinh phục: các màn chơi khó dần, kẻ địch, trùm cuối mỗi chương, cốt truyện và lời thoại. Tạo xong bạn vẫn sửa được mọi thứ.'),
      ),
    ),
    step(1, 'Thể loại game',
      h('div', { class: 'wz-grid two' },
        choice('genre', 'platformer', [h('strong', {}, '⚔ ', GENRES.platformer), h('small', {}, 'Chạy, nhảy, chém combo qua các vùng đất. Bản đồ ghép từ phòng tự vẽ.')]),
        choice('genre', 'topdown', [h('strong', {}, '🗝 ', GENRES.topdown), h('small', {}, 'Đi 8 hướng, ngắm chuột, khám phá hầm ngục tạo tự động.')]),
      ),
    ),
    step(2, 'Bối cảnh',
      h('div', { class: 'wz-grid four' }, ...Object.entries(SETTINGS).map(([id, st]) => choice('setting', id, [
        themePreview(st.themes[0], 200, 84),
        h('strong', {}, `${st.icon} ${st.name}`),
        h('small', {}, st.desc),
        h('div', { class: 'wz-roster' }, ...st.roster.slice(0, 5).map((r) => libThumb(r.lib, 30))),
      ], 'media'))),
    ),
    step(3, 'Ý tưởng (bấm 🎲 để nhận gợi ý)',
      h('div', { class: 'wz-row' }, h('label', {}, 'Tên game'), input('title'), dice(() => (state.title = gameTitle(rnd, state.setting)))),
      h('div', { class: 'wz-row' }, h('label', {}, 'Nhân vật chính'), input('hero'), dice(() => (state.hero = heroName(rnd)))),
      h('div', { class: 'wz-row' }, h('label', {}, 'Cốt truyện'), input('premise', { textarea: true }), dice(() => (state.premise = premise(rnd, state.setting, state.hero, villainName(rnd, state.setting))))),
      h('button', { type: 'button', class: 'btn small', onclick: () => (refreshIdeas(), render()) }, '🎲 Gợi ý tất cả'),
    ),
    step(4, 'Quy mô và độ khó',
      h('div', { class: 'wz-row' }, h('label', {}, 'Số chương'), ...[1, 2, 3, 4, 5].map((n) => choice('chapters', n, [String(n)], 'chip-like'))),
      h('div', { class: 'wz-row' }, h('label', {}, 'Màn mỗi chương'), ...[2, 3, 4, 5].map((n) => choice('stagesPer', n, [String(n)], 'chip-like'))),
      h('div', { class: 'wz-row' }, h('label', {}, 'Độ khó'), ...Object.entries(DIFFS).map(([k, [label, tip]]) => h('span', { title: tip }, choice('difficulty', k, [label], 'chip-like')))),
      h('p', { class: 'muted' }, `= ${totalStages} màn chơi, ${state.chapters} trùm (cuối mỗi chương), khoảng ${Math.round(totalStages * 3)}-${Math.round(totalStages * 5)} phút chơi. Nhân vật lên cấp khi hạ quái; mỗi màn có 3 sao.`),
    ),
    h('div', { class: 'wz-create' },
      h('button', { type: 'button', class: 'btn primary big', id: 'wz-create', onclick: () => {
        const project = buildGame({ ...state, seed: Math.floor(Math.random() * 1e9) });
        onCreate(project);
      } }, '✨ Tạo game ngay'),
      h('span', { class: 'muted' }, `${S.icon} ${S.name} · ${GENRES[state.genre]}`),
    ),
  ));
}
