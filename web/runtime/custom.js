// Hình không có sẵn trong engine: hình người dùng nhập / tự vẽ (project.assets) và thư viện hình CC0 ("lib:<id>").
// Nạp sprite sheet, tạo hoạt ảnh lặp, đặt vào game.
import { LIBRARY, LIBRARY_BY_ID } from './library.js';
import { project } from './project.js';

export const userKey = (id) => `user-${id}`;

/** Thông tin hình theo mã: tài nguyên của dự án hoặc "lib:<id>" trong thư viện. */
export function spriteInfo(id) {
  if (!id) return null;
  if (String(id).startsWith('lib:')) {
    const e = LIBRARY_BY_ID[id.slice(4)];
    return e ? { kind: 'image', name: e.name, src: e.file, frameW: e.frameW, frameH: e.frameH, frames: e.frames, start: 0, fps: e.fps, size: e.size, facesLeft: e.facesLeft } : null;
  }
  const a = project().assets?.[id];
  return a?.kind === 'image' ? a : null;
}

/** Mọi hình cần nạp: tài nguyên của dự án + hình thư viện mà dự án dùng tới. */
function allImages() {
  const out = Object.entries(project().assets ?? {}).filter(([, a]) => a.kind === 'image');
  const used = JSON.stringify(project()).match(/"lib:[a-z0-9-]+"/g) ?? [];
  for (const id of new Set(used.map((s) => s.slice(1, -1)))) {
    const info = spriteInfo(id);
    if (info) out.push([id, info]);
  }
  return out;
}

/** Gọi trong preload(): nạp mọi hình dưới dạng sprite sheet. */
export function loadUserImages(scene) {
  for (const [id, a] of allImages()) {
    scene.load.spritesheet(userKey(id), a.src, { frameWidth: Math.max(1, a.frameW | 0), frameHeight: Math.max(1, a.frameH | 0) });
  }
}

/** Gọi trong create(): mỗi hình có một hoạt ảnh lặp. */
export function createUserAnims(scene) {
  for (const [id, a] of allImages()) {
    const key = userKey(id);
    if (!scene.textures.exists(key) || scene.anims.exists(key)) continue;
    const total = scene.textures.get(key).frameTotal - 1; // trừ khung __BASE
    const count = Math.max(1, Math.min(a.frames | 0 || 1, total));
    const start = Math.max(0, Math.min(a.start | 0, total - count));
    scene.anims.create({ key, frames: scene.anims.generateFrameNumbers(key, { start, end: start + count - 1 }), frameRate: Math.max(1, a.fps || 8), repeat: -1 });
  }
}

/**
 * Tạo sprite từ hình, cao `defaultHeight` px trong game (hoặc theo "chiều cao hiển thị" của hình).
 * Trả về null nếu không có hình (khi đó dùng hình có sẵn của engine).
 */
export function userSprite(scene, id, x, y, defaultHeight, { min = 0, max = Infinity, height: forced = 0 } = {}) {
  const a = spriteInfo(id);
  const key = userKey(id);
  if (!a || !scene.textures.exists(key)) return null;
  // số khung khai báo có thể nhiều hơn số khung thật trong ảnh: chỉ dùng khung có thật (tránh game đứng ở "Đang tải…")
  const anim = scene.anims.get(key);
  const frames = anim?.frames ?? [];
  const sprite = scene.add.sprite(x, y, key, frames[0]?.textureFrame ?? 0);
  if (frames.length) sprite.play({ key, startFrame: Math.floor(Math.random() * frames.length) });
  const height = Math.min(max, Math.max(min, forced > 0 ? forced : a.size > 0 ? a.size : defaultHeight));
  const scale = height / Math.max(1, a.frameH);
  // phóng to theo số nguyên khi gần đúng để pixel sắc nét
  sprite.setScale(Math.abs(scale - Math.round(scale)) < 0.15 && scale >= 0.85 ? Math.round(scale) : scale);
  sprite.flipInvert = Boolean(a.facesLeft);
  sprite.isUser = true;
  return sprite;
}

/** Lật sprite theo hướng nhìn, tính cả hình gốc quay trái. */
export const faceTo = (sprite, facing) => sprite.setFlipX((facing < 0) !== Boolean(sprite.flipInvert));

export { LIBRARY };
