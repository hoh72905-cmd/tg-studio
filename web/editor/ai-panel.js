// Tab "🤖 Trợ lý AI (Gemini)": cài đặt khoá miễn phí + các thẻ tính năng AI, xem trước kết quả rồi mới áp dụng.
import { GENRES } from '../runtime/defaults.js';
import { LIBRARY_BY_ID } from '../runtime/library.js';
import { GOALS, TRIGGER_ACTIONS, TRIGGER_EVENTS } from '../runtime/rules.js';
import { AI_MODELS, GET_KEY_URL, aiConfig, aiReady, aiSource, checkServerAI, googleResetTime, saveAiConfig, serverAI, testAI } from './ai.js';
import { aiBiome, aiCharacter, aiChat, aiGame, aiReview, aiRules, aiStory, enemyFromAi } from './ai-gen.js';
import { themePreview } from './forms.js';
import { SECTIONS } from './guide.js';
import { composeRecipe, openFramesInStudio } from './sprite.js';
import { h, slotKeys, selectFirstSlot, slotsOk } from './ui.js';

const results = {}; // giữ kết quả gần nhất của từng thẻ khi chuyển tab
const busy = {};
const prompts = {};
/** Mẫu câu cho từng tính năng AI: thay chữ trong [ngoặc vuông] bằng ý của mình. */
const TEMPLATES = {
  game: ['Một [nhân vật chính] phải [mục tiêu] ở [bối cảnh], kẻ thù là [phản diện]', 'Game [đi cảnh / hầm ngục] về [chủ đề], cảm giác [vui nhộn / u tối / căng thẳng], trùm cuối là [trùm]'],
  char: ['Nhân vật [nghề nghiệp] mặc [trang phục] màu [màu], tóc [kiểu tóc], cầm [vũ khí]', 'Vẽ pixel: quái vật [loài vật] màu [màu], có [đặc điểm nổi bật]'],
  biome: ['[Nơi chốn] vào lúc [thời điểm trong ngày], có [loại quái vật], không khí [cảm giác]'],
  rules: ['Người chơi phải [mục tiêu] trong khi [thử thách], mỗi khi [sự kiện] thì [phần thưởng / hình phạt]'],
  story: ['Cốt truyện [vui / buồn / bí ẩn], nhân vật chính [tính cách], phản diện muốn [âm mưu], kết thúc [có hậu / bất ngờ]'],
  chat: ['Làm sao để [việc muốn làm] trong TG Studio?'],
};
/** Điền sẵn mô tả cho một tính năng AI (ví dụ từ trang chủ). */
export const prefillAI = (id, text) => (prompts[id] = text);
const uid = () => `a${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

/** Dải khung -> tài nguyên hình của dự án. */
export function assetFromFrames(frames, name, extra = {}) {
  const w = frames[0].width;
  const hh = frames[0].height;
  const c = document.createElement('canvas');
  c.width = w * frames.length;
  c.height = hh;
  const ctx = c.getContext('2d');
  frames.forEach((f, i) => ctx.putImageData(f, i * w, 0));
  return { kind: 'image', name, src: c.toDataURL('image/png'), w: c.width, h: hh, frameW: w, frameH: hh, frames: frames.length, start: 0, fps: 6, size: 0, facesLeft: false, drawn: true, ...extra };
}
/** Hai khung đi bộ (khung 2 nhún lên 1 px). */
export function walkFrames(base) {
  const up = new ImageData(base.width, base.height);
  for (let y = 1; y < base.height; y++) up.data.set(base.data.subarray(y * base.width * 4, (y + 1) * base.width * 4), (y - 1) * base.width * 4);
  return [base, up];
}
function pixelCanvas(img, size = 128) {
  const c = h('canvas', { width: img.width, height: img.height, class: 'ai-pixel', style: `width:${size}px;height:${size}px` });
  c.getContext('2d').putImageData(img, 0, 0);
  return c;
}
function libThumb(id, size = 36) {
  const e = LIBRARY_BY_ID[id];
  const c = h('canvas', { width: size, height: size, class: 'ai-pixel' });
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
const guideText = () => SECTIONS.map((s) => {
  const div = document.createElement('div');
  div.append(...s.body());
  return `## ${s.title}\n${div.textContent.replace(/\s+/g, ' ')}`;
}).join('\n');

