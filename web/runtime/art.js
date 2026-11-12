// Đồ hoạ pixel tạo bằng code: kẻ địch, trùm, đạn, vật phẩm, biểu tượng vũ khí, chữ số.
// Mỗi khung hình được vẽ từng điểm ảnh rồi thêm viền tối 1px để cùng phong cách với bộ ô nền.

const OUTLINE = [27, 16, 36, 255];

function hex(c) {
  const v = parseInt(c.slice(1), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255, 255];
}

/** Bút vẽ điểm ảnh trên một ImageData, toạ độ nguyên. */
class Pen {
  constructor(data, w, h, flip = false) {
    this.d = data;
    this.w = w;
    this.h = h;
    this.flip = flip;
  }
  px(x, y, c) {
    x = Math.round(x);
    y = Math.round(y);
    if (this.flip) x = this.w - 1 - x;
    if (x < 0 || y < 0 || x >= this.w || y >= this.h || !c) return;
    const [r, g, b, a] = typeof c === 'string' ? hex(c) : c;
    const i = (y * this.w + x) * 4;
    this.d[i] = r;
    this.d[i + 1] = g;
    this.d[i + 2] = b;
    this.d[i + 3] = a;
  }
  rect(x, y, w, h, c) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.px(x + i, y + j, c);
  }
  disc(cx, cy, r, c) {
    for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r + r * 0.6) this.px(cx + x, cy + y, c);
  }
  ellipse(cx, cy, rx, ry, c) {
    for (let y = -ry; y <= ry; y++) for (let x = -rx; x <= rx; x++) if ((x * x) / (rx * rx + 0.01) + (y * y) / (ry * ry + 0.01) <= 1.05) this.px(cx + x, cy + y, c);
  }
  line(x0, y0, x1, y1, c) {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= n; i++) this.px(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, c);
  }
}

function addOutline(data, w, h) {
  const src = new Uint8ClampedArray(data);
  const opaque = (x, y) => x >= 0 && y >= 0 && x < w && y < h && src[(y * w + x) * 4 + 3] > 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (opaque(x, y)) continue;
      if (opaque(x - 1, y) || opaque(x + 1, y) || opaque(x, y - 1) || opaque(x, y + 1)) {
        const i = (y * w + x) * 4;
        data[i] = OUTLINE[0];
        data[i + 1] = OUTLINE[1];
        data[i + 2] = OUTLINE[2];
        data[i + 3] = 255;
      }
    }
  }
}

/** Vẽ một dải khung hình nằm ngang. frames: mảng hàm (pen) => void. */
export function makeStrip(fw, fh, frames, { outline = true } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = fw * frames.length;
  canvas.height = fh;
  const ctx = canvas.getContext('2d');
  frames.forEach((draw, i) => {
    const img = ctx.createImageData(fw, fh);
    draw(new Pen(img.data, fw, fh));
    if (outline) addOutline(img.data, fw, fh);
    ctx.putImageData(img, i * fw, 0);
  });
  return canvas;
}

// ------------------------------------------------------------------ kẻ địch

function shambler(p, { leg = 0, bob = 0, arm = 0, lunge = 0 }) {
  const skin = '#86a36f';
  const skinD = '#5f7a52';
  const cloth = '#6e4e3a';
  const clothD = '#4b3428';
  const y0 = bob + 2;
  // chân
  p.rect(7 + leg, 18 + y0 - 2, 2, 6, clothD);
  p.rect(11 - leg, 18 + y0 - 2, 2, 6, cloth);
  p.rect(6 + leg, 22, 3, 2, '#3a2a22');
  p.rect(11 - leg, 22, 3, 2, '#3a2a22');
  // thân áo rách
  p.rect(6 + lunge, 9 + y0, 8, 9, cloth);
  p.rect(6 + lunge, 15 + y0, 8, 1, clothD);
  p.px(7 + lunge, 17 + y0, clothD);
  p.px(12 + lunge, 17 + y0, clothD);
  // đầu
  p.rect(7 + lunge, 3 + y0, 7, 6, skin);
  p.rect(7 + lunge, 7 + y0, 7, 2, skinD);
  p.px(12 + lunge, 5 + y0, '#f2e45a');
  p.px(13 + lunge, 5 + y0, '#f2e45a');
  p.rect(8 + lunge, 2 + y0, 4, 1, '#3a4a30');
  // tay vươn ra trước
  const ay = 11 + y0 - arm;
  p.rect(13 + lunge, ay, 5 + Math.max(0, lunge), 2, skin);
  p.rect(13 + lunge, ay + 2, 4 + Math.max(0, lunge), 1, skinD);
  p.rect(5 + lunge, 11 + y0, 2, 5, skinD);
}

