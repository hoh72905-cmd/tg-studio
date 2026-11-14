// Cố vấn AI: bảng độ khó theo chương / màn (tính từ chỉ số), bot "phá đảo thử" chơi thật từng màn để đo,
// rồi AI (Gemini) phân tích và đề xuất chỉnh cụ thể - mỗi đề xuất có nút "Áp dụng".
import { askAI, aiReady } from './ai.js';
import { gameStructure } from './navigator.js';
import { h } from './ui.js';
import { rules } from '../runtime/rules.js';

const state = { bot: null, botRunning: false, maxStages: 12, timePer: 30, ai: null, aiBusy: false, aiMsg: '' };
let botFrame = null;

/** Độ khó tính từ chỉ số: với mỗi màn - số đòn để hạ kẻ địch, số đòn kẻ địch cần để hạ nhân vật. */
export function difficultyTable(p) {
  const R = { ...rules(), ...(p.rules ?? {}) };
  const w = p.weapons[p.hero.startWeapon] ?? Object.values(p.weapons)[0];
  const hit = Math.max(1, (w?.combo ?? []).reduce((n, s) => n + (s.damage ?? 0), 0) / Math.max(1, w?.combo?.length ?? 1));
  const heroHp = Math.max(1, p.hero.hp ?? 100);
  const rows = gameStructure(p).map((it) => {
    const b = p.biomes[it.biome];
    const scale = b.scale ?? 1;
    const pool = Object.entries(b.enemies ?? {}).filter(([id, wt]) => wt > 0 && p.enemies[id]);
    const total = pool.reduce((n, [, wt]) => n + wt, 0) || 1;
    let kill = 0;
    let die = 0;
    for (const [id, wt] of pool) {
      const e = p.enemies[id];
      const hp = e.hp * scale * (R.enemyHp || 1);
      const dmg = Math.max(1, e.damage * (1 + (scale - 1) * 0.6) * (R.enemyDamage ?? 1));
      kill += (hp / hit) * (wt / total);
      die += (heroHp / dmg) * (wt / total);
    }
    const boss = b.boss && p.enemies[b.boss] ? p.enemies[b.boss] : null;
    const bossKill = boss ? Math.ceil((boss.hp * scale * (R.enemyHp || 1)) / hit) : 0;
    // chỉ số khó: quái càng trâu (nhiều đòn để hạ) và càng đau (ít đòn để hạ mình) thì càng khó; mật độ quái nhân thêm
    const index = pool.length ? Math.round(((kill / Math.max(1, die)) * 100 + (b.density ?? 0.6) * 30 + (boss ? bossKill / 6 : 0))) : 0;
    return { ...it, kinds: pool.length, kill: Math.round(kill * 10) / 10, die: Math.round(die * 10) / 10, boss: boss?.name ?? '', bossKill, index, density: b.density ?? 0.6 };
  });
  rows.forEach((r, i) => (r.spike = i > 0 && rows[i - 1].index > 0 && r.index > rows[i - 1].index * 1.45));
  return { rows, hit: Math.round(hit), heroHp };
}

/** Các thay đổi AI được phép đề xuất (áp dụng bằng một nút). */
const FIELDS = {
  'hero.hp': ['Máu nhân vật', 10, 500], 'hero.speed': ['Tốc độ chạy', 60, 300], 'hero.jump': ['Lực nhảy', 200, 600], 'hero.flasks': ['Số bình máu', 0, 9],
  'enemy.hp': ['Máu kẻ địch', 1, 5000], 'enemy.damage': ['Sát thương kẻ địch', 0, 500], 'enemy.speed': ['Tốc độ kẻ địch', 0, 400],
  'biome.density': ['Mật độ kẻ địch của vùng', 0.1, 1.2], 'biome.scale': ['Hệ số mạnh của vùng', 0.5, 4],
};
function applyChange(p, s) {
  const [obj, key] = s.field.split('.');
  const [, min, max] = FIELDS[s.field] ?? [];
  if (min == null) return false;
  const v = Math.max(min, Math.min(max, Number(s.value)));
  if (!Number.isFinite(v)) return false;
  if (obj === 'hero') p.hero[key] = v;
  else if (obj === 'enemy' && p.enemies[s.id]) p.enemies[s.id][key] = Math.round(v);
  else if (obj === 'biome') {
    const b = p.biomes.find((x) => x.id === s.id) ?? p.biomes[Number(s.id)];
    if (!b) return false;
    b[key] = Math.round(v * 100) / 100;
  } else return false;
  return true;
}

