// Tab "Tài nguyên": nhập hình (sprite sheet) và âm thanh từ bên ngoài, cắt khung hoạt ảnh, gán cho nhân vật / kẻ địch.
// Tài nguyên được nhúng vào dự án (data URL) nên đi kèm khi lưu file .json và khi xuất game.
import { SOUND_NAMES } from '../runtime/audio.js';
import { LIBRARY, LIBRARY_BY_ID } from '../runtime/library.js';
import { bound, card, field, h, row } from './ui.js';

const MAX_IMAGE = 4 * 1024 * 1024;
const MAX_SOUND = 6 * 1024 * 1024;
const uid = () => `a${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
const kb = (n) => (n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
const dataSize = (src) => Math.round((src.length - src.indexOf(',') - 1) * 0.75);

export const SOURCES = [
  ['Kenney.nl', 'https://kenney.nl/assets', 'Hàng nghìn bộ hình 2D/3D và âm thanh, CC0 (dùng tự do, kể cả thương mại).'],
  ['OpenGameArt.org', 'https://opengameart.org/art-search-advanced?field_art_license_tid[]=4', 'Kho hình / nhạc / âm thanh cộng đồng. Link này đã lọc sẵn giấy phép CC0.'],
  ['itch.io - tài nguyên miễn phí', 'https://itch.io/game-assets/free', 'Nhiều bộ nhân vật pixel có sẵn hoạt ảnh. Đọc kỹ giấy phép của từng bộ.'],
  ['Kaggle - SFXMint CC0', 'https://www.kaggle.com/datasets/sfxmint/sfxmint-cc0-sound-effects', 'Bộ âm thanh CC0 mà TG Studio đang dùng.'],
  ['Freesound.org', 'https://freesound.org/search/?f=license:%22Creative+Commons+0%22', 'Âm thanh, link đã lọc CC0.'],
];

/** Kiểu dữ liệu khi kéo một hình (mã hình) giữa các bảng. */
export const LIBRARY_DND = 'text/x-tg-sprite';
export const imageAssets = (project) => Object.entries(project.assets ?? {}).filter(([, a]) => a.kind === 'image');
/**
 * Phụ kiện tự vẽ (project.parts) → hình trong tài nguyên (mã "part-<id>") để dùng ở mọi chỗ chọn hình:
 * trang trí bản đồ, hình kẻ địch, hình nhân vật, đạn của kỹ năng... Gọi lại khi phụ kiện đổi / bị xoá.
 */
export function syncPartAssets(project) {
  project.assets ??= {};
  let changed = false;
  for (const [id, pt] of Object.entries(project.parts ?? {})) {
    const key = `part-${id}`;
    const old = project.assets[key];
    if (old && old.src === pt.src && old.name === `★ ${pt.name}`) continue;
    project.assets[key] = { kind: 'image', name: `★ ${pt.name}`, src: pt.src, w: 16, h: 16, frameW: 16, frameH: 16, frames: 1, start: 0, fps: 1, size: old?.size ?? 16, facesLeft: false, fromPart: id };
    changed = true;
  }
  for (const [key, a] of Object.entries(project.assets)) {
    if (a.fromPart && !project.parts?.[a.fromPart]) {
      delete project.assets[key];
      changed = true;
    }
  }
  return changed;
}
/** Thông tin hình theo mã: tài nguyên của dự án hoặc "lib:<id>" trong thư viện CC0. */
export function assetInfo(project, id) {
  if (!id) return null;
  if (String(id).startsWith('lib:')) {
    const e = LIBRARY_BY_ID[id.slice(4)];
    return e ? { kind: 'image', name: e.name, src: e.file, frameW: e.frameW, frameH: e.frameH, frames: e.frames, start: 0, fps: e.fps } : null;
  }
  return project.assets?.[id] ?? null;
}
/** Lựa chọn hình: hình của dự án (tự vẽ / nhập) + thư viện có sẵn. */
export const imageOptions = (project, none = '(dùng hình có sẵn)', tag = null) => ({
  '': none,
  ...Object.fromEntries(imageAssets(project).map(([id, a]) => [id, `★ ${a.name}`])),
  ...Object.fromEntries(LIBRARY.filter((e) => !tag || e.tags.includes(tag)).map((e) => [`lib:${e.id}`, `Thư viện: ${e.name}`])),
});

/** Vẽ khung `n` của hình đã nhập lên canvas, vừa khung box. */
function drawFrame(ctx, img, a, n, box) {
  const fw = Math.max(1, a.frameW);
  const fh = Math.max(1, a.frameH);
  const cols = Math.max(1, Math.floor(img.width / fw));
  const index = (a.start | 0) + (n % Math.max(1, a.frames | 0));
  const k = Math.min(box / fw, box / fh);
  const w = fw * k;
  const hh = fh * k;
  ctx.clearRect(0, 0, box, box);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, (index % cols) * fw, Math.floor(index / cols) * fh, fw, fh, (box - w) / 2, (box - hh) / 2, w, hh);
}

/** Canvas chạy hoạt ảnh của hình đã nhập (tự dừng khi bị gỡ khỏi trang). */
export function animCanvas(a, box = 96) {
  const c = h('canvas', { class: 'asset-anim', width: box, height: box });
  const img = new Image();
  img.src = a.src;
  let n = 0;
  let seen = false;
  const timer = setInterval(() => {
    if (c.isConnected) seen = true;
    else if (seen) return clearInterval(timer);
    if (img.complete && img.width) drawFrame(c.getContext('2d'), img, a, n++, box);
  }, 1000 / Math.max(1, Math.min(30, a.fps || 8)));
  img.onload = () => drawFrame(c.getContext('2d'), img, a, 0, box);
  return c;
}

const readAsDataURL = (file) => new Promise((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve(r.result);
  r.onerror = () => reject(r.error);
  r.readAsDataURL(file);
});
const loadImage = (src) => new Promise((resolve, reject) => {
  const img = new Image();
  img.onload = () => resolve(img);
  img.onerror = () => reject(new Error('không đọc được ảnh'));
  img.src = src;
});

/** Đoán cách cắt khung: dải ngang các khung vuông, hoặc một hình. */
export function guessFrames(w, hgt) {
  if (w > hgt && w % hgt === 0) return { frameW: hgt, frameH: hgt, frames: w / hgt };
  if (hgt > w && hgt % w === 0) return { frameW: w, frameH: w, frames: hgt / w };
  return { frameW: w, frameH: hgt, frames: 1 };
}

/** Nhập các file người dùng chọn / kéo vào. Trả về danh sách lỗi. */
export async function importFiles(project, files) {
  const errors = [];
  project.assets ??= {};
  for (const file of files) {
    const name = file.name.replace(/\.[^.]+$/, '');
    try {
      if (file.type.startsWith('image/')) {
        if (file.size > MAX_IMAGE) throw new Error(`ảnh lớn hơn ${kb(MAX_IMAGE)}`);
        const src = await readAsDataURL(file);
        const img = await loadImage(src);
        project.assets[uid()] = { kind: 'image', name, src, w: img.width, h: img.height, ...guessFrames(img.width, img.height), start: 0, fps: 8, size: 0, facesLeft: false };
      } else if (file.type.startsWith('audio/')) {
        if (file.size > MAX_SOUND) throw new Error(`âm thanh lớn hơn ${kb(MAX_SOUND)}`);
        project.assets[uid()] = { kind: 'sound', name, src: await readAsDataURL(file), replaces: '', volume: 1 };
      } else throw new Error('chỉ nhận ảnh (PNG, GIF, JPG, WebP) hoặc âm thanh (MP3, WAV, OGG)');
    } catch (err) {
      errors.push(`${file.name}: ${err.message}`);
    }
  }
  return errors;
}

/** Những chỗ đang dùng hình này. */
function usages(project, id) {
  const out = [];
  if (project.hero.asset === id) out.push(`Nhân vật chính (${project.hero.name})`);
  for (const e of Object.values(project.enemies)) if (e.asset === id) out.push(e.name);
  return out;
}

export function assetsPanel(host, project, changed) {
  const redraw = () => assetsPanel(host, project, changed);
  const status = h('div', { class: 'muted', id: 'asset-status' });
  const picker = h('input', { type: 'file', multiple: true, accept: 'image/png,image/gif,image/jpeg,image/webp,audio/mpeg,audio/wav,audio/x-wav,audio/ogg', hidden: true, id: 'asset-file' });
  const take = async (files) => {
    if (!files?.length) return;
    status.textContent = 'Đang nhập…';
    const errors = await importFiles(project, [...files]);
    changed('assets');
    redraw();
    if (errors.length) alert(`Một số file không nhập được:\n${errors.join('\n')}`);
  };
  picker.addEventListener('change', () => take(picker.files));
  const drop = h('div', { class: 'dropzone', onclick: () => picker.click() },
    h('strong', {}, '⤓ Kéo thả file vào đây, hoặc bấm để chọn'),
    h('span', { class: 'muted' }, 'Ảnh PNG / GIF / JPG / WebP (tối đa 4 MB) · Âm thanh MP3 / WAV / OGG (tối đa 6 MB). Chọn nhiều file một lúc được.'),
  );
  drop.addEventListener('dragover', (e) => (e.preventDefault(), drop.classList.add('over')));
  drop.addEventListener('dragleave', () => drop.classList.remove('over'));
  drop.addEventListener('drop', (e) => {
    e.preventDefault();
    drop.classList.remove('over');
    take(e.dataTransfer.files);
  });

  const entries = Object.entries(project.assets ?? {});
  const total = entries.reduce((n, [, a]) => n + dataSize(a.src), 0);
  const images = entries.filter(([, a]) => a.kind === 'image');
  const sounds = entries.filter(([, a]) => a.kind === 'sound');
  const remove = (id) => {
    const used = usages(project, id);
    if (!confirm(used.length ? `Hình này đang dùng cho: ${used.join(', ')}. Xoá thì các chỗ đó quay về hình có sẵn. Xoá?` : 'Xoá tài nguyên này?')) return;
    delete project.assets[id];
    if (project.hero.asset === id) project.hero.asset = null;
    for (const e of Object.values(project.enemies)) if (e.asset === id) e.asset = null;
    changed('assets');
    redraw();
  };

  const imageCard = ([id, a]) => {
    let preview = animCanvas(a);
    const frameChanged = () => {
      a.frames = Math.max(1, Math.min(a.frames | 0, Math.floor(a.w / Math.max(1, a.frameW)) * Math.floor(a.h / Math.max(1, a.frameH))));
      const next = animCanvas(a);
      preview.replaceWith(next);
      preview = next;
      changed('assets');
    };
    const targets = { '': '- chọn -' };
    if (project.genre === 'topdown') targets.__hero = `Nhân vật chính (${project.hero.name})`;
    for (const [eid, e] of Object.entries(project.enemies)) targets[eid] = `Kẻ địch: ${e.name}`;
    const target = { v: '' };
    const used = usages(project, id);
    return h('div', { class: 'asset-card', 'data-asset': id },
      h('div', { class: 'asset-head' }, preview, h('div', { class: 'grow' },
        field('Tên', bound(a, 'name', () => changed('assets'))),
        h('div', { class: 'muted small' }, `Ảnh ${a.w}×${a.h}px · ${kb(dataSize(a.src))}`),
        h('div', { class: 'small' }, used.length ? `Đang dùng cho: ${used.join(', ')}` : h('span', { class: 'muted' }, 'Chưa dùng ở đâu')),
      )),
      h('div', { class: 'grid3 tight' },
        field('Rộng 1 khung (px)', bound(a, 'frameW', frameChanged, { type: 'number', min: 1, max: a.w })),
        field('Cao 1 khung (px)', bound(a, 'frameH', frameChanged, { type: 'number', min: 1, max: a.h })),
        field('Số khung hoạt ảnh', bound(a, 'frames', frameChanged, { type: 'number', min: 1, max: 256 })),
        field('Bắt đầu từ khung số', bound(a, 'start', frameChanged, { type: 'number', min: 0, max: 255 }), 'Đếm từ 0, trái → phải, trên → dưới'),
        field('Tốc độ (khung/giây)', bound(a, 'fps', frameChanged, { type: 'number', min: 1, max: 30 })),
        field('Cao trong game (px)', bound(a, 'size', () => changed('assets'), { type: 'number', min: 0, max: 128 }), '0 = tự động (cỡ nhân vật gốc)'),
      ),
      row(
        field('Hình gốc quay mặt sang trái', bound(a, 'facesLeft', () => changed('assets'), { type: 'checkbox' })),
        h('button', { class: 'btn small', type: 'button', onclick: () => (Object.assign(a, guessFrames(a.w, a.h), { start: 0 }), changed('assets'), redraw()) }, 'Tự đoán khung'),
      ),
      row(
        field('Dùng hình này cho', bound(target, 'v', () => {}, { options: targets })),
        h('button', { class: 'btn primary small', type: 'button', onclick: () => {
          if (!target.v) return alert('Chọn nhân vật hoặc kẻ địch trước.');
          if (target.v === '__hero') project.hero.asset = id;
          else project.enemies[target.v].asset = id;
          changed('assets');
          redraw();
        } }, 'Gán'),
        h('button', { class: 'btn small danger', type: 'button', onclick: () => remove(id) }, 'Xoá'),
      ),
    );
  };

  const soundCard = ([id, a]) => h('div', { class: 'asset-card', 'data-asset': id },
    field('Tên', bound(a, 'name', () => changed('assets'))),
    h('audio', { controls: true, src: a.src, preload: 'none' }),
    h('div', { class: 'muted small' }, kb(dataSize(a.src))),
    row(
      field('Thay cho âm thanh', bound(a, 'replaces', () => changed('assets'), { options: { '': '(chưa dùng)', ...SOUND_NAMES } })),
      field('Âm lượng', bound(a, 'volume', () => changed('assets'), { type: 'range', min: 0.1, max: 2, step: 0.05 })),
    ),
    row(h('button', { class: 'btn small danger', type: 'button', onclick: () => remove(id) }, 'Xoá')),
  );

  host.replaceChildren(h('section', { class: 'main wide' },
    card('Nhập tài nguyên từ bên ngoài',
      h('p', {}, 'Thiếu hình nhân vật, quái vật hay âm thanh vừa ý? Tải từ các kho miễn phí bên dưới (hoặc tự vẽ bằng Aseprite, Piskel, LibreSprite…) rồi kéo vào đây. Tài nguyên được lưu cùng dự án và đi theo khi xuất game.'),
      drop, picker, status,
      h('p', { class: 'muted small' }, `Đang có ${images.length} hình, ${sounds.length} âm thanh · tổng ${kb(total)}.${total > 30 * 1024 * 1024 ? ' Dự án khá nặng: game xuất ra sẽ tải lâu hơn.' : ''}`),
    ),
    card(`Hình (${images.length})`,
      images.length
        ? h('div', { class: 'asset-grid' }, ...images.map(imageCard))
        : h('p', { class: 'muted' }, 'Chưa có hình nào. Hình hoạt ảnh nên là "sprite sheet": các khung xếp cạnh nhau theo hàng ngang, cùng kích thước (ví dụ 4 khung 16×16 → ảnh 64×16).'),
      h('p', { class: 'muted small' }, project.genre === 'topdown'
        ? 'Thể loại nhìn từ trên: hình dùng được cho nhân vật chính và mọi kẻ địch (kể cả trùm - trùm tự phóng to).'
        : 'Thể loại màn hình ngang: hình dùng được cho kẻ địch và trùm. Nhân vật chính giữ hiệp sĩ có sẵn vì cần đủ 11 động tác (chạy, nhảy, lăn, 3 đòn chém…).'),
    ),
    card(`Âm thanh (${sounds.length})`,
      sounds.length ? h('div', { class: 'asset-grid' }, ...sounds.map(soundCard)) : h('p', { class: 'muted' }, 'Chưa có âm thanh nào. Nhập file rồi chọn âm cần thay, ví dụ "Đánh trúng" hay "Mở rương".'),
    ),
    card('Lấy tài nguyên miễn phí ở đâu?',
      h('ul', { class: 'sources' }, ...SOURCES.map(([name, url, desc]) => h('li', {}, h('a', { href: url, target: '_blank', rel: 'noopener' }, name), ' - ', desc))),
      h('p', { class: 'muted small' }, 'Giấy phép: CC0 dùng thoải mái không cần ghi tên. CC-BY cần ghi tên tác giả (thêm vào mô tả game). CC-BY-SA / GPL (ví dụ bộ nhân vật LPC) bắt buộc ghi tên và chia sẻ cùng giấy phép - đọc kỹ trước khi bán game.'),
    ),
  ));
}