function skeleton(p, { leg = 0, bob = 0, draw = 0 }) {
  const bone = '#ddd6c2';
  const boneD = '#a59e8b';
  const y0 = bob;
  p.rect(8 + leg, 17 + y0, 2, 7 - y0, bone);
  p.rect(11 - leg, 17 + y0, 2, 7 - y0, boneD);
  // xương sườn
  for (let i = 0; i < 4; i++) p.rect(8, 9 + y0 + i * 2, 5, 1, i % 2 ? boneD : bone);
  p.rect(10, 9 + y0, 1, 8, boneD);
  p.rect(8, 16 + y0, 5, 1, bone);
  // sọ
  p.rect(8, 2 + y0, 6, 6, bone);
  p.rect(8, 6 + y0, 6, 2, boneD);
  p.px(12, 4 + y0, '#2a1a2e');
  p.px(13, 4 + y0, '#c43c3c');
  p.rect(9, 7 + y0, 4, 1, '#2a1a2e');
  // cánh tay + cung
  p.line(10, 10 + y0, 14, 11 + y0, bone);
  const bx = 15 + (draw ? 0 : 1);
  p.line(bx, 5 + y0, bx + 2, 9 + y0, '#8a5a32');
  p.line(bx + 2, 9 + y0, bx + 2, 13 + y0, '#8a5a32');
  p.line(bx + 2, 13 + y0, bx, 17 + y0, '#8a5a32');
  p.line(bx, 5 + y0, bx - draw * 3, 11 + y0, '#e8e8e8');
  p.line(bx - draw * 3, 11 + y0, bx, 17 + y0, '#e8e8e8');
  if (draw) p.line(bx - 3, 11 + y0, bx + 4, 11 + y0, '#c9c1aa');
}

function bat(p, { wing = 0 }) {
  const body = '#5b3f6e';
  const wingC = '#7d5294';
  p.ellipse(8, 6, 3, 3, body);
  p.px(9, 5, '#ff5a5a');
  p.px(7, 5, '#ff5a5a');
  p.px(6, 2, body);
  p.px(10, 2, body);
  const wy = [-3, -1, 2, -1][wing];
  p.line(5, 6, 1, 6 + wy, wingC);
  p.line(5, 7, 1, 6 + wy + 1, wingC);
  p.line(11, 6, 15, 6 + wy, wingC);
  p.line(11, 7, 15, 6 + wy + 1, wingC);
  p.px(0, 6 + wy, wingC);
  p.px(16, 6 + wy, wingC);
}

function brute(p, { leg = 0, bob = 0, raise = 0, charge = 0 }) {
  const armor = '#7e889b';
  const armorD = '#59617a';
  const skin = '#c48a6a';
  const y0 = bob;
  const lean = charge ? 2 : 0;
  p.rect(8 + leg, 21 + y0, 4, 9 - y0, armorD);
  p.rect(15 - leg, 21 + y0, 4, 9 - y0, armorD);
  p.rect(7 + lean, 9 + y0, 13, 13, armor);
  p.rect(7 + lean, 18 + y0, 13, 2, armorD);
  p.rect(9 + lean, 2 + y0, 9, 8, armor);
  p.rect(9 + lean, 5 + y0, 9, 2, '#2b2233');
  p.px(15 + lean, 5 + y0, '#ffcf5a');
  p.px(16 + lean, 5 + y0, '#ffcf5a');
  p.rect(12 + lean, 0 + y0, 3, 2, '#b8433c');
  p.rect(5 + lean, 11 + y0, 3, 6, skin);
  // khiên lớn phía trước
  const sy = 7 + y0 - raise;
  p.rect(19 + lean, sy, 6, 17, '#8a5a32');
  p.rect(19 + lean, sy, 6, 1, '#c9a14a');
  p.rect(19 + lean, sy + 16, 6, 1, '#c9a14a');
  p.rect(24 + lean, sy, 1, 17, '#c9a14a');
  p.rect(21 + lean, sy + 7, 2, 3, '#c9a14a');
}

