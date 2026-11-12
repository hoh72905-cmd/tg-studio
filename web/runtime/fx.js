// Hiệu ứng "cảm giác đánh": số sát thương, hạt bụi / tia lửa, rung màn hình, khựng hình khi trúng đòn.
import { DIGIT_ORDER } from './art.js';
import { save } from './save.js';

export class Fx {
  constructor(scene) {
    this.scene = scene;
    const make = (config) => scene.add.particles(0, 0, 'px', { emitting: false, ...config }).setDepth(40);
    this.sparks = make({ lifespan: 260, speed: { min: 60, max: 180 }, scale: { start: 1, end: 0 }, gravityY: 300, tint: [0xffffff, 0xffe08a] });
    this.blood = make({ lifespan: 420, speed: { min: 40, max: 140 }, scale: { start: 1, end: 0.3 }, gravityY: 500, tint: [0x8a1c2b, 0xc43c3c] });
    this.dust = make({ lifespan: 300, speedX: { min: -40, max: 40 }, speedY: { min: -30, max: -5 }, scale: { start: 1.2, end: 0 }, alpha: { start: 0.6, end: 0 }, tint: 0x9a8fb0 });
    this.embers = make({ lifespan: 700, speed: { min: 30, max: 160 }, scale: { start: 1.4, end: 0 }, gravityY: -40, tint: [0xff8a3d, 0xffd166, 0xff5a2d], blendMode: 'ADD' });
    this.magic = make({ lifespan: 500, speed: { min: 20, max: 70 }, scale: { start: 1.2, end: 0 }, gravityY: -60, tint: [0x7ae0ff, 0xe8fbff], blendMode: 'ADD' });
    this.hitstopUntil = 0;
  }

  burst(kind, x, y, count = 8) {
    this[kind]?.explode(count, x, y);
  }

  shake(intensity = 0.006, duration = 120) {
    if (!save.settings.shake) return;
    this.scene.cameras.main.shake(duration, intensity);
  }

  /** Khựng hình ngắn khi trúng đòn (cảm giác lực). */
  hitstop(ms = 45) {
    this.hitstopUntil = Math.max(this.hitstopUntil, performance.now() + ms);
  }

  get frozen() {
    return performance.now() < this.hitstopUntil;
  }

  /** Số sát thương bay lên rồi mờ dần. */
  number(x, y, value, color = 'white') {
    const text = String(Math.max(0, Math.round(value)));
    const key = color === 'white' ? 'digits' : `digits-${color}`;
    const group = this.scene.add.container(x - (text.length * 4) / 2, y).setDepth(60);
    [...text].forEach((ch, i) => group.add(this.scene.add.image(i * 4, 0, key, DIGIT_ORDER.indexOf(ch)).setOrigin(0, 1)));
    this.scene.tweens.add({ targets: group, y: y - 18, alpha: { from: 1, to: 0 }, duration: 650, ease: 'Cubic.out', onComplete: () => group.destroy() });
  }

  /** Dấu "!" báo trước kẻ địch sắp đánh. */
  warn(target, offsetY) {
    const mark = this.scene.add.image(target.x, target.y - offsetY, 'digits-red', DIGIT_ORDER.indexOf('!')).setDepth(55).setScale(1.5);
    this.scene.tweens.add({ targets: mark, y: mark.y - 4, alpha: { from: 1, to: 0 }, duration: 420, onComplete: () => mark.destroy() });
    return mark;
  }
}
