// Hình nhập từ bên ngoài (trình biên tập → tab Tài nguyên): nạp sprite sheet, tạo hoạt ảnh, đặt vào game.
import { project } from './project.js';

export const userKey = (id) => `user-${id}`;

const images = () => Object.entries(project().assets ?? {}).filter(([, a]) => a.kind === 'image');

/** Gọi trong preload(): nạp mọi hình đã nhập dưới dạng sprite sheet. */
export function loadUserImages(scene) {
  for (const [id, a] of images()) {
    scene.load.spritesheet(userKey(id), a.src, { frameWidth: Math.max(1, a.frameW | 0), frameHeight: Math.max(1, a.frameH | 0) });
  }
}

/** Gọi trong create(): mỗi hình có một hoạt ảnh lặp gồm các khung đầu tiên. */
export function createUserAnims(scene) {
  for (const [id, a] of images()) {
    const key = userKey(id);
    if (!scene.textures.exists(key)) continue;
    const total = scene.textures.get(key).frameTotal - 1; // trừ khung __BASE
    const count = Math.max(1, Math.min(a.frames | 0 || 1, total));
    const start = Math.max(0, Math.min(a.start | 0, total - count));
    scene.anims.create({ key, frames: scene.anims.generateFrameNumbers(key, { start, end: start + count - 1 }), frameRate: Math.max(1, a.fps || 8), repeat: -1 });
  }
}

/**
 * Tạo sprite từ hình đã nhập, cao `defaultHeight` px trong game (hoặc theo "chiều cao hiển thị" đặt trong trình biên tập).
 * Trả về null nếu không có hình (khi đó dùng hình có sẵn).
 */
export function userSprite(scene, id, x, y, defaultHeight) {
  const a = id ? project().assets?.[id] : null;
  const key = userKey(id);
  if (!a || !scene.textures.exists(key)) return null;
  const sprite = scene.add.sprite(x, y, key, a.start | 0);
  if (scene.anims.exists(key)) sprite.play(key);
  sprite.setScale((a.size > 0 ? a.size : defaultHeight) / Math.max(1, a.frameH));
  sprite.flipInvert = Boolean(a.facesLeft); // hình gốc quay mặt sang trái
  sprite.isUser = true;
  return sprite;
}

/** Lật sprite theo hướng nhìn, tính cả hình gốc quay trái. */
export const faceTo = (sprite, facing) => sprite.setFlipX((facing < 0) !== Boolean(sprite.flipInvert));