/** Ô cài đặt khoá + mô hình. */
export function aiSettings(onChange) {
  const cfg = aiConfig();
  const key = h('input', { type: 'password', value: cfg.key, placeholder: 'Dán khoá Gemini API (bắt đầu bằng AIza…)', id: 'ai-key', class: 'grow', autocomplete: 'off' });
  const model = h('select', { id: 'ai-model' }, ...Object.entries(AI_MODELS).map(([v, l]) => h('option', { value: v }, l)));
  model.value = AI_MODELS[cfg.model] ? cfg.model : 'gemini-3.5-flash-lite';
  const custom = h('input', { type: 'text', placeholder: 'hoặc gõ tên mô hình khác', value: AI_MODELS[cfg.model] ? '' : cfg.model, class: 'small-input' });
  const msg = h('span', { class: 'muted small' }, cfg.key ? `Đã lưu khoá · hôm nay dùng ${cfg.day === new Date().toISOString().slice(0, 10) ? cfg.uses : 0} lượt` : 'Chưa có khoá');
  const save = () => {
    saveAiConfig({ key: key.value.trim(), model: custom.value.trim() || model.value });
    onChange?.();
  };
  return h('div', { class: 'ai-settings' },
    h('ol', { class: 'ai-steps' },
      h('li', {}, 'Mở ', h('a', { href: GET_KEY_URL, target: '_blank', rel: 'noopener' }, 'Google AI Studio'), ' và đăng nhập tài khoản Google.'),
      h('li', {}, 'Bấm "Create API key" (miễn phí, không cần thẻ).'),
      h('li', {}, 'Dán khoá vào ô dưới rồi bấm "Lưu & thử".'),
    ),
    h('div', { class: 'row' }, key,
      h('button', { type: 'button', class: 'btn small', onclick: () => (key.type = key.type === 'password' ? 'text' : 'password') }, '👁'),
    ),
    h('div', { class: 'row' }, model, custom,
      h('button', { type: 'button', class: 'btn primary', id: 'ai-save', onclick: async () => {
        save();
        if (!key.value.trim()) return (msg.textContent = 'Đã xoá khoá.');
        msg.textContent = 'Đang thử kết nối…';
        try {
          const r = await testAI();
          msg.textContent = `✓ Kết nối thành công (${aiConfig().model}): "${r}"`;
          msg.className = 'ok-line small';
        } catch (err) {
          msg.textContent = `✕ ${err.message}`;
          msg.className = 'warn small';
        }
      } }, 'Lưu & thử'),
    ),
    msg,
    h('p', { class: 'muted small' }, '🔒 Khoá chỉ lưu trong trình duyệt này và gửi thẳng tới Google - không nằm trong file dự án hay game xuất ra. Gói miễn phí có giới hạn số lượt mỗi phút / ngày.'),
  );
}

/** Thẻ "Giới hạn AI": lượt của website cho người dùng này, lượt đã dùng hôm nay, giờ Google đặt lại lượt. */
export function aiLimits(onRefresh) {
  const src = aiSource();
  const L = serverAI().limits;
  const cfg = aiConfig();
  const today = new Date().toISOString().slice(0, 10);
  const usedToday = cfg.day === today ? cfg.uses : 0;
  const reset = googleResetTime().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
  const bar = (label, used, max, extra) => h('div', { class: 'limit-row' },
    h('div', { class: 'limit-head' }, h('span', {}, label), h('strong', {}, `còn ${Math.max(0, max - used)}/${max}`)),
    h('div', { class: 'limit-bar' }, h('span', { class: used >= max ? 'full' : used / max > 0.7 ? 'warn' : '', style: `width:${Math.min(100, (used / max) * 100)}%` })),
    extra ? h('small', { class: 'muted' }, extra) : null);
  return h('section', { class: 'card ai-limits', id: 'ai-limits' },
    h('div', { class: 'section-head' }, h('h3', {}, '📊 Giới hạn AI'), h('button', { type: 'button', class: 'btn small', onclick: async () => (await checkServerAI(), onRefresh()) }, '↻ Cập nhật')),
    src === 'server' && L ? h('div', {},
      h('p', { class: 'small' }, 'Bạn đang dùng AI miễn phí của website. Mỗi người có:'),
      bar(`Trong ${L.windowMin} phút`, L.recent, L.maxRecent, L.recent && L.resetRecentSec ? `Lượt cũ nhất hồi lại sau khoảng ${Math.ceil(L.resetRecentSec / 60)} phút.` : 'Mỗi lượt hồi lại sau 10 phút.'),
      bar('Trong ngày', L.day, L.maxDay),
    ) : null,
    src === 'own' ? h('p', { class: 'small' }, 'Bạn đang dùng khoá riêng: website không giới hạn thêm - chỉ có giới hạn của Google cho dự án của khoá này.') : null,
    src === 'none' ? h('p', { class: 'small warn' }, 'Chưa kết nối AI.') : null,
    h('p', { class: 'small' }, `Hôm nay trình duyệt này đã dùng AI ${usedToday} lượt.`),
    h('p', { class: 'muted small' }, `Giới hạn của Google (gói miễn phí): tính chung cho cả dự án Google của khoá - mọi người dùng website cộng lại. Lượt theo ngày đặt lại lúc 0 giờ giờ Mỹ (Thái Bình Dương), tức ${reset} giờ của bạn. Google không công bố số lượt cố định; chủ khoá xem số chính xác tại `, h('a', { href: 'https://aistudio.google.com/rate-limit?timeRange=last-28-days', target: '_blank', rel: 'noopener' }, 'AI Studio → Rate limit'), '.'),
    serverAI().lastError ? h('p', { class: 'small warn' }, `Lỗi gần nhất: ${serverAI().lastError}`) : null,
  );
}

