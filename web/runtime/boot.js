// Nạp tài nguyên, tô màu lại bộ ô nền cho từng vùng đất, tạo hoạt ảnh và đồ hoạ vẽ bằng code.
import { buildArt } from './art.js';
import { project } from './project.js';
import { createUserAnims, loadUserImages } from './custom.js';

const KNIGHT = [
  ['k-idle', 'combat-ready-idle', 22, 24, 8, -1],
  ['k-run', 'run', 22, 24, 13, -1],
  ['k-jump', 'jump', 22, 24, 12, 0],
  ['k-fall', 'fall', 22, 24, 10, -1],
  ['k-roll', 'roll', 22, 24, 30, 0],
  ['k-hurt', 'hit-front', 22, 24, 16, 0],
  ['k-attack-1', 'attack-1', 40, 30, 16, 0],
  ['k-attack-2', 'attack-2', 40, 30, 16, 0],
  ['k-attack-3', 'attack-3', 40, 30, 16, 0],
  ['k-channel', 'sword-channel', 22, 24, 9, 0],
  ['k-shield', 'shield-raise', 22, 24, 12, 0],
];

export class BootScene extends Phaser.Scene {
  constructor() {
    super('boot');
  }

  preload() {
    for (const [key, file, fw, fh] of KNIGHT) this.load.spritesheet(key, `assets/knight/${file}.png`, { frameWidth: fw, frameHeight: fh });
    this.load.image('tiles-src', 'assets/tiles/dungeon.png');
    this.load.image('td-src', 'assets/tiles/tinydungeon.png');
    loadUserImages(this);
    this.load.on('progress', (v) => window.dispatchEvent(new CustomEvent('tt-progress', { detail: v })));
    this.load.on('loaderror', (file) => console.error(`Không tải được ${file.src}`));
  }

  create() {
    // Bộ ô nền gốc màu tím; xoay màu để mỗi vùng đất có không khí riêng.
    // (thể loại nhìn từ trên dùng bộ Kenney Tiny Dungeon; chỉ tô màu phần nền, giữ màu nhân vật / quái vật)
    for (const [srcKey, prefix] of [['tiles-src', 'tiles'], ['td-src', 'tdtiles']]) {
      const src = this.textures.get(srcKey).getSourceImage();
      project().biomes.forEach((biome, i) => {
        const canvas = document.createElement('canvas');
        canvas.width = src.width;
        canvas.height = src.height;
        const ctx = canvas.getContext('2d');
        const { hue, sat, bright } = biome.tint;
        ctx.filter = `hue-rotate(${hue}deg) saturate(${sat}) brightness(${bright})`;
        ctx.drawImage(src, 0, 0);
        if (prefix === 'tdtiles') {
          ctx.filter = 'none';
          ctx.clearRect(0, 112, src.width, src.height - 112); // hàng 7 trở xuống: nhân vật, quái vật, vật phẩm
          ctx.drawImage(src, 0, 112, src.width, src.height - 112, 0, 112, src.width, src.height - 112);
        }
        this.textures.addSpriteSheet(`${prefix}-${i}`, canvas, { frameWidth: 16, frameHeight: 16 });
      });
    }

    for (const [key, , , , fps, repeat] of KNIGHT) {
      this.anims.create({ key, frames: this.anims.generateFrameNumbers(key), frameRate: fps, repeat });
    }

    const icons = buildArt(this);
    const strip = (key, frames, fps, repeat = -1) => this.anims.create({ key, frames: this.anims.generateFrameNumbers(key.split('-')[0], { frames }), frameRate: fps, repeat });
    strip('shambler-idle', [0, 1], 3);
    strip('shambler-walk', [2, 3, 4, 5], 7);
    strip('archer-idle', [0, 1], 3);
    strip('archer-walk', [2, 3, 4, 5], 8);
    strip('bat-fly', [0, 1, 2, 3], 12);
    strip('brute-idle', [0, 1], 3);
    strip('brute-walk', [2, 3, 4, 5], 6);
    strip('warden-idle', [0, 1], 3);
    strip('fireball-spin', [0, 1], 10);
    strip('ash-glow', [0, 1], 6);

    createUserAnims(this);
    this.registry.set('icons', icons);
    this.scene.start('game');
  }
}
