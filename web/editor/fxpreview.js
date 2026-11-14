// Xem trước bằng hình cho Xưởng kỹ năng: hình dán (st:*), hình đạn, hình tự vẽ, hiệu ứng hạt chuyển động thật,
// và ô chọn dạng lưới ảnh (thay cho danh sách chữ) - "thấy hoạt ảnh thay vì chọn mù".
import { animCanvas, assetInfo } from './assets.js';
import { h } from './ui.js';
import { FX_PRESETS } from '../runtime/abilities.js';
import { drawSticker } from '../runtime/stickers.js';

const rgb = (hex) => {
  const n = parseInt(String(hex ?? '#ffffff').replace('#', ''), 16) || 0xffffff;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

/** Ô ảnh xem trước của một hình (hình dán, hình đạn, hình tự vẽ / thư viện). */
export function spriteThumb(project, value, size = 40, color = '#ffffff') {
  const info = assetInfo(project, value);
  if (info) {
    const c = animCanvas(info, size);
    c.classList.add('fx-thumb');
    return c;
  }
  const c = h('canvas', { width: size, height: size, class: 'fx-thumb' });
  drawSticker(c.getContext('2d'), value, size / 2, size / 2, size * 0.42, color === '#000000' ? '#ffffff' : color);
  return c;
}

/** Cấu hình hạt (5 kiểu gốc của game + kiểu dựng sẵn). */
const BUILTIN_FX = {
  magic: { colors: ['#7ae0ff', '#e8fbff'], speed: [20, 70], life: 500, gravity: -60, size: [1.2, 0], glow: true },
  embers: { colors: ['#ff8a3d', '#ffd166', '#ff5a2d'], speed: [30, 160], life: 700, gravity: -40, size: [1.4, 0], glow: true },
  sparks: { colors: ['#ffffff', '#ffe08a'], speed: [60, 180], life: 260, gravity: 300, size: [1, 0] },
  dust: { colors: ['#9a8fb0'], speed: [5, 40], angle: [200, 340], life: 300, size: [1.2, 0], fade: true },
  blood: { colors: ['#8a1c2b', '#c43c3c'], speed: [40, 140], life: 420, gravity: 500, size: [1, 0.3] },
};
const fxCfg = (kind) => BUILTIN_FX[kind] ?? FX_PRESETS[kind]?.[1] ?? BUILTIN_FX.magic;
const SHAPE = { 'fx-star': 'st:star', 'fx-snow': 'st:snow', 'fx-leaf': 'st:leaf', 'fx-bubble': 'bubble', 'fx-heart': 'st:heart', 'fx-spark': 'st:star', 'fx-puff': 'st:flash' };

/** Ô hạt chuyển động thật (mô phỏng giống trong game), tự dừng khi bị gỡ khỏi trang. */
export function fxPreview(kind, size = 56) {
  const c = h('canvas', { width: size, height: size, class: 'fx-thumb fx-live' });
  const g = c.getContext('2d');
  const cfg = fxCfg(kind);
  const parts = [];
  let last = performance.now();
  let acc = 0;
  const pair = (v, d) => (Array.isArray(v) ? v : v == null ? d : [v, v]);
  const [s0, s1] = pair(cfg.speed, [30, 120]);
  const [a0, a1] = pair(cfg.angle, [0, 360]);
  const [z0, z1] = pair(cfg.size, [1.2, 0]);
  const k = size / 80;
  const spawn = () => {
    const a = ((a0 + Math.random() * (a1 - a0)) * Math.PI) / 180;
    const sp = (s0 + Math.random() * (s1 - s0)) * k;
    parts.push({ x: size / 2, y: size / 2, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, t: 0, life: (cfg.life ?? 500) / 1000, col: cfg.colors[Math.floor(Math.random() * cfg.colors.length)] });
  };
  const tick = (now) => {
    if (!c.isConnected) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    acc += dt;
    while (acc > 0.035) { acc -= 0.035; spawn(); }
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = '#120d1b';
    g.fillRect(0, 0, size, size);
    if (cfg.glow) g.globalCompositeOperation = 'lighter';
    for (const p of parts) {
      p.t += dt;
      p.vy += (cfg.gravity ?? 0) * k * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const f = p.t / p.life;
      if (f >= 1) continue;
      const z = (z0 + (z1 - z0) * f) * 2.6 * k + 0.6;
      g.globalAlpha = cfg.fade === false ? 1 : 1 - f * 0.8;
      const shape = SHAPE[cfg.texture];
      if (shape === 'bubble') {
        g.strokeStyle = p.col;
        g.lineWidth = 1;
        g.beginPath();
        g.arc(p.x, p.y, z * 1.4, 0, 7);
        g.stroke();
      } else if (shape) drawSticker(g, shape, p.x, p.y, z * 1.6, p.col);
      else {
        g.fillStyle = p.col;
        g.fillRect(p.x - z / 2, p.y - z / 2, z, z);
      }
    }
    for (let i = parts.length - 1; i >= 0; i--) if (parts[i].t >= parts[i].life) parts.splice(i, 1);
    g.globalAlpha = 1;
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  return c;
}

/**
 * Ô chọn dạng lưới ảnh: hiện hình đang chọn; bấm mở bảng các lựa chọn có xem trước (hình / hạt chuyển động).
 * items: [{ value, label, preview: () => phần tử }], onPick(value).
 */
export function visualPicker({ value, items, onPick, title = 'Chọn', attrs = {} }) {
  const cur = items.find((x) => x.value === value) ?? items[0];
  const pop = h('div', { class: 'vp-pop', hidden: true });
  const btn = h('button', { type: 'button', class: 'vp-btn', title, ...attrs },
    cur ? cur.preview() : h('span', {}, '?'), h('span', { class: 'vp-label' }, cur?.label ?? '(chưa chọn)'), h('span', { class: 'muted' }, '▾'));
  const wrap = h('span', { class: 'vp' }, btn, pop);
  const close = (e) => {
    if (!wrap.contains(e.target)) {
      pop.hidden = true;
      document.removeEventListener('pointerdown', close, true);
    }
  };
  btn.addEventListener('click', () => {
    pop.hidden = !pop.hidden;
    if (pop.hidden) return;
    pop.replaceChildren(...items.map((it) => h('button', { type: 'button', class: `vp-item${it.value === value ? ' active' : ''}`, title: it.label, 'data-vp-value': it.value, onclick: () => { pop.hidden = true; onPick(it.value); } }, it.preview(), h('small', {}, it.label))));
    document.addEventListener('pointerdown', close, true);
  });
  return wrap;
}

/** Bảng màu nhanh + ô chọn màu tự do. */
export const SWATCHES = ['#ffffff', '#ff4a4a', '#ff8a3d', '#ffd166', '#7dff6a', '#5ad1a0', '#7ae0ff', '#4a8dff', '#b07aff', '#ff7ad9', '#2a1640', '#000000'];
export function colorPicker(value, onPick, { allowEmpty = false } = {}) {
  const input = h('input', { type: 'color', value: value || '#ffffff', title: 'Màu tự chọn' });
  input.addEventListener('change', () => onPick(input.value));
  return h('span', { class: 'cp' },
    allowEmpty ? h('button', { type: 'button', class: `cp-sw none${!value ? ' active' : ''}`, title: 'Giữ màu gốc', onclick: () => onPick('') }, '∅') : null,
    ...SWATCHES.map((c) => h('button', { type: 'button', class: `cp-sw${value?.toLowerCase() === c ? ' active' : ''}`, style: `background:${c}`, title: c, onclick: () => onPick(c) })),
    input);
}

/** Hình nhân nhỏ diễn lại động tác (lặp 1.2 giây) - xem trước động tác thay vì đọc tên. */
export function posePreview(kind, size = 44, color = '#ffd166') {
  const c = h('canvas', { width: size, height: size, class: 'fx-thumb fx-live' });
  const g = c.getContext('2d');
  const t0 = performance.now();
  const tick = (now) => {
    if (!c.isConnected) return;
    const t = ((now - t0) / 1200) % 1;
    const e = Math.sin(t * Math.PI); // 0 → 1 → 0
    let ang = 0, sx = 1, sy = 1, dx = 0, dy = 0, alpha = 1, tint = null, ghosts = 0;
    switch (kind) {
      case 'attack': ang = e * 0.45; break;
      case 'heavy': ang = t < 0.4 ? -t * 1.2 : (1 - t) * 1.6; sy = 1 + e * 0.1; break;
      case 'stab': dx = e * 8; sx = 1 + e * 0.2; sy = 1 - e * 0.1; break;
      case 'cast': sy = 1 + e * 0.18; sx = 1 - e * 0.1; dy = -e * 2; tint = e > 0.6 ? '#bfe6ff' : null; break;
      case 'guard': sx = 1 + e * 0.15; sy = 1 - e * 0.12; tint = t < 0.15 ? '#bfe6ff' : null; break;
      case 'spin': ang = t * Math.PI * 2; break;
      case 'flip': ang = -t * Math.PI * 2; dy = -e * 10; break;
      case 'hop': dy = -e * 8; break;
      case 'lunge': dx = e * 9; ang = e * 0.2; break;
      case 'recoil': dx = -e * 8; ang = -e * 0.2; break;
      case 'stomp': if (t < 0.4) { sy = 1 + t; sx = 1 - t * 0.4; } else if (t < 0.55) { sy = 0.6; sx = 1.4; } else { sy = 1; sx = 1; } break;
      case 'crouch': sy = 1 - e * 0.25; break;
      case 'squash': sx = 1 + e * 0.35; sy = 1 - e * 0.35; break;
      case 'stretch': sx = 1 - e * 0.25; sy = 1 + e * 0.35; break;
      case 'grow': sx = sy = 1 + e * 0.3; break;
      case 'shrink': sx = sy = 1 - e * 0.4; break;
      case 'tremble': ang = Math.sin(t * 60) * 0.12; break;
      case 'wobble': sx = 1 + Math.sin(t * 25) * 0.15 * (1 - t); break;
      case 'flash': tint = t < 0.15 ? '#ffffff' : null; break;
      case 'glow': tint = Math.floor(t * 8) % 2 ? color : null; break;
      case 'ghost': dx = Math.sin(t * Math.PI * 2) * 8; ghosts = 3; break;
      case 'vanish': alpha = t > 0.3 && t < 0.7 ? 0.08 : 1; break;
      case 'custom': tint = '#b07aff'; break;
      default: break;
    }
    g.clearRect(0, 0, size, size);
    g.fillStyle = '#120d1b';
    g.fillRect(0, 0, size, size);
    g.fillStyle = 'rgba(255,255,255,0.08)';
    g.fillRect(0, size * 0.86, size, 1);
    const fig = (ox, a) => {
      g.save();
      g.globalAlpha = a;
      g.translate(size / 2 + ox, size * 0.86 + dy);
      g.scale(sx, sy);
      g.translate(0, -size * 0.28);
      g.rotate(ang);
      g.fillStyle = tint ?? '#c8b8ff';
      g.fillRect(-size * 0.11, -size * 0.12, size * 0.22, size * 0.36); // thân
      g.beginPath(); g.arc(0, -size * 0.2, size * 0.1, 0, 7); g.fill(); // đầu
      g.fillStyle = tint ?? '#ffb36b';
      g.fillRect(size * 0.1, -size * 0.06, size * 0.22, size * 0.06); // tay cầm kiếm
      g.restore();
    };
    for (let i = ghosts; i > 0; i--) fig(dx - i * 4 * Math.cos(t * Math.PI * 2), 0.18 * alpha);
    fig(dx, alpha);
    if (kind === 'custom') { g.fillStyle = '#fff'; g.font = `${Math.round(size * 0.3)}px sans-serif`; g.fillText('✏', size * 0.62, size * 0.32); }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  return c;
}