/** Bảng kết quả bot (cập nhật tại chỗ khi bot đang chơi để không tải lại khung bot). */
function botTableEl() {
  const bot = state.bot;
  return h('table', { class: 'adv-table', id: 'adv-bot-table', hidden: !bot?.results?.length },
    h('thead', {}, h('tr', {}, h('th', {}, 'Màn'), h('th', {}, 'Kết quả'), h('th', {}, 'Thời gian'), h('th', {}, 'Máu còn'), h('th', {}, 'Bình máu'), h('th', {}, 'Hạ'))),
    h('tbody', {}, ...(bot?.results ?? []).map((r) => h('tr', { class: r.outcome === 'died' ? 'spike' : '' },
      h('td', {}, r.name), h('td', {}, { cleared: '✅ Qua', died: '💀 Gục', timeout: '⏱ Hết giờ' }[r.outcome]), h('td', {}, `${r.time}s`), h('td', {}, `${r.hpPct}%`), h('td', {}, String(r.flasks)), h('td', {}, String(r.kills))))));
}
function updateBotView() {
  const st = document.querySelector('#adv-bot-status');
  if (st) st.textContent = state.bot?.status ?? '';
  document.querySelector('#adv-bot-table')?.replaceWith(botTableEl());
}

export function advisorPanel(host, project, changed, { go } = {}) {
  const redraw = () => advisorPanel(host, project, changed, { go });
  const { rows, hit, heroHp } = difficultyTable(project);
  const maxIdx = Math.max(1, ...rows.map((r) => r.index));
  const table = h('div', { class: 'adv-table-wrap' }, h('table', { class: 'adv-table' },
    h('thead', {}, h('tr', {}, h('th', {}, '#'), h('th', {}, 'Màn / vùng'), h('th', { title: 'Số đòn chém trung bình để hạ một kẻ địch' }, 'Đòn hạ quái'), h('th', { title: 'Số đòn kẻ địch cần để hạ nhân vật' }, 'Đòn quái hạ bạn'), h('th', {}, 'Trùm'), h('th', {}, 'Độ khó'))),
    h('tbody', {}, ...rows.map((r, i) => h('tr', { class: r.spike ? 'spike' : '' },
      h('td', {}, String(i + 1)),
      h('td', {}, h('button', { type: 'button', class: 'linkish', title: 'Mở bản đồ màn này', onclick: () => window.dispatchEvent(new CustomEvent('tg-open-map', { detail: { biome: r.biome, stage: r.stage } })) }, `${r.chapter != null ? `C${r.chapter + 1} · ` : ''}${r.label}`), r.sub ? h('small', { class: 'muted' }, ` · ${r.sub}`) : null),
      h('td', {}, r.kinds ? String(r.kill) : '-'),
      h('td', { class: r.die && r.die < 5 ? 'bad' : '' }, r.kinds ? String(r.die) : '-'),
      h('td', {}, r.boss ? `☠ ${r.boss} (${r.bossKill} đòn)` : ''),
      h('td', {}, h('span', { class: 'adv-bar' }, h('span', { style: `width:${(r.index / maxIdx) * 100}%` })), ` ${r.index}`, r.spike ? h('span', { class: 'warn small' }, ' ⚠ tăng vọt') : null))))));
  const bot = state.bot;
  const botTable = botTableEl();
  const botWrap = h('div', { class: 'adv-bot-frame' });
  const startBot = () => {
    state.bot = { results: [], status: 'Đang mở game…', total: 0 };
    state.botRunning = true;
    redraw();
  };
  const ai = state.ai;
  host.replaceChildren(h('section', { class: 'main advisor' },
    h('div', { class: 'adv-grid' },
      h('section', { class: 'card' },
        h('h3', {}, '📊 Độ khó theo chương / màn (tính từ chỉ số)'),
        h('p', { class: 'muted small' }, `Nhân vật: ${heroHp} máu, mỗi đòn chém trung bình ${hit} sát thương. "Đòn quái hạ bạn" dưới 5 là rất nguy hiểm; ⚠ tăng vọt = khó hơn hẳn màn trước. Bấm tên màn để mở bản đồ.`),
        table),
      h('section', { class: 'card' },
        h('h3', {}, '🤖 Bot phá đảo thử'),
        h('p', { class: 'muted small' }, 'Bot vào chơi thật từng màn: chém, dùng kỹ năng, lăn né đòn báo trước, uống bình máu, chịu sát thương thật (chỉ đi tắt tới gần kẻ địch thay cho tự tìm đường). Kết quả cho biết màn nào quá dễ / quá khó.'),
        h('div', { class: 'row' },
          h('label', { class: 'inline' }, 'Tối đa ', (() => { const i = h('input', { type: 'number', min: 1, max: 40, value: state.maxStages, class: 'num' }); i.addEventListener('change', () => (state.maxStages = Math.max(1, Math.min(40, Number(i.value) || 12)))); return i; })(), ' màn (lấy đều)'),
          h('label', { class: 'inline' }, 'Mỗi màn ', (() => { const i = h('input', { type: 'number', min: 10, max: 120, value: state.timePer, class: 'num' }); i.addEventListener('change', () => (state.timePer = Math.max(10, Math.min(120, Number(i.value) || 30)))); return i; })(), ' giây'),
          h('button', { type: 'button', class: 'btn primary small', id: 'adv-bot-run', disabled: state.botRunning, onclick: startBot }, state.botRunning ? '⏳ Bot đang chơi…' : '▶ Cho bot phá đảo thử'),
          state.botRunning ? h('button', { type: 'button', class: 'btn small', id: 'adv-bot-stop', onclick: () => ((state.botRunning = false), (state.bot.status = 'Đã dừng.'), redraw()) }, '■ Dừng') : null),
        h('p', { class: 'small', id: 'adv-bot-status' }, bot?.status ?? ''),
        state.botRunning ? botWrap : null,
        botTable),
      h('section', { class: 'card adv-ai' },
        h('h3', {}, '🧠 AI phân tích & đề xuất'),
        h('p', { class: 'muted small' }, 'AI đọc bảng độ khó, kết quả bot (nếu có), chỉ số nhân vật / kẻ địch / kỹ năng rồi nhận xét độ khó, có phá đảo được không, và đề xuất chỉnh cụ thể - bấm "Áp dụng" để sửa ngay.'),
        h('button', { type: 'button', class: 'btn primary small', id: 'adv-ai-run', disabled: state.aiBusy, onclick: () => runAI() }, state.aiBusy ? '⏳ AI đang phân tích…' : '🧠 AI phân tích độ khó'),
        state.aiMsg ? h('p', { class: 'small' }, state.aiMsg) : null,
        ai ? h('div', { class: 'adv-ai-out' },
          h('p', {}, h('strong', {}, `Độ khó tổng: ${ai.rating}/10`), ` - ${ai.summary}`),
          ai.beatable ? h('p', { class: 'small' }, `🏁 Phá đảo: ${ai.beatable}`) : null,
          ...(ai.suggestions ?? []).map((sg, i) => h('div', { class: 'adv-sug' },
            h('span', { class: 'grow' }, sg.text, sg.field && FIELDS[sg.field] ? h('small', { class: 'muted' }, ` (${FIELDS[sg.field][0]}${sg.id ? ` · ${project.enemies[sg.id]?.name ?? project.biomes.find((b) => b.id === sg.id)?.name ?? sg.id}` : ''} → ${sg.value})`) : null),
            sg.field && FIELDS[sg.field] && !sg.applied ? h('button', { type: 'button', class: 'btn small', 'data-adv-apply': i, onclick: () => {
              if (applyChange(project, sg)) {
                sg.applied = true;
                changed('advisor');
                redraw();
              }
            } }, 'Áp dụng') : sg.applied ? h('span', { class: 'ok-line small' }, '✓ Đã áp dụng') : null))) : null,
        h('div', { class: 'row' },
          h('button', { type: 'button', class: 'btn small', onclick: () => go?.('forge') }, '✨ AI gợi ý kỹ năng (Xưởng kỹ năng)'),
          h('button', { type: 'button', class: 'btn small', onclick: () => go?.('ai') }, '🤖 Trợ lý AI (game, nhân vật, cốt truyện...)'))),
    )));

  // ---- bot chạy trong khung nhỏ
  if (state.botRunning) {
    botFrame = h('iframe', { class: 'play-frame adv-frame', src: `play.html?embed=1&autoplay=1&stages=${state.maxStages}&time=${state.timePer}&t=${Date.now()}`, title: 'Bot phá đảo thử', allow: 'autoplay' });
    botWrap.replaceChildren(botFrame);
  } else botFrame = null;

  async function runAI() {
    if (!aiReady()) {
      state.aiMsg = 'AI chưa sẵn sàng: mở trang 🤖 Trợ lý AI → Cài đặt AI để dán khoá Gemini miễn phí.';
      return redraw();
    }
    state.aiBusy = true;
    state.aiMsg = '';
    redraw();
    const sample = rows.length > 40 ? rows.filter((_, i) => i % Math.ceil(rows.length / 40) === 0) : rows;
    const data = {
      the_loai: project.genre === 'topdown' ? 'nhập vai nhìn từ trên' : 'đi cảnh màn hình ngang',
      nhan_vat: { mau: project.hero.hp, binh_mau: project.hero.flasks, toc_do: project.hero.speed, nhay: project.hero.jump, don_chem_tb: hit },
      ke_dich: Object.fromEntries(Object.entries(project.enemies).map(([id, e]) => [id, { ten: e.name, mau: e.hp, sat_thuong: e.damage, toc_do: e.speed, kieu: e.archetype }])),
      vung: project.biomes.map((b) => ({ id: b.id, ten: b.name, mat_do: b.density, he_so: b.scale, trum: b.boss })),
      ky_nang: Object.values(project.abilities ?? {}).map((a) => a.name),
      do_kho_theo_man: sample.map((r) => ({ man: `${r.chapter != null ? `C${r.chapter + 1} ` : ''}${r.label}`, don_ha_quai: r.kill, don_quai_ha_ban: r.die, trum: r.boss, chi_so: r.index })),
      bot: state.bot?.results?.length ? state.bot.results : 'chưa chạy bot',
    };
    try {
      const out = await askAI({
        system: 'Bạn là nhà thiết kế cân bằng game hành động 2D. Phân tích số liệu (tiếng Việt, ngắn gọn, cụ thể). Đề xuất tối đa 6 thay đổi số liệu thực tế để đường cong độ khó tăng dần mượt, game phá đảo được nhưng vẫn thử thách. Chỉ dùng field trong danh sách cho phép; id là mã kẻ địch (enemy.*) hoặc mã vùng (biome.*), bỏ trống cho hero.*.',
        prompt: `Số liệu game:\n${JSON.stringify(data)}\n\nField được phép: ${Object.entries(FIELDS).map(([k, v]) => `${k} (${v[0]}, ${v[1]}-${v[2]})`).join(', ')}.`,
        schema: { type: 'object', properties: { rating: { type: 'number' }, summary: { type: 'string' }, beatable: { type: 'string' }, suggestions: { type: 'array', items: { type: 'object', properties: { text: { type: 'string' }, field: { type: 'string', enum: Object.keys(FIELDS) }, id: { type: 'string' }, value: { type: 'number' } }, required: ['text'] } } }, required: ['rating', 'summary', 'suggestions'] },
        temperature: 0.4,
      });
      state.ai = { rating: Math.round(Number(out.rating) || 5), summary: String(out.summary ?? ''), beatable: String(out.beatable ?? ''), suggestions: (out.suggestions ?? []).slice(0, 8) };
    } catch (err) {
      state.aiMsg = `✕ ${err.message}`;
    }
    state.aiBusy = false;
    redraw();
  }
}