function warden(p, { bob = 0, arms = 0, crouch = 0, glow = 0 }) {
  const body = '#4e3029';
  const armor = '#8e5a3c';
  const armorD = '#6a4030';
  const fire = glow ? '#ffd166' : '#ff8a3d';
  const y0 = bob + crouch;
  p.rect(14, 34 + y0, 7, 14 - y0, armorD);
  p.rect(27, 34 + y0, 7, 14 - y0, armorD);
  p.rect(12, 14 + y0, 24, 22, armor);
  p.rect(12, 30 + y0, 24, 3, armorD);
  p.rect(18, 18 + y0, 12, 10, body);
  p.disc(24, 23 + y0, 4, fire);
  p.disc(24, 23 + y0, 2, '#fff1b0');
  p.rect(16, 4 + y0, 16, 11, armor);
  p.rect(16, 9 + y0, 16, 3, '#20141c');
  p.rect(25, 9 + y0, 2, 2, fire);
  p.rect(29, 9 + y0, 2, 2, fire);
  p.rect(14, 2 + y0, 3, 5, armorD);
  p.rect(31, 2 + y0, 3, 5, armorD);
  // hai cánh tay to
  const a = arms;
  p.rect(5, 15 + y0 - a, 7, 14, armorD);
  p.rect(36, 15 + y0 - a, 7, 14, armorD);
  p.rect(4, 28 + y0 - a, 9, 6, armor);
  p.rect(35, 28 + y0 - a, 9, 6, armor);
  p.px(8, 31 + y0 - a, fire);
  p.px(39, 31 + y0 - a, fire);
}

// ------------------------------------------------------------------ vật phẩm & đạn

function arrow(p) {
  p.line(0, 1, 9, 1, '#9c6b3e');
  p.px(10, 1, '#d8d8e0');
  p.px(11, 1, '#d8d8e0');
  p.px(10, 0, '#d8d8e0');
  p.px(10, 2, '#d8d8e0');
  p.px(0, 0, '#e6e6e6');
  p.px(0, 2, '#e6e6e6');
}

function knife(p) {
  p.rect(0, 1, 3, 1, '#6b4a2e');
  p.rect(3, 1, 5, 1, '#e3e8f0');
  p.px(3, 0, '#a0a8b8');
  p.px(3, 2, '#a0a8b8');
  p.px(8, 1, '#ffffff');
}

function fireball(p, { f = 0 }) {
  p.disc(5, 5, 4, '#ff6a2d');
  p.disc(5 + (f ? 1 : 0), 5, 2, '#ffd166');
  p.px(5, 5, '#fff6d0');
}

function bomb(p) {
  p.disc(4, 5, 3, '#3a3448');
  p.px(3, 4, '#6a6480');
  p.px(5, 1, '#8a5a32');
  p.px(6, 0, '#ffd166');
}

function ashOrb(p, { f = 0 }) {
  p.disc(3, 3, 2 + f, '#7ae0ff');
  p.disc(3, 3, 1, '#e8fbff');
}

function chest(p, { open = 0 }) {
  p.rect(2, 7, 16, 9, '#8a5a32');
  p.rect(2, 7, 16, 1, '#c9a14a');
  p.rect(2, 15, 16, 1, '#5e3b22');
  p.rect(9, 9, 2, 3, '#ffd166');
  if (open) {
    p.rect(2, 2, 16, 3, '#6e4628');
    p.rect(4, 6, 12, 2, '#ffd166');
  } else {
    p.rect(2, 3, 16, 4, '#9c6a3a');
    p.rect(2, 3, 16, 1, '#c9a14a');
  }
}

function altar(p) {
  p.rect(1, 6, 22, 6, '#6a5f78');
  p.rect(0, 4, 24, 3, '#8b80a0');
  p.rect(3, 11, 18, 1, '#4a4058');
  p.px(5, 8, '#7ae0ff');
  p.px(18, 8, '#7ae0ff');
}

function door(p, { open = 0 }) {
  p.rect(1, 2, 22, 38, '#4a3a5c');
  p.rect(3, 4, 18, 36, open ? '#ffbf5a' : '#2a1f36');
  if (open) {
    p.rect(5, 6, 14, 34, '#ffe1a0');
    p.rect(8, 10, 8, 30, '#fff4d8');
  } else {
    p.rect(11, 4, 2, 36, '#3a2d48');
    p.px(15, 22, '#c9a14a');
  }
  p.rect(0, 0, 24, 3, '#6a5a80');
}

function shrine(p, { lit = 0 }) {
  p.rect(6, 10, 8, 14, '#5a4d6a');
  p.rect(4, 22, 12, 2, '#3e3450');
  p.rect(5, 8, 10, 3, '#7a6c90');
  if (lit) {
    p.disc(10, 5, 3, '#7ae0ff');
    p.disc(10, 5, 1, '#e8fbff');
  } else p.disc(10, 5, 2, '#3a5060');
}

