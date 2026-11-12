// Tab "🏠 Bắt đầu": thư viện mẫu game (có game trống), danh sách dự án, các bước làm game.
import { GENRES } from '../runtime/defaults.js';
import { LIBRARY_BY_ID } from '../runtime/library.js';
import { GAME_TEMPLATES } from '../runtime/templates.js';
import { themePreview } from './forms.js';
import { h } from './ui.js';

/** 6 bước làm game (ảnh chụp thật ở assets/guide). */
const STEPS = [
  ['genre', '①', 'Thể loại & luật', 'rules'],
  ['hero', '②', 'Nhân vật', 'project'],
  ['map', '③', 'Bản đồ', 'rooms'],
  ['enemies', '④', 'Kẻ địch', 'enemies'],
  ['campaign', '⑤', 'Nội dung', 'campaign'],
  ['play', '⑥', 'Chơi thử & xuất bản', 'play'],
];
const FILTERS = { all: 'Tất cả', campaign: 'Chiến dịch chinh phục', platformer: 'Màn hình ngang', topdown: 'Nhìn từ trên', blank: 'Game trống' };
let filter = 'all';

const imgs = {};
const img = (src) => {
  if (!imgs[src]) {
    imgs[src] = new Image();
    imgs[src].src = src;
  }
  return imgs[src];
};
const whenLoaded = (list, fn) => {
  const go = () => list.every((i) => i.complete) && fn();
  for (const i of list) i.addEventListener('load', go, { once: true });
  go();
};

/** Ảnh minh hoạ mẫu, vẽ từ chính bộ hình của mẫu. */
function templateArt(t) {
  const W = 320;
  const H = 160;
  const p = t.preview;
  if (p.blank) {
    const c = h('canvas', { class: 'tpl-art', width: W, height: H });
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#15101f';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(255,179,107,0.18)';
    for (let x = 0; x <= W; x += 16) ctx.beginPath(), ctx.moveTo(x + 0.5, 0), ctx.lineTo(x + 0.5, H), ctx.stroke();
    for (let y = 0; y <= H; y += 16) ctx.beginPath(), ctx.moveTo(0, y + 0.5), ctx.lineTo(W, y + 0.5), ctx.stroke();
    ctx.fillStyle = 'rgba(255,179,107,0.9)';
    ctx.font = 'bold 54px system-ui';
    ctx.textAlign = 'center';
    ctx.fillText('＋', W / 2, H / 2 + 18);
    return c;
  }
  if (p.topdown) {
    const c = h('canvas', { class: 'tpl-art', width: W, height: H });
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    const tiny = img('assets/tiles/tinydungeon.png');
    const sprites = (p.sprites ?? []).filter((s) => typeof s === 'string').map((s) => LIBRARY_BY_ID[s]).filter(Boolean);
    whenLoaded([tiny, ...sprites.map((s) => img(s.file))], () => {
      ctx.filter = p.tint ? `hue-rotate(${p.tint}deg) saturate(0.8) brightness(0.8)` : 'none';
      const t = (i, x, y) => ctx.drawImage(tiny, (i % 12) * 16, Math.floor(i / 12) * 16, 16, 16, x, y, 32, 32);
      for (let x = 0; x < W; x += 32) for (let y = 32; y < H; y += 32) t([48, 48, 49, 50][((x + y) / 32) % 4], x, y);
      for (let x = 0; x < W; x += 32) t(40, x, 0);
      t(29, 80, 0);
      t(29, 220, 0);
      t(89, 260, 50);
      ctx.filter = 'none';
      if (!sprites.length) {
        t(p.hero ?? 97, 70, 80);
        for (const [i, s] of (p.sprites ?? []).entries()) t(s, 160 + i * 60, 60 + i * 30);
      }
      sprites.forEach((s, i) => {
        const k = Math.max(1, Math.round(44 / s.frameH));
        ctx.drawImage(img(s.file), 0, 0, s.frameW, s.frameH, 50 + i * 90, H - 24 - s.frameH * k, s.frameW * k, s.frameH * k);
      });
    });
    return c;
  }
  const c = themePreview(p.theme, W, H);
  c.classList.add('tpl-art');
  const ctx = c.getContext('2d');
  const knight = img('assets/knight/combat-ready-idle.png');
  const sprites = (p.sprites ?? []).map((s) => LIBRARY_BY_ID[s]).filter(Boolean);
  // vẽ đè nhân vật sau khi ảnh chủ đề vẽ xong
  setTimeout(() => whenLoaded([knight, ...sprites.map((s) => img(s.file))], () => {
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(knight, 0, 0, 22, 24, 40, H - 24 - 48, 44, 48);
    sprites.forEach((s, i) => {
      const k = Math.max(1, Math.round(40 / s.frameH));
      const flip = s.facesLeft ? 1 : -1;
      ctx.save();
      ctx.translate(160 + i * 80 + (flip < 0 ? s.frameW * k : 0), s.tags.includes('flying') ? 20 : H - 24 - s.frameH * k);
      ctx.scale(flip < 0 ? -1 : 1, 1);
      ctx.drawImage(img(s.file), 0, 0, s.frameW, s.frameH, 0, 0, s.frameW * k, s.frameH * k);
      ctx.restore();
    });
  }), 60);
  return c;
}

