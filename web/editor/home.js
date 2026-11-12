// Tab "🏠 Bắt đầu": thư viện mẫu game (có game trống), danh sách dự án, các bước làm game.
import { GENRES } from '../runtime/defaults.js';
import { LIBRARY_BY_ID } from '../runtime/library.js';
import { GAME_TEMPLATES } from '../runtime/templates.js';
import { THEMES } from '../runtime/themes.js';
import { themePreview } from './forms.js';
import { h } from './ui.js';

const STEPS = [
  ['1', 'Trợ lý / mẫu', '✨ Trợ lý dựng game từ 4 câu trả lời, hoặc chọn mẫu.'],
  ['2', 'Vẽ & ghép nhân vật', '🎨 Xưởng nhân vật: vẽ pixel, ghép phụ kiện.'],
  ['3', 'Vẽ bản đồ', '🧱 Phòng chơi: vẽ màn bằng chuột.'],
  ['4', 'Kiểm tra & chơi thử', '✅ soát lỗi logic, ▶ chơi ngay.'],
  ['5', 'Xuất bản', 'Tải .zip, đưa lên itch.io / web.'],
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
 * actions: { create(name, templateId), open(id), duplicate(id), remove(id), importFile(), go(tab) }
 */
export function homePanel(host, { list, currentId, actions }) {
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

  host.replaceChildren(h('section', { class: 'main wide home' },
    h('section', { class: 'hero-banner' },
      h('div', { class: 'hero-text' },
        h('span', { class: 'eyebrow' }, 'TG Studio · xưởng làm game pixel'),
        h('h1', {}, 'Tạo game của riêng bạn', h('br'), h('span', { class: 'grad' }, 'không cần lập trình')),
        h('p', {}, 'Chọn một mẫu hoặc bắt đầu từ game trống. Vẽ nhân vật, ghép phụ kiện, vẽ bản đồ, chỉnh kẻ địch bằng chuột, chơi thử ngay trên trình duyệt rồi xuất bản thành website game.'),
        h('div', { class: 'row' },
          h('button', { type: 'button', class: 'btn primary big', onclick: () => actions.go('wizard') }, '✨ Trợ lý tạo game'),
          h('button', { type: 'button', class: 'btn big', onclick: () => actions.create('Game của tôi', 'blank-platformer') }, '＋ Game trống (làm từng bước)'),
          h('button', { type: 'button', class: 'btn big', onclick: () => actions.go('guide') }, '📖 Hướng dẫn'),
          h('button', { type: 'button', class: 'btn big ghost', onclick: () => actions.importFile() }, '⤓ Mở file .json'),
        ),
      ),
      h('div', { class: 'hero-stats' },
        h('div', {}, h('strong', {}, String(GAME_TEMPLATES.length)), h('span', {}, 'mẫu game')),
        h('div', {}, h('strong', {}, '434'), h('span', {}, 'phụ kiện nhân vật')),
        h('div', {}, h('strong', {}, String(Object.keys(LIBRARY_BY_ID).length)), h('span', {}, 'nhân vật / quái có sẵn')),
        h('div', {}, h('strong', {}, String(Object.keys(THEMES).length)), h('span', {}, 'bộ cảnh nền')),
      ),
    ),
    h('ol', { class: 'steps' }, ...STEPS.map(([n, t, d]) => h('li', {}, h('span', { class: 'step-n' }, n), h('div', {}, h('strong', {}, t), h('small', {}, d))))),
    h('div', { class: 'section-head' }, h('h2', {}, 'Mẫu game'), chips),
    gallery,
    h('h2', {}, `Dự án của tôi (${list.length})`),
    h('div', { class: 'project-list' }, ...list.map(projectCard)),
  ));
}
