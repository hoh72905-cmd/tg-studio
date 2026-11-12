// Tab "🏠 Bắt đầu": chọn thể loại để tạo game mới, danh sách dự án, các bước làm game.
import { GENRES } from '../runtime/defaults.js';
import { h } from './ui.js';

const GENRE_INFO = {
  platformer: {
    icon: '⚔',
    pitch: 'Chạy, nhảy, chém combo qua các vùng đất ghép ngẫu nhiên - kiểu Dead Cells.',
    features: ['Tự vẽ phòng bằng chuột', 'Hiệp sĩ đủ 11 động tác', '5 kiểu kẻ địch + trùm', 'Lò Rèn nâng cấp vĩnh viễn'],
    sample: 'Hầm Ngục Tro Tàn',
  },
  topdown: {
    icon: '🗝',
    pitch: 'Khám phá hầm ngục nhìn từ trên, ngắm chuột, lướt né, hạ trùm tầng cuối.',
    features: ['Hầm ngục tạo tự động mỗi lần chơi', '12 nhân vật, 11 quái để chọn', '4 kiểu quái + trùm đạn xoắn ốc', 'Dùng được hình tự nhập'],
    sample: 'Mê Cung Hiệp Sĩ',
  },
};

const STEPS = [
  ['1', 'Chọn thể loại', 'Bắt đầu từ một game mẫu chơi được ngay.'],
  ['2', 'Chỉnh nội dung', 'Nhân vật, màn chơi, kẻ địch, vũ khí - bằng chuột.'],
  ['3', 'Thêm hình, âm thanh', 'Dùng bộ có sẵn hoặc nhập của riêng bạn.'],
  ['4', 'Kiểm tra & chơi thử', 'Nút ✅ soát lỗi logic, ▶ chơi ngay.'],
  ['5', 'Xuất bản', 'Tải .zip, đưa lên itch.io / GitHub Pages.'],
];

const load = (src) => {
  const img = new Image();
  img.src = src;
  return img;
};
const IMG = { knight: load('assets/knight/run.png'), dungeon: load('assets/tiles/dungeon.png'), tiny: load('assets/tiles/tinydungeon.png') };
const ready = (img, fn) => (img.complete && img.width ? fn() : img.addEventListener('load', fn, { once: true }));

/** Ảnh minh hoạ thể loại, vẽ từ chính bộ hình của game. */
function genreArt(genre) {
  const c = h('canvas', { class: 'genre-art', width: 240, height: 120 });
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  if (genre === 'topdown') {
    ready(IMG.tiny, () => {
      const t = (i, x, y, s = 2) => ctx.drawImage(IMG.tiny, (i % 12) * 16, Math.floor(i / 12) * 16, 16, 16, x, y, 16 * s, 16 * s);
      ctx.fillStyle = '#0a0810';
      ctx.fillRect(0, 0, 240, 120);
      for (let x = 0; x < 240; x += 32) for (let y = 32; y < 120; y += 32) t([48, 48, 49, 50][((x + y) / 32) % 4], x, y);
      for (let x = 0; x < 240; x += 32) t(40, x, 0);
      t(29, 64, 0);
      t(29, 160, 0);
      t(97, 60, 60);
      t(123, 140, 50);
      t(121, 180, 80);
      t(89, 200, 40);
      t(82, 20, 80);
    });
  } else {
    ready(IMG.dungeon, () => {
      const t = (i, x, y) => ctx.drawImage(IMG.dungeon, (i % 6) * 16, Math.floor(i / 6) * 16, 16, 16, x, y, 32, 32);
      ctx.fillStyle = '#0c0814';
      ctx.fillRect(0, 0, 240, 120);
      for (let x = 0; x < 240; x += 32) t(25, x, 24), t(31, x, 56);
      for (let x = 0; x < 240; x += 32) t(1, x, 88);
      t(33, 150, 40);
      t(34, 182, 40);
      t(15, 160, 8);
      ready(IMG.knight, () => ctx.drawImage(IMG.knight, 0, 0, 22, 24, 50, 40, 44, 48));
    });
  }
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
 * actions: { create(name, genre), open(id), duplicate(id), remove(id), importFile(), go(tab) }
 */
export function homePanel(host, { list, currentId, actions }) {
  const genreCard = (genre) => {
    const info = GENRE_INFO[genre] ?? { icon: '🎮', pitch: '', features: [] };
    const name = h('input', { type: 'text', value: `Game ${info.sample ? 'của tôi' : 'mới'}`, 'aria-label': 'Tên game mới', class: 'genre-name' });
    return h('article', { class: 'genre-card', 'data-genre': genre },
      genreArt(genre),
      h('div', { class: 'genre-body' },
        h('h3', {}, info.icon, ' ', GENRES[genre]),
        h('p', {}, info.pitch),
        h('ul', { class: 'features' }, ...info.features.map((f) => h('li', {}, f))),
        h('div', { class: 'row' },
          name,
          h('button', { type: 'button', class: 'btn primary', 'data-create': genre, onclick: () => actions.create(name.value.trim() || 'Game mới', genre) }, '＋ Tạo game'),
        ),
      ),
    );
  };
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
      h('div', {},
        h('h1', {}, 'Tạo game của riêng bạn - không cần lập trình'),
        h('p', {}, 'Chọn thể loại, chỉnh nhân vật, màn chơi, kẻ địch bằng chuột, chơi thử ngay trên trình duyệt rồi xuất bản thành website game.'),
        h('div', { class: 'row' },
          h('button', { type: 'button', class: 'btn primary', onclick: () => actions.go('guide') }, '📖 Đọc hướng dẫn'),
          h('button', { type: 'button', class: 'btn', onclick: () => actions.importFile() }, '⤓ Mở file dự án (.json)'),
        ),
      ),
    ),
    h('ol', { class: 'steps' }, ...STEPS.map(([n, t, d]) => h('li', {}, h('span', { class: 'step-n' }, n), h('div', {}, h('strong', {}, t), h('small', {}, d))))),
    h('h2', {}, 'Tạo game mới'),
    h('div', { class: 'genre-grid' }, ...Object.keys(GENRES).map(genreCard)),
    h('p', { class: 'muted small' }, 'Thể loại mới (bắn súng, giải đố, đi cảnh cổ điển…) sẽ được thêm dần. Mỗi thể loại dùng chung bộ chỉnh nhân vật, kẻ địch, vũ khí và tài nguyên.'),
    h('h2', {}, `Dự án của tôi (${list.length})`),
    h('div', { class: 'project-list' }, ...list.map(projectCard)),
  ));
}