export const ICONS = {
  sword(p) {
    p.line(3, 12, 12, 3, '#c9d4e6');
    p.line(4, 12, 12, 4, '#8f9bb3');
    p.line(2, 10, 5, 13, '#c9a14a');
    p.px(2, 13, '#6b4a2e');
    p.px(1, 14, '#6b4a2e');
  },
  spear(p) {
    p.line(1, 14, 11, 4, '#8a5a32');
    p.line(11, 4, 14, 1, '#e0e6f0');
    p.px(12, 2, '#e0e6f0');
    p.px(13, 3, '#e0e6f0');
    p.px(10, 2, '#e0b25a');
    p.px(13, 5, '#e0b25a');
  },
  daggers(p) {
    p.line(2, 13, 8, 7, '#d8e8e0');
    p.line(7, 13, 13, 7, '#9fe3c0');
    p.px(2, 11, '#6b4a2e');
    p.px(7, 11, '#6b4a2e');
  },
  hammer(p) {
    p.line(3, 13, 9, 7, '#8a5a32');
    p.rect(8, 2, 6, 5, '#8f9bb3');
    p.rect(8, 2, 6, 1, '#c9d4e6');
    p.px(10, 7, '#ff9d5c');
  },
  bow(p) {
    p.line(4, 2, 9, 4, '#d9a066');
    p.line(9, 4, 11, 8, '#d9a066');
    p.line(11, 8, 9, 12, '#d9a066');
    p.line(9, 12, 4, 14, '#d9a066');
    p.line(4, 2, 4, 14, '#e8e8e8');
  },
  knives(p) {
    for (const dy of [-3, 0, 3]) {
      p.line(3, 8 + dy, 12, 8 + dy * 1.6, '#c0c8d8');
      p.px(2, 8 + dy, '#6b4a2e');
    }
  },
  bomb(p) {
    p.disc(7, 9, 4, '#3a3448');
    p.px(6, 7, '#6a6480');
    p.line(9, 5, 11, 2, '#8a5a32');
    p.px(12, 1, '#ffd166');
    p.px(11, 1, '#ff6a3d');
  },
  flask(p) {
    p.rect(6, 2, 4, 3, '#c9b8a0');
    p.rect(4, 5, 8, 9, '#e04a5a');
    p.rect(4, 5, 8, 2, '#ff8a96');
    p.px(5, 8, '#ffd0d6');
  },
  scroll(p) {
    p.rect(3, 4, 10, 9, '#e8d8b0');
    p.rect(2, 3, 12, 2, '#c9a14a');
    p.rect(2, 12, 12, 2, '#c9a14a');
    p.line(5, 7, 10, 7, '#8a5a32');
    p.line(5, 9, 9, 9, '#8a5a32');
  },
};

// Chữ số pixel 3x5 cho số sát thương
const GLYPHS = {
  0: ['111', '101', '101', '101', '111'],
  1: ['010', '110', '010', '010', '111'],
  2: ['111', '001', '111', '100', '111'],
  3: ['111', '001', '011', '001', '111'],
  4: ['101', '101', '111', '001', '001'],
  5: ['111', '100', '111', '001', '111'],
  6: ['111', '100', '111', '101', '111'],
  7: ['111', '001', '010', '010', '010'],
  8: ['111', '101', '111', '101', '111'],
  9: ['111', '101', '111', '001', '111'],
  '+': ['000', '010', '111', '010', '000'],
  '!': ['010', '010', '010', '000', '010'],
};
export const DIGIT_ORDER = Object.keys(GLYPHS);

function glyphFrames(color) {
  return DIGIT_ORDER.map((ch) => (p) => {
    GLYPHS[ch].forEach((row, y) => [...row].forEach((bit, x) => bit === '1' && p.px(x + 1, y + 1, color)));
  });
}

