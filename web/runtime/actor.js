// Phần dùng chung của mọi nhân vật trong game (nhân vật chính, kẻ địch, ở cả hai kiểu bản đồ):
// kích thước chỉnh được và "biến đổi tạm" của động tác kỹ năng (tg.pose) cộng thêm vào tư thế gốc mỗi khung hình.
import { project } from './project.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** Kích thước nhân vật chính (× hình gốc). Mặc định to hơn hình gốc một chút cho dễ nhìn. */
export const HERO_SCALE_DEFAULT = 1.25;
export const ENEMY_SCALE_DEFAULT = 1.15;
export const heroScale = (hero = project().hero) => clamp(Number(hero?.scale) || HERO_SCALE_DEFAULT, 0.5, 3);
export const enemyScale = (def) => clamp(Number(def?.scale) || ENEMY_SCALE_DEFAULT, 0.4, 4);
/** Thân va chạm không to quá 1.5 lần (vẫn chui lọt lối đi 1 ô ngang, 2 ô cao). */
export const bodyScale = (s) => Math.min(s, 1.5);

/** Biến đổi tạm của động tác: góc xoay (độ), co giãn ngang / dọc, lệch dọc (px), độ mờ. */
export const newFx = () => ({ angle: 0, sx: 1, sy: 1, dy: 0, dx: 0, alpha: 1 });
export const resetFx = (fx) => Object.assign(fx, newFx());

/** Nhân vật chính dùng hình nào: 'asset' (hình tự vẽ / thư viện), 'knight' (hiệp sĩ 11 động tác) hay 'tile' (ô Kenney, chỉ nhìn từ trên). */
export function heroLookKind(hero = project().hero, topdown = false) {
  if (hero?.asset) return 'asset';
  if (topdown && Number.isInteger(hero?.sprite)) return 'tile';
  return 'knight';
}