// tin nhắn từ khung bot: gửi dự án khi khung sẵn sàng, nhận kết quả từng màn
window.addEventListener('message', (e) => {
  if (!botFrame || e.source !== botFrame.contentWindow) return;
  if (e.data?.type === 'tg-ready') botFrame.contentWindow.postMessage({ type: 'tg-project', project: advisorProject?.() }, '*');
  if (e.data?.type !== 'tg-autoplay' || !state.bot) return;
  const m = e.data;
  if (m.event === 'start') state.bot.status = `▶ Bot đang chơi ${m.index + 1}/${m.total}: ${m.name}`;
  if (m.event === 'stage') state.bot.results.push(m.result);
  if (m.event === 'done') {
    state.botRunning = false;
    const died = m.results.filter((r) => r.outcome === 'died').length;
    state.bot.status = `✓ Xong ${m.results.length} màn: qua ${m.results.filter((r) => r.outcome === 'cleared').length}, gục ${died}, hết giờ ${m.results.filter((r) => r.outcome === 'timeout').length}. ${died ? 'Có màn bot gục - xem bảng, rồi nhờ AI đề xuất chỉnh.' : 'Bot phá đảo được.'}`;
  }
  if (m.event === 'error') state.bot.status = `⚠ ${m.message}`;
  if (m.event === 'done') onBotUpdate?.();
  else updateBotView();
});
let advisorProject = null;
let onBotUpdate = null;
/** app.js gắn: dự án gửi cho bot + hàm vẽ lại trang khi có kết quả. */
export function bindAdvisor({ project, refresh }) {
  advisorProject = project;
  onBotUpdate = refresh;
}
export const botActive = () => state.botRunning;
/** Rời trang Cố vấn khi bot đang chơi: dừng bot (không chạy ngầm). */
export function stopBot() {
  if (!state.botRunning) return false;
  state.botRunning = false;
  if (state.bot) state.bot.status = 'Đã dừng (rời trang).';
  botFrame = null;
  return true;
}