/** Định nghĩa các dải hình kẻ địch: [rộng, cao, khung]. Dùng chung cho game và ảnh xem trước trong trình biên tập. */
export function enemySheets() {
  const sheets = {};
  const add = (key, fw, fh, frames) => (sheets[key] = [fw, fh, frames]);
  add('shambler', 20, 24, [
    (p) => shambler(p, { bob: 0 }),
    (p) => shambler(p, { bob: 1 }),
    (p) => shambler(p, { leg: -2 }),
    (p) => shambler(p, { leg: 0, bob: 1 }),
    (p) => shambler(p, { leg: 2 }),
    (p) => shambler(p, { leg: 0, bob: 1 }),
    (p) => shambler(p, { arm: 4, lunge: -1 }),
    (p) => shambler(p, { arm: -1, lunge: 3 }),
  ]);
  add('archer', 22, 24, [
    (p) => skeleton(p, {}),
    (p) => skeleton(p, { bob: 1 }),
    (p) => skeleton(p, { leg: -2 }),
    (p) => skeleton(p, { bob: 1 }),
    (p) => skeleton(p, { leg: 2 }),
    (p) => skeleton(p, { bob: 1 }),
    (p) => skeleton(p, { draw: 1 }),
    (p) => skeleton(p, { draw: 0 }),
  ]);
  add('bat', 17, 12, [0, 1, 2, 1].map((wing) => (p) => bat(p, { wing })));
  add('brute', 28, 30, [
    (p) => brute(p, {}),
    (p) => brute(p, { bob: 1 }),
    (p) => brute(p, { leg: -2 }),
    (p) => brute(p, { bob: 1 }),
    (p) => brute(p, { leg: 2 }),
    (p) => brute(p, { bob: 1 }),
    (p) => brute(p, { raise: 3 }),
    (p) => brute(p, { charge: 1, leg: 2 }),
  ]);
  add('warden', 48, 48, [
    (p) => warden(p, {}),
    (p) => warden(p, { bob: 1 }),
    (p) => warden(p, { arms: 6, glow: 1 }),
    (p) => warden(p, { arms: -4, crouch: 3, glow: 1 }),
    (p) => warden(p, { arms: 2, crouch: 1 }),
  ]);
  return sheets;
}

/** Ảnh xem trước (khung đầu) của một kẻ địch, để trình biên tập hiển thị. */
export function enemyPreview(arch) {
  const [fw, fh, frames] = enemySheets()[arch];
  return makeStrip(fw, fh, [frames[0]]);
}

/** Tạo mọi texture tạo bằng code và đăng ký vào Phaser. Trả về dataURL các biểu tượng để giao diện HTML dùng. */
export function buildArt(scene) {
  const add = (key, fw, fh, frames, options) => scene.textures.addSpriteSheet(key, makeStrip(fw, fh, frames, options), { frameWidth: fw, frameHeight: fh });
  for (const [key, [fw, fh, frames]] of Object.entries(enemySheets())) add(key, fw, fh, frames);
  add('arrow', 12, 3, [arrow]);
  add('knife', 9, 3, [knife]);
  add('fireball', 11, 11, [(p) => fireball(p, { f: 0 }), (p) => fireball(p, { f: 1 })]);
  add('bomb', 9, 8, [bomb]);
  add('ash', 7, 7, [(p) => ashOrb(p, { f: 0 }), (p) => ashOrb(p, { f: 1 })], { outline: false });
  add('chest', 20, 17, [(p) => chest(p, {}), (p) => chest(p, { open: 1 })]);
  add('altar', 24, 12, [altar]);
  add('door', 24, 41, [(p) => door(p, {}), (p) => door(p, { open: 1 })]);
  add('shrine', 20, 25, [(p) => shrine(p, {}), (p) => shrine(p, { lit: 1 })]);
  add('digits', 5, 7, glyphFrames('#ffffff'));
  add('digits-red', 5, 7, glyphFrames('#ff6b6b'));
  add('digits-gold', 5, 7, glyphFrames('#ffd166'));
  add('digits-green', 5, 7, glyphFrames('#7dff9a'));

  const iconUrls = {};
  for (const [name, draw] of Object.entries(ICONS)) {
    const canvas = makeStrip(16, 16, [draw]);
    scene.textures.addSpriteSheet(`icon-${name}`, canvas, { frameWidth: 16, frameHeight: 16 });
    iconUrls[name] = canvas.toDataURL();
  }

  // hạt hiệu ứng
  const dot = document.createElement('canvas');
  dot.width = dot.height = 2;
  const dctx = dot.getContext('2d');
  dctx.fillStyle = '#fff';
  dctx.fillRect(0, 0, 2, 2);
  scene.textures.addCanvas('px', dot);
  const soft = document.createElement('canvas');
  soft.width = soft.height = 16;
  const sctx = soft.getContext('2d');
  const grad = sctx.createRadialGradient(8, 8, 0, 8, 8, 8);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  sctx.fillStyle = grad;
  sctx.fillRect(0, 0, 16, 16);
  scene.textures.addCanvas('glow', soft);
  return iconUrls;
}