export function aiPanel(host, { store, changed, show, adopt }) {
  const redraw = () => aiPanel(host, { store, changed, show, adopt });
  const p = store.project;
  const ready = aiReady();

  /** Một thẻ tính năng AI. run(prompt) -> kết quả; view(result) -> nút xem trước / áp dụng. */
  const feature = (id, icon, title, desc, { placeholder, examples = [], templates = TEMPLATES[id] ?? [], run, view, needPrompt = true, button = '✨ Tạo bằng AI' }) => {
    const ta = needPrompt ? h('textarea', { rows: 2, placeholder, id: `ai-${id}-prompt` }) : null;
    if (ta) {
      ta.value = prompts[id] ?? '';
      ta.addEventListener('input', () => (prompts[id] = ta.value));
      slotKeys(ta);
    }
    const out = h('div', { class: 'ai-result', id: `ai-${id}-result` });
    const r = results[id];
    if (r?.error) out.append(h('p', { class: 'warn' }, `✕ ${r.error}`));
    else if (r) out.append(...[].concat(view(r)));
    const go = async () => {
      if (!aiReady()) return alert('Website chưa bật AI. Hãy dán khoá Gemini API miễn phí ở phần "Cài đặt AI" phía trên.');
      if (needPrompt && !ta.value.trim()) return ta.focus();
      busy[id] = true;
      redraw();
      try {
        if (needPrompt && !slotsOk(ta.value)) {
          busy[id] = false;
          return redraw();
        }
        results[id] = await run(needPrompt ? ta.value.trim() : '');
      } catch (err) {
        results[id] = { error: err.message };
      }
      busy[id] = false;
      redraw();
    };
    return h('section', { class: `card ai-card${busy[id] ? ' busy' : ''}`, 'data-ai': id },
      h('div', { class: 'ai-card-head' }, h('span', { class: 'ai-icon' }, icon), h('div', {}, h('h3', {}, title), h('p', { class: 'muted small' }, desc))),
      ta,
      ta && templates.length ? h('div', { class: 'chips' }, h('span', { class: 'muted small' }, '📝 Mẫu câu:'), ...templates.map((t) => h('button', { type: 'button', class: 'chip tpl', 'data-ai-tpl': id, title: 'Điền mẫu câu rồi thay chữ trong [ngoặc vuông] (phím Tab nhảy tới chỗ tiếp theo)', onclick: () => {
        prompts[id] = t;
        redraw();
        selectFirstSlot(document.querySelector(`#ai-${id}-prompt`));
      } }, t.replace(/\[([^\]]*)\]/g, '[…]')))) : null,
      examples.length ? h('div', { class: 'chips' }, h('span', { class: 'muted small' }, 'Ví dụ:'), ...examples.map((ex) => h('button', { type: 'button', class: 'chip', onclick: () => ((prompts[id] = ex), redraw()) }, ex))) : null,
      h('div', { class: 'row' },
        h('button', { type: 'button', class: 'btn primary', disabled: busy[id], 'data-ai-run': id, onclick: go }, busy[id] ? '⏳ AI đang nghĩ…' : button),
        r && !r.error ? h('button', { type: 'button', class: 'btn small', onclick: () => (delete results[id], redraw()) }, 'Xoá kết quả') : null,
      ),
      out,
    );
  };

  host.replaceChildren(h('section', { class: 'main wide ai-page' },
    h('section', { class: 'hero-banner small' },
      h('div', { class: 'hero-text' },
        h('span', { class: 'eyebrow' }, 'Trợ lý AI · Google Gemini (miễn phí)'),
        h('h1', {}, 'Mô tả bằng lời - ', h('span', { class: 'grad' }, 'AI làm phần còn lại')),
        h('p', {}, 'AI tạo cả game từ một câu ý tưởng, ghép hoặc vẽ nhân vật, thiết kế vùng đất, nghĩ luật chơi mới, viết cốt truyện và góp ý như một nhà thiết kế game. Mọi kết quả đều xem trước được, bạn chọn có dùng hay không.'),
      ),
      h('div', { class: `ai-status ${ready ? 'on' : 'off'}` }, { own: `● Dùng khoá riêng của bạn · ${aiConfig().model}`, server: `● AI sẵn sàng (khoá của website) · ${serverAI().model}${serverAI().limits ? ` · còn ${serverAI().limits.leftRecent}/${serverAI().limits.maxRecent} lượt` : ''}`, none: '○ Chưa kết nối AI' }[aiSource()]),
    ),
    aiLimits(redraw),
    h('details', { class: 'card ai-config', open: !ready }, h('summary', {}, aiSource() === 'server' ? '⚙ Cài đặt AI - website đã có sẵn AI; khoá riêng là tuỳ chọn (dùng khi muốn nhiều lượt hơn)' : '⚙ Cài đặt AI - khoá Gemini API miễn phí'), aiSettings(redraw)),
    h('div', { class: 'ai-grid' },
      feature('game', '🎮', 'Tạo cả game từ ý tưởng', 'Một câu mô tả → game có chiến dịch 3 chương × 3 màn, kẻ địch, trùm, lời thoại. Tạo thành dự án mới.', {
        placeholder: 'Ví dụ: ninja mèo giải cứu thành phố khỏi robot xâm lược',
        examples: ['Hiệp sĩ cuối cùng bảo vệ làng khỏi bầy xương', 'Phù thủy nhỏ đi tìm mẹ trong khu rừng ma thuật', 'Cảnh sát neon truy đuổi băng drone'],
        run: (idea) => aiGame(idea),
        view: (r) => [
          h('h4', {}, `${r.spec.title} · ${GENRES[r.spec.genre]?.split(' (')[0]}`),
          h('p', {}, r.spec.premise),
          h('div', { class: 'ai-roster' }, ...r.spec.enemies.map((e) => h('span', { class: 'ai-mon' }, libThumb(e.look), e.name)), ...r.spec.bosses.map((b) => h('span', { class: 'ai-mon boss' }, libThumb(b.look), `☠ ${b.name}`))),
          h('ol', { class: 'small' }, ...r.spec.chapters.map((c) => h('li', {}, h('strong', {}, c.name), ': ', c.stages.map((s) => `${s.name} (${GOALS[s.goal]?.name ?? s.goal})`).join(' → ')))),
          h('button', { type: 'button', class: 'btn primary', 'data-ai-apply': 'game', onclick: () => adopt(structuredClone(r.project)) }, '✓ Tạo game này (dự án mới)'),
        ],
      }),
      feature('char', '🧍', 'Tạo nhân vật', 'Mô tả ngoại hình → AI ghép phụ kiện cho đẹp (chắc chắn) hoặc vẽ pixel mới (sáng tạo). Kèm tên, chỉ số.', {
        placeholder: 'Ví dụ: chiến binh orc tóc trắng, áo giáp đỏ, cầm rìu và khiên tròn',
        examples: ['Nữ pháp sư áo tím tóc vàng', 'Lính gác hoàng gia giáp bạc', 'Cướp biển râu đỏ', 'Slime xanh dễ thương (vẽ pixel)'],
        run: (desc) => aiCharacter(desc, /vẽ pixel|pixel mới/i.test(desc) ? 'pixel' : 'parts', p),
        view: (r) => {
          const frames = r.recipe ? walkFrames(composeRecipe(r.recipe, 16, 16)) : [r.image];
          const assetName = r.name || 'Nhân vật AI';
          const saveAsset = () => {
            const id = uid();
            p.assets[id] = assetFromFrames(frames, assetName, r.recipe ? { recipe: r.recipe } : {});
            return id;
          };
          return [
            h('div', { class: 'ai-char' }, pixelCanvas(frames[0]), h('div', {},
              h('h4', {}, r.name), h('p', { class: 'small' }, r.bio),
              (() => { const e = enemyFromAi(p, r, null); return h('p', { class: 'muted small' }, `Khi làm kẻ địch: máu ${e.hp} · sát thương ${e.damage} · tốc độ ${e.speed} (đã cân bằng theo game) · ${r.recipe ? 'ghép phụ kiện' : 'vẽ pixel'}`); })(),
            )),
            h('div', { class: 'row tight-row' },
              h('button', { type: 'button', class: 'btn primary small', onclick: () => {
                const id = saveAsset();
                const eid = `ai-${id}`;
                p.enemies[eid] = enemyFromAi(p, r, id);
                if (p.biomes[0]) p.biomes[0].enemies[eid] = 2;
                changed('enemies');
                alert(`Đã thêm "${r.name}" làm kẻ địch (xuất hiện ở vùng 1). Xem ở tab 👹 Kẻ địch.`);
              } }, '＋ Thêm làm kẻ địch'),
              p.genre === 'topdown' ? h('button', { type: 'button', class: 'btn small', onclick: () => {
                p.hero.asset = saveAsset();
                p.hero.name = r.name;
                changed('hero');
                alert('Đã đặt làm nhân vật chính.');
              } }, '★ Làm nhân vật chính') : null,
              h('button', { type: 'button', class: 'btn small', onclick: () => (openFramesInStudio(frames, assetName, r.recipe ?? null), show('sprite')) }, '🎨 Mở trong Xưởng để sửa'),
            ),
          ];
        },
      }),
      feature('biome', '🌄', 'Tạo vùng đất / bối cảnh', 'Mô tả nơi chốn → AI chọn bộ chủ đề, màu sắc, nhạc, kẻ địch, độ khó. Thêm vào game đang mở.', {
        placeholder: 'Ví dụ: hang băng lạnh lẽo đầy dơi, ánh sáng xanh mờ',
        examples: ['Pháo đài trên mây lúc hoàng hôn', 'Đầm lầy độc có quái bùn', 'Khu chợ đêm neon mưa rào'],
        run: (desc) => aiBiome(p, desc),
        view: (r) => [
          h('div', { class: 'ai-char' }, themePreview(r.biome.theme ?? 'dungeon', 200, 100), h('div', {}, h('h4', {}, r.spec.name), h('p', { class: 'small' }, r.spec.description), h('p', { class: 'muted small' }, `Độ khó ×${r.biome.scale} · mật độ ${r.biome.density} · ${Object.keys(r.biome.enemies).length} loại kẻ địch${r.biome.boss ? ' · có trùm' : ''}`))),
          h('button', { type: 'button', class: 'btn primary small', onclick: () => {
            const biome = structuredClone(r.biome);
            p.biomes.push(biome);
            if (p.campaign?.enabled && p.campaign.chapters.length) {
              p.campaign.chapters.at(-1).stages.push({ id: `man-${biome.id}`, name: biome.name, biome: biome.id, objective: biome.boss ? { type: 'boss' } : { type: 'exit' }, par: 180, reward: { ash: 20 }, before: [], after: [] });
            }
            changed('biomes');
            alert(`Đã thêm vùng "${biome.name}"${p.campaign?.enabled ? ' và một màn mới cuối chiến dịch' : ''}.`);
          } }, '＋ Thêm vào game'),
        ],
      }),
      feature('rules', '🧪', 'Nghĩ luật chơi mới', 'Mô tả cảm giác muốn có → AI đặt kiểu chơi, chỉnh luật và quy tắc "Khi … thì …".', {
        placeholder: 'Ví dụ: càng giết nhiều quái càng mạnh nhưng quái kéo tới liên tục',
        examples: ['Chạy đua với bóng tối', 'Nhặt vàng để sống sót', 'Thế giới trọng lực thấp hỗn loạn'],
        run: (desc) => aiRules(desc),
        view: (r) => [
          h('h4', {}, r.name), h('p', { class: 'small' }, r.explanation),
          h('p', { class: 'muted small' }, `Kiểu chơi: ${GOALS[r.goal]?.name} ${GOALS[r.goal]?.value ? `(${r.goalValue})` : ''} · trọng lực ×${r.gravity} · tốc độ ×${r.heroSpeed} · máu quái ×${r.enemyHp}${r.darkness ? ' · bóng tối' : ''}${r.hardcore ? ' · một mạng' : ''}${r.explode ? ' · quái nổ' : ''}`),
          h('ul', { class: 'small' }, ...r.triggers.map((t) => h('li', {}, `Khi ${TRIGGER_EVENTS[t.when]?.toLowerCase()} (${t.when === 'timer' ? `mỗi ${t.every} giây` : `cứ ${t.every} lần`}) → ${TRIGGER_ACTIONS[t.do]?.name}${t.value ? ` ${t.value}` : ''}${t.text ? `: "${t.text}"` : ''}`))),
          h('button', { type: 'button', class: 'btn primary small', onclick: () => {
            const { name, explanation, ...rest } = r;
            p.rules = { ...p.rules, ...rest, triggers: rest.triggers.filter((t) => !(t.do === 'win' && ['area', 'timer'].includes(t.when))) };
            changed('rules');
            show('rules');
          } }, '✓ Áp dụng luật (mở tab Luật chơi)'),
        ],
      }),
      feature('story', '📜', 'Viết cốt truyện cho chiến dịch', 'AI viết lại lời mở đầu và lời thoại mọi màn thành một câu chuyện liền mạch.', {
        placeholder: 'Hướng câu chuyện (không bắt buộc), ví dụ: kết thúc bất ngờ - phản diện là anh trai nhân vật chính',
        needPrompt: false,
        run: (dir) => {
          if (!p.campaign?.enabled) throw new Error('Game chưa bật chiến dịch. Bật ở tab 🗺 Chiến dịch trước.');
          return aiStory(p, prompts.story ?? dir);
        },
        view: (r) => [
          h('p', {}, h('em', {}, r.intro)),
          h('ul', { class: 'small' }, ...r.stages.slice(0, 4).map((s) => h('li', {}, s.before.map((l) => (l.speaker ? `${l.speaker}: ${l.text}` : l.text)).join(' / ')))),
          h('button', { type: 'button', class: 'btn primary small', onclick: () => {
            p.campaign.intro = r.intro;
            for (const ch of p.campaign.chapters) for (const st of ch.stages) {
              const s = r.stages.find((x) => x.id === st.id);
              if (s) Object.assign(st, { before: s.before, after: s.after });
            }
            p.campaign.chapters[0]?.stages[0]?.before.unshift({ speaker: '', text: r.intro });
            changed('campaign');
            show('campaign');
          } }, '✓ Áp dụng cho chiến dịch'),
        ],
      }),
      feature('review', '🩺', 'Cố vấn thiết kế', 'AI đọc game của bạn, chấm điểm và chỉ ra việc nên làm để game hay, cân bằng hơn.', {
        needPrompt: false, button: '🩺 Đánh giá game này',
        run: () => aiReview(p),
        view: (r) => [
          h('div', { class: 'ai-score' }, h('strong', {}, `${r.score}/10`), h('span', {}, r.summary)),
          h('p', { class: 'small' }, '👍 ', r.strengths.join(' · ')),
          h('div', { class: 'issues' }, ...r.improvements.map((i) => h('button', { type: 'button', class: 'issue tip', onclick: () => show(i.tab) }, h('span', {}, '💡'), h('span', { class: 'grow' }, h('strong', {}, i.title), ' - ', i.detail), h('small', { class: 'muted' }, 'Mở →')))),
        ],
      }),
      feature('chat', '💬', 'Hỏi trợ lý', 'Hỏi bất cứ điều gì về cách làm game trong TG Studio.', {
        placeholder: 'Ví dụ: làm sao để thêm một trùm ở vùng 2?',
        examples: ['Làm sao để game khó dần?', 'Cách vẽ nhân vật đẹp?', 'Đưa game lên itch.io thế nào?'],
        button: '💬 Hỏi',
        run: (q) => aiChat(q, p, guideText()).then((text) => ({ text })),
        view: (r) => h('div', { class: 'ai-answer' }, ...String(r.text).split('\n').filter(Boolean).map((l) => h('p', {}, l))),
      }),
    ),
  ));
}