const ago = (t) => {
  const s = Math.round((Date.now() - (t || 0)) / 1000);
  if (s < 60) return 'vừa xong';
  if (s < 3600) return `${Math.round(s / 60)} phút trước`;
  if (s < 86400) return `${Math.round(s / 3600)} giờ trước`;
  return `${Math.round(s / 86400)} ngày trước`;
};

/**
 * actions: { create(name, templateId), open(id), duplicate(id), remove(id), importFile(), go(tab), aiIdea(text), resume(), guide(stepId) }
 * current: { name, genre, done, total, next, art } - game đang mở
 */
export function homePanel(host, { list, currentId, actions, current }) {
  const gallery = h('div', { class: 'tpl-grid' });
  const chips = h('div', { class: 'chips' });
  const drawGallery = () => {
    chips.replaceChildren(...Object.entries(FILTERS).map(([k, label]) => h('button', { type: 'button', class: `chip${k === filter ? ' active' : ''}`, onclick: () => ((filter = k), drawGallery()) }, label)));
    const shown = GAME_TEMPLATES.filter((t) => filter === 'all' || (filter === 'blank' ? t.blank : filter === 'campaign' ? t.campaign : t.genre === filter && !t.blank));
    gallery.replaceChildren(...shown.map((t) => {
      const name = h('input', { type: 'text', value: t.blank ? 'Game của tôi' : `${t.name} (bản của tôi)`, 'aria-label': 'Tên game mới' });
      return h('article', { class: `tpl-card${t.blank ? ' blank' : ''}`, 'data-template': t.id },
        h('div', { class: 'tpl-media' }, templateArt(t), h('span', { class: 'tpl-badge' }, t.blank ? 'Trống' : GENRES[t.genre].split(' (')[0]), t.campaign ? h('span', { class: 'tpl-badge right' }, '🗺 Chiến dịch') : null),
        h('div', { class: 'tpl-body' },
          h('h3', {}, t.name),
          h('p', {}, t.desc),
          h('div', { class: 'row' },
            name,
            h('button', { type: 'button', class: 'btn primary', 'data-create': t.id, onclick: () => actions.create(name.value.trim() || t.name, t.id) }, t.blank ? '＋ Tạo game trống' : '＋ Dùng mẫu này'),
          ),
        ),
      );
    }));
  };
  drawGallery();

  const projectCard = (p) => h('article', { class: `project-card${p.id === currentId ? ' current' : ''}` },
    h('div', { class: 'grow' },
      h('strong', {}, p.name),
      h('div', { class: 'muted small' }, GENRES[p.genre] ?? p.genre, ' · sửa ', ago(p.updated)),
    ),
    p.id === currentId ? h('span', { class: 'badge' }, 'Đang mở') : h('button', { type: 'button', class: 'btn small primary', onclick: () => actions.open(p.id) }, 'Mở'),
    h('button', { type: 'button', class: 'btn small', title: 'Tạo bản sao', onclick: () => actions.duplicate(p.id) }, 'Nhân bản'),
    h('button', { type: 'button', class: 'btn small danger', title: 'Xoá dự án', onclick: () => actions.remove(p.id) }, 'Xoá'),
  );

  const idea = h('textarea', { rows: 2, id: 'home-ai-idea', placeholder: 'Ví dụ: ninja mèo giải cứu thành phố khỏi robot xâm lược' });
  const runIdea = () => (idea.value.trim() ? actions.aiIdea(idea.value.trim()) : idea.focus());
  idea.addEventListener('keydown', (e) => e.key === 'Enter' && !e.shiftKey && (e.preventDefault(), runIdea()));
  const galleryHead = h('div', { class: 'section-head', id: 'home-templates' }, h('h2', {}, 'Mẫu game'), chips);
  const pathCard = (key, icon, title, desc, ...body) => h('article', { class: `path-card path-${key}`, 'data-path': key },
    h('div', { class: 'path-head' }, h('span', { class: 'path-icon' }, icon), h('div', {}, h('h3', {}, title), h('p', {}, desc))),
    ...body);
  const shotImg = (id) => {
    const im = h('img', { src: `assets/guide/${id}.jpg`, alt: '', loading: 'lazy' });
    im.addEventListener('error', () => im.remove());
    return im;
  };

  host.replaceChildren(h('section', { class: 'main wide home' },
    h('section', { class: 'home-hero' },
      h('div', { class: 'home-hero-text' },
        h('span', { class: 'eyebrow' }, 'TG Studio · xưởng làm game pixel'),
        h('h1', {}, 'Làm game của riêng bạn ', h('span', { class: 'grad' }, 'không cần lập trình')),
        h('p', { class: 'muted' }, 'Chọn một cách bắt đầu. Mọi thứ tự lưu, làm tới đâu bấm ▶ Thử ngay tới đó.'),
      ),
    ),
    h('div', { class: 'paths' },
      pathCard('ai', '🤖', 'Tạo bằng AI', 'Gõ một câu ý tưởng - AI dựng cả game có chiến dịch, kẻ địch, trùm, lời thoại.',
        idea,
        h('div', { class: 'row tight-row' },
          h('button', { type: 'button', class: 'btn primary', id: 'home-ai-run', onclick: runIdea }, '✨ AI tạo game'),
          h('button', { type: 'button', class: 'btn small ghost', onclick: () => actions.go('wizard') }, 'Không dùng AI: trợ lý 4 câu hỏi'),
        ),
      ),
      pathCard('template', '📚', 'Sửa từ mẫu', `${GAME_TEMPLATES.filter((t) => !t.blank).length} game hoàn chỉnh - đổi nhân vật, bản đồ, kẻ địch theo ý bạn.`,
        h('div', { class: 'path-thumbs' }, ...GAME_TEMPLATES.filter((t) => !t.blank).slice(0, 3).map((t) => h('button', { type: 'button', class: 'path-thumb', title: t.name, onclick: () => actions.create(`${t.name} (bản của tôi)`, t.id) }, templateArt(t)))),
        h('button', { type: 'button', class: 'btn', onclick: () => galleryHead.scrollIntoView({ behavior: 'smooth' }) }, 'Xem tất cả mẫu ↓'),
      ),
      pathCard('blank', '＋', 'Làm từ trống', 'Tự xây từng bước: thể loại → nhân vật → bản đồ → kẻ địch → nội dung.',
        h('div', { class: 'path-choices' },
          h('button', { type: 'button', class: 'btn', 'data-blank': 'platformer', onclick: () => actions.create('Game của tôi', 'blank-platformer') }, '⚔ Màn hình ngang'),
          h('button', { type: 'button', class: 'btn', 'data-blank': 'topdown', onclick: () => actions.create('Game của tôi', 'blank-topdown') }, '🗝 Nhìn từ trên'),
        ),
        h('small', { class: 'muted' }, 'Đổi góc nhìn được bất cứ lúc nào ở bước ①.'),
      ),
    ),
    current ? h('section', { class: 'continue-card' },
      current.art,
      h('div', { class: 'grow' },
        h('small', { class: 'muted' }, 'Tiếp tục làm'),
        h('h3', {}, current.name),
        h('div', { class: 'continue-bar' }, h('span', { style: `width:${(current.done / current.total) * 100}%` })),
        h('small', { class: 'muted' }, `Hoàn thiện ${current.done}/${current.total}${current.next ? ` · Việc tiếp theo: ${current.next}` : ' · Game đã sẵn sàng!'}`),
      ),
      h('button', { type: 'button', class: 'btn primary', id: 'home-resume', onclick: () => actions.resume() }, 'Tiếp tục →'),
      h('button', { type: 'button', class: 'btn', onclick: () => actions.go('projects') }, '📁 Mọi dự án'),
    ) : null,
    h('div', { class: 'section-head' }, h('h2', {}, 'Làm game qua 6 bước'), h('button', { type: 'button', class: 'btn small', onclick: () => actions.go('guide') }, '📖 Hướng dẫn bằng hình')),
    h('ol', { class: 'step-shots' }, ...STEPS.map(([id, n, t, tabId]) => h('li', {},
      h('button', { type: 'button', class: 'step-shot', 'data-step-shot': id, title: `Xem hướng dẫn: ${t}`, onclick: () => actions.guide(id) },
        h('span', { class: 'step-shot-img' }, shotImg(id)),
        h('span', { class: 'step-shot-cap' }, h('b', {}, n), ' ', t)),
      h('button', { type: 'button', class: 'btn small ghost', onclick: () => actions.go(tabId) }, 'Mở →')))),
    galleryHead,
    gallery,
    h('h2', {}, `Dự án gần đây (${list.length})`),
    h('div', { class: 'project-list' }, ...list.slice(0, 6).map(projectCard)),
    list.length > 6 ? h('button', { type: 'button', class: 'btn small', onclick: () => actions.go('projects') }, `Xem cả ${list.length} dự án →`) : null,
  ));
}
