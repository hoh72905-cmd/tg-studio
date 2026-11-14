// Tab "🗺 Chiến dịch": chương → màn chơi, mục tiêu, sao, phần thưởng, lời thoại cốt truyện, lên cấp.
// Mỗi ô chữ có nút 💡 lấy gợi ý từ bộ ý tưởng (runtime/ideas.js).
import { setSelection } from './selection.js';
import { chapterName, dialogue, gameTitle, premise, villainName, MOODS } from '../runtime/ideas.js';
import { GOALS } from '../runtime/rules.js';
import { bound, card, field, h, row } from './ui.js';

const OBJECTIVES = Object.fromEntries(Object.entries(GOALS).map(([k, g]) => [k, g.name]));
const THEME_MOOD = { forest: 'forest', illusion: 'forest', cliffs: 'forest', dusk: 'forest', cemetery: 'night', swamp: 'night', town: 'night', church: 'night', neon: 'neon' };
const rnd = Math.random;
const uid = (p) => `${p}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

export const guessMood = (p) => (MOODS[p.campaign?.mood] ? p.campaign.mood : THEME_MOOD[p.biomes[0]?.theme] ?? 'kingdom');

/** Lời thoại <-> chữ: mỗi dòng "Tên: lời thoại", dòng không có "Tên:" là lời dẫn chuyện. */
export const linesToText = (lines) => (lines ?? []).map((l) => (l.speaker ? `${l.speaker}: ${l.text}` : l.text)).join('\n');
export function textToLines(text) {
  return String(text).split('\n').map((s) => s.trim()).filter(Boolean).map((s) => {
    const m = s.match(/^([^:]{1,32}):\s*(.+)$/);
    return m ? { speaker: m[1].trim(), text: m[2].trim() } : { speaker: '', text: s };
  });
}

/** Bật chiến dịch lần đầu: mỗi vùng đất thành một màn. */
function seedCampaign(p) {
  p.campaign.chapters = [{ id: uid('chuong'), name: chapterName(rnd, guessMood(p), 0), stages: p.biomes.map((b, i) => ({
    id: uid('man'), name: b.name, biome: b.id, objective: b.boss ? { type: 'boss' } : i % 2 ? { type: 'kills', count: 8 } : { type: 'exit' },
    par: 180, reward: { ash: 15 + 5 * i }, before: [], after: [],
  })) }];
  p.campaign.title ||= p.name;
  p.campaign.intro ||= p.description;
}

export function campaignPanel(host, p, changed, { onPlayStage } = {}) {
  const redraw = () => campaignPanel(host, p, changed, { onPlayStage });
  const c = p.campaign;
  const mood = guessMood(p);
  const idea = (fn) => h('button', { type: 'button', class: 'btn small', title: 'Gợi ý', onclick: () => (fn(), changed('campaign'), redraw()) }, '💡');
  const biomeOptions = Object.fromEntries(p.biomes.map((b, i) => [b.id, `${i + 1}. ${b.name}${b.boss ? ' ☠' : ''}`]));
  const bossOf = (st) => p.enemies[p.biomes.find((b) => b.id === st.biome)?.boss]?.name;

  const stageCard = (ch, st, si) => {
    const before = h('textarea', { rows: 3 });
    before.value = linesToText(st.before);
    before.addEventListener('input', () => ((st.before = textToLines(before.value)), changed('campaign')));
    const after = h('textarea', { rows: 2 });
    after.value = linesToText(st.after);
    after.addEventListener('input', () => ((st.after = textToLines(after.value)), changed('campaign')));
    const move = (d) => {
      const j = si + d;
      if (j < 0 || j >= ch.stages.length) return;
      [ch.stages[si], ch.stages[j]] = [ch.stages[j], ch.stages[si]];
      changed('campaign');
      redraw();
    };
    const warn = st.objective.type === 'boss' && !bossOf(st) ? h('div', { class: 'warn small' }, '⚠ Vùng đất này chưa có trùm - chọn trùm ở tab 🌋 Vùng đất, hoặc đổi mục tiêu.') : null;
    return h('div', { class: 'stage-card', 'data-stage': st.id, onpointerdown: () => setSelection('stage', st.id), onfocusin: () => setSelection('stage', st.id) },
      h('div', { class: 'stage-head' },
        h('span', { class: 'stage-num' }, st.objective.type === 'boss' ? '☠' : String(si + 1)),
        field('Tên màn', bound(st, 'name', () => changed('campaign'))),
        idea(() => (st.name = MOODS[mood].places[Math.floor(rnd() * MOODS[mood].places.length)])),
        h('span', { class: 'spacer' }),
        h('button', { type: 'button', class: 'btn small', title: 'Vẽ / sửa bản đồ của màn này', 'data-open-map': st.id, onclick: () => window.dispatchEvent(new CustomEvent('tg-open-map', { detail: { biome: p.biomes.findIndex((b) => b.id === st.biome), stage: st.id } })) }, '🧱 Bản đồ'),
        h('button', { type: 'button', class: 'btn small', title: 'Chơi thử màn này', onclick: () => onPlayStage?.(st.id) }, '▶ Chơi thử'),
        h('button', { type: 'button', class: 'btn small', onclick: () => move(-1) }, '↑'),
        h('button', { type: 'button', class: 'btn small', onclick: () => move(1) }, '↓'),
        h('button', { type: 'button', class: 'btn small danger', onclick: () => {
          if (!confirm(`Xoá màn "${st.name}"?`)) return;
          ch.stages.splice(si, 1);
          changed('campaign');
          redraw();
        } }, 'Xoá'),
      ),
      h('div', { class: 'grid3 tight' },
        field('Vùng đất (bản đồ, kẻ địch)', bound(st, 'biome', () => (changed('campaign'), redraw()), { options: biomeOptions })),
        field('Kiểu chơi / mục tiêu', bound(st.objective, 'type', () => {
          st.objective.count ??= { kills: 10, survive: 60, collect: 50, timeattack: 90 }[st.objective.type];
          changed('campaign');
          redraw();
        }, { options: OBJECTIVES })),
        GOALS[st.objective.type]?.value ? field(GOALS[st.objective.type].value, bound(st.objective, 'count', () => changed('campaign'), { type: 'number', min: 1, max: 999 })) : null,
        field('Thời gian chuẩn ★ (giây)', bound(st, 'par', () => changed('campaign'), { type: 'number', min: 20, max: 1800 })),
        field('Thưởng lần đầu (Tro)', bound(st.reward, 'ash', () => changed('campaign'), { type: 'number', min: 0, max: 999 })),
      ),
      warn,
      row(
        h('label', { class: 'field' }, h('span', {}, 'Lời thoại trước màn (mỗi dòng "Tên: lời", không có tên = lời dẫn chuyện)'), before),
        idea(() => (st.before = dialogue(rnd, 'before', p.hero.name, st.name, bossOf(st) ?? Object.values(p.enemies)[0]?.name ?? 'kẻ địch'))),
      ),
      row(
        h('label', { class: 'field' }, h('span', {}, 'Lời thoại sau khi thắng'), after),
        idea(() => (st.after = dialogue(rnd, 'after', p.hero.name, st.name, bossOf(st) ?? 'kẻ địch'))),
      ),
    );
  };

  const chapterCard = (ch, ci) => card(null,
    h('div', { class: 'stage-head' },
      h('strong', { class: 'chapter-label' }, `Chương ${ci + 1}`),
      field('Tên chương', bound(ch, 'name', () => changed('campaign'))),
      idea(() => (ch.name = chapterName(rnd, mood, Math.floor(rnd() * 5)))),
      h('span', { class: 'spacer' }),
      h('button', { type: 'button', class: 'btn small danger', onclick: () => {
        if (!confirm(`Xoá chương "${ch.name}" và mọi màn trong đó?`)) return;
        c.chapters.splice(ci, 1);
        changed('campaign');
        redraw();
      } }, 'Xoá chương'),
    ),
    ...ch.stages.map((st, si) => stageCard(ch, st, si)),
    row(
      h('button', { type: 'button', class: 'btn', onclick: () => {
        // màn mới kèm vùng đất mới (bản sao vùng của màn trước, khó hơn một chút)
        const prev = p.biomes.find((b) => b.id === ch.stages.at(-1)?.biome) ?? p.biomes.at(-1);
        const biome = { ...structuredClone(prev), id: uid('vung'), boss: null, scale: Number(((prev.scale ?? 1) + 0.12).toFixed(2)) };
        biome.name = MOODS[mood].places[Math.floor(rnd() * MOODS[mood].places.length)];
        p.biomes.push(biome);
        ch.stages.push({ id: uid('man'), name: biome.name, biome: biome.id, objective: { type: 'exit' }, par: 180, reward: { ash: 20 }, before: [], after: [] });
        changed('campaign');
        redraw();
      } }, '＋ Thêm màn (kèm vùng đất mới)'),
      h('button', { type: 'button', class: 'btn', onclick: () => {
        const first = p.biomes[0];
        ch.stages.push({ id: uid('man'), name: first.name, biome: first.id, objective: { type: 'exit' }, par: 180, reward: { ash: 20 }, before: [], after: [] });
        changed('campaign');
        redraw();
      } }, '＋ Thêm màn dùng vùng có sẵn'),
    ),
  );

  host.replaceChildren(h('section', { class: 'main wide' },
    card('Chiến dịch chinh phục',
      h('p', { class: 'muted' }, 'Người chơi đi qua bản đồ chinh phục: từng màn mở khoá dần, mỗi màn có mục tiêu, 3 sao, phần thưởng, lời thoại cốt truyện; nhân vật lên cấp khi hạ quái. Tắt đi thì game chơi kiểu "tự do" qua mọi vùng đất.'),
      row(
        field('Bật chiến dịch', bound(c, 'enabled', () => {
          if (c.enabled && !c.chapters.length) seedCampaign(p);
          changed('campaign');
          redraw();
        }, { type: 'checkbox' })),
        field('Tên chiến dịch', bound(c, 'title', () => changed('campaign'))),
        idea(() => (c.title = gameTitle(rnd, mood))),
      ),
      row(
        field('Lời mở đầu (hiện trước màn đầu tiên)', bound(c, 'intro', () => changed('campaign'), { type: 'textarea' })),
        idea(() => (c.intro = premise(rnd, mood, p.hero.name, villainName(rnd, mood)))),
      ),
    ),
    card('Lên cấp nhân vật',
      row(
        field('Bật lên cấp', bound(p.leveling, 'enabled', () => changed('campaign'), { type: 'checkbox' })),
        field('Máu thêm mỗi cấp', bound(p.leveling, 'hpPerLevel', () => changed('campaign'), { type: 'number', min: 0, max: 100 })),
        field('Sát thương thêm mỗi cấp (0.05 = 5%)', bound(p.leveling, 'dmgPerLevel', () => changed('campaign'), { type: 'number', min: 0, max: 1, step: 0.01 })),
        field('Cấp tối đa', bound(p.leveling, 'maxLevel', () => changed('campaign'), { type: 'number', min: 1, max: 99 })),
      ),
      h('p', { class: 'muted small' }, 'Kinh nghiệm nhận được khi hạ kẻ địch (kể cả khi thua màn). Lên cấp n cần 60 × n kinh nghiệm.'),
    ),
    ...(c.enabled ? c.chapters.map(chapterCard) : [h('p', { class: 'muted' }, 'Bật chiến dịch để chỉnh chương và màn. Nhanh nhất: dùng ✨ Trợ lý tạo game hoặc mẫu có nhãn "🗺 Chiến dịch".')]),
    c.enabled ? row(h('button', { type: 'button', class: 'btn primary', onclick: () => {
      c.chapters.push({ id: uid('chuong'), name: chapterName(rnd, mood, c.chapters.length), stages: [] });
      changed('campaign');
      redraw();
    } }, '＋ Thêm chương')) : null,
  ));
}
