// Xuất game thành website độc lập (.zip): engine + hình ảnh + game.json của dự án.
import { LIBRARY } from '../runtime/library.js';
import { THEMES } from '../runtime/themes.js';
import { copyrightLine, normalizeProject } from '../runtime/project.js';
import { strToU8, zipSync } from '../vendor/fflate.js';

const KNIGHT = ['attack-1', 'attack-2', 'attack-3', 'combat-ready-idle', 'fall', 'hit-front', 'jump', 'roll', 'run', 'shield-raise', 'sword-channel'];
export const GAME_FILES = [
  'runtime/main.js', 'runtime/boot.js', 'runtime/game.js', 'runtime/player.js', 'runtime/enemies.js', 'runtime/levelgen.js',
  'runtime/art.js', 'runtime/audio.js', 'runtime/input.js', 'runtime/save.js', 'runtime/project.js', 'runtime/defaults.js',
  'runtime/fx.js', 'runtime/ui.js', 'runtime/ui.css',
  'runtime/topdown.js', 'runtime/custom.js', 'runtime/themes.js', 'runtime/library.js', 'runtime/campaign.js', 'runtime/rules.js', 'runtime/dungeon.js', 'runtime/mapmech.js', 'runtime/mechanics.js', 'runtime/scripting.js', 'runtime/abilities.js', 'runtime/stickers.js', 'runtime/actor.js', 'runtime/arena.js', 'runtime/kits.js', 'runtime/autoplay.js',
  'vendor/phaser.min.js', 'vendor/fflate.js', 'vendor/peerjs.min.js',
  'vendor/rot.min.js',
  'assets/tiles/tinydungeon.png',
  ...['swing', 'hit', 'die', 'explode', 'coin', 'chest', 'arrow', 'pickup', 'door', 'roar', 'crate', 'heavy', 'jump', 'magic'].map((s) => `assets/sfx/${s}.mp3`),
  ...KNIGHT.map((k) => `assets/knight/${k}.png`),
  'assets/tiles/dungeon.png',
  'assets/CREDITS.md',
  // bộ chủ đề và thư viện hình
  ...new Set(Object.values(THEMES).flatMap((t) => [t.tileset, ...Object.values(t.images ?? {}), ...(t.parallax ?? []).map((l) => l.src)]).filter(Boolean)),
  ...LIBRARY.map((e) => e.file),
];

const escapeHtml = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export const slugify = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[đĐ]/g, 'd').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'game';

/** Biểu tượng ứng dụng: nền chuyển màu + chữ cái đầu tên game. */
async function gameIcon(project, size) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, size, size);
  g.addColorStop(0, '#ffb36b');
  g.addColorStop(1, '#ff6a3d');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = '#1b0f08';
  ctx.font = `900 ${Math.round(size * 0.5)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText((project.name.trim()[0] ?? 'G').toUpperCase(), size / 2, size * 0.54);
  const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
  return new Uint8Array(await blob.arrayBuffer());
}

export async function buildGameZip(project, onProgress) {
  const files = {};
  let done = 0;
  // tải song song (8 file một lúc) cho nhanh, nhất là khi website chạy trên mạng
  const queue = [...GAME_FILES];
  const worker = async () => {
    while (queue.length) {
      const path = queue.shift();
      const response = await fetch(path, { cache: 'no-cache' });
      if (!response.ok) throw new Error(`Không đọc được ${path}`);
      files[path] = new Uint8Array(await response.arrayBuffer());
      onProgress?.(++done / (GAME_FILES.length + 2));
    }
  };
  await Promise.all(Array.from({ length: 8 }, worker));
  const page = await (await fetch('play.html', { cache: 'no-store' })).text();
  const copy = copyrightLine(normalizeProject(project));
  const owner = project.copyright?.owner?.trim() || project.name;
  files['index.html'] = strToU8(`<!-- ${escapeHtml(project.name)} - ${escapeHtml(copy)} Làm bằng TG Studio Web. -->\n` + page
    .replace('<title>Game</title>', `<title>${escapeHtml(project.name)}</title>\n  <meta name="author" content="${escapeHtml(owner)}">\n  <meta name="copyright" content="${escapeHtml(copy)}">\n  <link rel="manifest" href="manifest.webmanifest">\n  <link rel="icon" href="icon-192.png">\n  <link rel="apple-touch-icon" href="icon-192.png">`));
  files['LICENSE.txt'] = strToU8(`${project.name}\n${copy}\n\nNội dung game (cốt truyện, nhân vật, kỹ năng, bản đồ, hình vẽ và âm thanh do tác giả tạo) thuộc về ${owner}.\nKhông sao chép, phân phối lại hay bán lại khi chưa được tác giả cho phép.\n\nGame được làm bằng TG Studio Web. Engine Phaser (MIT) và tài nguyên bên thứ ba giữ giấy phép riêng - xem assets/CREDITS.md.\n`);
  // cài như ứng dụng trên điện thoại ("Thêm vào màn hình chính"): manifest + biểu tượng
  for (const size of [192, 512]) files[`icon-${size}.png`] = await gameIcon(project, size);
  files['manifest.webmanifest'] = strToU8(JSON.stringify({
    name: project.name, short_name: project.name.slice(0, 12), start_url: './index.html', display: 'fullscreen', orientation: 'landscape',
    background_color: '#000000', theme_color: '#0d0915',
    icons: [192, 512].map((s) => ({ src: `icon-${s}.png`, sizes: `${s}x${s}`, type: 'image/png', purpose: 'any maskable' })),
  }, null, 2));
  files['game.json'] = strToU8(JSON.stringify(project, null, 2));
  files['README.txt'] = strToU8(
    `${project.name}\n${copy}\n\n` +
      'Game làm bằng TG Studio Web. Đây là một website tĩnh:\n' +
      '- itch.io: tạo dự án loại HTML, tải file zip này lên, chọn "This file will be played in the browser".\n' +
      '- GitHub Pages / Netlify / Vercel: đưa cả thư mục lên làm trang tĩnh.\n' +
      '- Chơi ở máy: chạy một máy chủ web trong thư mục này (ví dụ: npx serve) rồi mở trình duyệt.\n' +
      '  Mở thẳng index.html bằng cách bấm đúp sẽ không chạy vì trình duyệt chặn file:// .\n\n' +
      'Dữ liệu game nằm trong game.json. Tài nguyên bên thứ ba: xem assets/CREDITS.md.\n',
  );
  onProgress?.(1);
  return new Blob([zipSync(files, { level: 6 })], { type: 'application/zip' });
}
