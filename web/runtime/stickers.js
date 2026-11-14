// Thư viện hình dán / biểu tượng dùng chung cho game và trình chỉnh sửa: hình vẽ vector (st:*) + biểu tượng emoji (em:*).
// Cùng một hàm vẽ Canvas 2D → hình trong ô xem trước giống hệt hình trong game.

/** Hình vector vẽ sẵn (tô màu được). */
export const STICKER_SHAPES = {
  'st:ring': 'Vòng xung kích', 'st:flash': 'Quầng sáng', 'st:slash': 'Vệt chém', 'st:cross': 'Chém chữ thập', 'st:bolt': 'Tia sét',
  'st:star': 'Ngôi sao', 'st:burst': 'Nổ toé', 'st:puff': 'Đám khói', 'st:heart': 'Trái tim', 'st:snow': 'Bông tuyết', 'st:leaf': 'Chiếc lá',
  'st:rune': 'Vòng phép (ấn chú)', 'st:claw': 'Vết cào 3 vệt', 'st:moon': 'Trăng khuyết', 'st:sun': 'Mặt trời', 'st:flame': 'Ngọn lửa',
  'st:drop': 'Giọt nước', 'st:spiral': 'Xoáy', 'st:wave': 'Sóng nước', 'st:sword': 'Thanh kiếm', 'st:shield': 'Khiên', 'st:skull': 'Đầu lâu',
  'st:eye': 'Con mắt', 'st:wing': 'Đôi cánh', 'st:fist': 'Nắm đấm', 'st:diamond': 'Pha lê', 'st:hex': 'Lá chắn lục giác', 'st:arrowup': 'Mũi tên lên',
  'st:target': 'Hồng tâm', 'st:crack': 'Vết nứt đất', 'st:petal': 'Hoa', 'st:chevron': 'Vệt tốc độ',
};
/** Biểu tượng emoji (không tô màu - giữ màu gốc). */
export const EMOJI = [
  '🔥', '💧', '⚡', '❄', '🌪', '🌊', '🌙', '☀', '⭐', '✨', '💫', '☄', '🌋', '🌈', '🌀', '💥', '💨', '🌿', '🍃', '🌸', '🍄', '🌵', '🪨', '💎',
  '🗡', '⚔', '🏹', '🪓', '🔨', '🛡', '🪄', '🔮', '📿', '🧪', '💣', '🧨', '🎯', '🪃', '⛓', '🔱', '🗝', '📜', '🔔', '🥁',
  '💀', '👻', '👹', '👺', '🐉', '🐍', '🦂', '🕷', '🕸', '🦇', '🐺', '🦅', '🐻', '🦈', '🐙', '🦴', '🧟', '🧛', '🧙', '🥷', '🤖', '👽',
  '👊', '✊', '🦶', '👁', '🧠', '🫀', '🩸', '❤', '💚', '💙', '💜', '🖤', '💛', '🤍', '💔', '🕯', '⚱', '🎃', '🍀', '🌹', '🪶', '🧿',
];
export const emojiKey = (e) => `em-${[...e].map((ch) => ch.codePointAt(0).toString(16)).join('-')}`;

/** Vẽ hình dán (st:* / em:* / hình đạn có sẵn) lên canvas 2D, tâm (cx, cy), bán kính r. */
export function drawSticker(g, key, cx, cy, r, color = '#ffffff') {
  g.save();
  g.translate(cx, cy);
  g.fillStyle = g.strokeStyle = color;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  const star = (r1, r2, n = 5) => {
    g.beginPath();
    for (let i = 0; i < n * 2; i++) {
      const rr = i % 2 ? r2 : r1;
      const a = -Math.PI / 2 + (i * Math.PI) / n;
      g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    g.closePath();
    g.fill();
  };
  const poly = (pts) => { g.beginPath(); pts.forEach(([x, y]) => g.lineTo(x * r, y * r)); g.closePath(); g.fill(); };
  const circ = (x, y, rr, fill = true) => { g.beginPath(); g.arc(x * r, y * r, rr * r, 0, Math.PI * 2); fill ? g.fill() : g.stroke(); };
  if (String(key).startsWith('em:')) {
    g.font = `${Math.round(r * 1.7)}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(key.slice(3), 0, r * 0.08);
    g.restore();
    return;
  }
  switch (key) {
    case 'st:ring': g.lineWidth = r * 0.18; circ(0, 0, 0.85, false); g.globalAlpha = 0.5; g.lineWidth = r * 0.07; circ(0, 0, 0.6, false); break;
    case 'st:flash': { const gr = g.createRadialGradient(0, 0, 0, 0, 0, r); gr.addColorStop(0, color); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; circ(0, 0, 1); break; }
    case 'st:slash': g.lineWidth = r * 0.22; g.beginPath(); g.arc(-r * 0.5, r * 0.5, r * 1.2, -1.35, -0.1); g.stroke(); break;
    case 'st:cross': g.lineWidth = r * 0.18; g.beginPath(); g.moveTo(-r * 0.7, -r * 0.7); g.lineTo(r * 0.7, r * 0.7); g.moveTo(r * 0.7, -r * 0.7); g.lineTo(-r * 0.7, r * 0.7); g.stroke(); break;
    case 'st:bolt': poly([[0.15, -1], [-0.35, 0.05], [0.05, 0.05], [-0.2, 1], [0.4, -0.2], [0.05, -0.2], [0.35, -1]]); break;
    case 'st:star': star(r * 0.95, r * 0.38); break;
    case 'st:burst': star(r * 0.95, r * 0.45, 9); break;
    case 'st:puff': g.globalAlpha = 0.85; [[-0.25, 0.12, 0.55], [0.25, -0.12, 0.55], [0.12, 0.38, 0.5]].forEach(([x, y, rr]) => circ(x, y, rr)); break;
    case 'st:heart': circ(-0.32, -0.2, 0.42); circ(0.32, -0.2, 0.42); poly([[-0.75, 0], [0.75, 0], [0, 0.85]]); break;
    case 'st:snow': g.lineWidth = r * 0.12; for (let i = 0; i < 3; i++) { const a = (i * Math.PI) / 3; g.beginPath(); g.moveTo(-Math.cos(a) * r * 0.9, -Math.sin(a) * r * 0.9); g.lineTo(Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.9); g.stroke(); } break;
    case 'st:leaf': g.beginPath(); g.ellipse(0, 0, r * 0.4, r * 0.85, 0, 0, 7); g.fill(); break;
    case 'st:rune': g.lineWidth = r * 0.12; circ(0, 0, 0.88, false); circ(0, 0, 0.56, false); for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3; g.beginPath(); g.moveTo(Math.cos(a) * r * 0.56, Math.sin(a) * r * 0.56); g.lineTo(Math.cos(a) * r * 0.88, Math.sin(a) * r * 0.88); g.stroke(); } break;
    case 'st:claw': g.lineWidth = r * 0.14; for (let i = -1; i <= 1; i++) { g.beginPath(); g.moveTo(-r * 0.6 + i * r * 0.32, -r * 0.8); g.quadraticCurveTo(i * r * 0.32 + r * 0.1, 0, r * 0.4 + i * r * 0.32, r * 0.85); g.stroke(); } break;
    case 'st:moon': g.beginPath(); g.arc(0, 0, r * 0.85, 0, Math.PI * 2); g.arc(r * 0.35, -r * 0.2, r * 0.7, 0, Math.PI * 2, true); g.fill('evenodd'); break;
    case 'st:sun': circ(0, 0, 0.45); g.lineWidth = r * 0.12; for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4; g.beginPath(); g.moveTo(Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62); g.lineTo(Math.cos(a) * r * 0.95, Math.sin(a) * r * 0.95); g.stroke(); } break;
    case 'st:flame': g.beginPath(); g.moveTo(0, -r); g.bezierCurveTo(r * 0.7, -r * 0.3, r * 0.75, r * 0.3, r * 0.5, r * 0.65); g.quadraticCurveTo(0, r * 1.05, -r * 0.5, r * 0.65); g.bezierCurveTo(-r * 0.75, r * 0.2, -r * 0.3, -r * 0.1, 0, -r); g.fill(); g.globalAlpha = 0.45; g.fillStyle = '#ffffff'; g.beginPath(); g.ellipse(0, r * 0.4, r * 0.22, r * 0.35, 0, 0, 7); g.fill(); break;
    case 'st:drop': g.beginPath(); g.moveTo(0, -r * 0.95); g.bezierCurveTo(r * 0.6, -r * 0.2, r * 0.7, r * 0.2, r * 0.6, r * 0.4); g.arc(0, r * 0.35, r * 0.6, 0.1, Math.PI - 0.1); g.bezierCurveTo(-r * 0.7, r * 0.2, -r * 0.6, -r * 0.2, 0, -r * 0.95); g.fill(); break;
    case 'st:spiral': g.lineWidth = r * 0.13; g.beginPath(); for (let t = 0; t < 14; t += 0.2) { const rr = (t / 14) * r * 0.92; g.lineTo(Math.cos(t) * rr, Math.sin(t) * rr); } g.stroke(); break;
    case 'st:wave': g.lineWidth = r * 0.16; for (const oy of [-0.35, 0.2]) { g.beginPath(); for (let x = -0.95; x <= 0.95; x += 0.05) g.lineTo(x * r, (oy + Math.sin(x * 6) * 0.15) * r); g.stroke(); } break;
    case 'st:sword': poly([[0, -1], [0.12, -0.85], [0.12, 0.35], [-0.12, 0.35], [-0.12, -0.85]]); poly([[-0.42, 0.35], [0.42, 0.35], [0.42, 0.47], [-0.42, 0.47]]); poly([[-0.07, 0.47], [0.07, 0.47], [0.07, 0.85], [-0.07, 0.85]]); circ(0, 0.92, 0.1); break;
    case 'st:shield': g.beginPath(); g.moveTo(0, -r * 0.9); g.lineTo(r * 0.75, -r * 0.6); g.quadraticCurveTo(r * 0.75, r * 0.5, 0, r * 0.95); g.quadraticCurveTo(-r * 0.75, r * 0.5, -r * 0.75, -r * 0.6); g.closePath(); g.fill(); break;
    case 'st:skull': circ(0, -0.15, 0.7); poly([[-0.4, 0.3], [0.4, 0.3], [0.32, 0.8], [-0.32, 0.8]]); g.fillStyle = '#000000'; g.globalAlpha = 0.75; circ(-0.27, -0.12, 0.2); circ(0.27, -0.12, 0.2); poly([[0, 0.12], [0.1, 0.32], [-0.1, 0.32]]); break;
    case 'st:eye': g.beginPath(); g.moveTo(-r * 0.95, 0); g.quadraticCurveTo(0, -r * 0.9, r * 0.95, 0); g.quadraticCurveTo(0, r * 0.9, -r * 0.95, 0); g.fill(); g.fillStyle = '#000000'; g.globalAlpha = 0.7; circ(0, 0, 0.32); g.globalAlpha = 1; g.fillStyle = '#ffffff'; circ(0.1, -0.1, 0.1); break;
    case 'st:wing': for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * r * 0.1, 0); g.quadraticCurveTo(s * r * 0.9, -r * 0.9, s * r, -r * 0.2); g.quadraticCurveTo(s * r * 0.7, r * 0.1, s * r * 0.8, r * 0.3); g.quadraticCurveTo(s * r * 0.4, r * 0.2, s * r * 0.1, r * 0.25); g.closePath(); g.fill(); } break;
    case 'st:fist': g.beginPath(); g.roundRect(-r * 0.6, -r * 0.45, r * 1.2, r * 0.95, r * 0.25); g.fill(); g.fillStyle = '#000000'; g.globalAlpha = 0.35; for (let i = 1; i < 4; i++) g.fillRect(-r * 0.6 + i * r * 0.3 - r * 0.02, -r * 0.45, r * 0.04, r * 0.4); g.globalAlpha = 1; g.fillStyle = color; g.fillRect(-r * 0.35, r * 0.5, r * 0.7, r * 0.4); break;
    case 'st:diamond': poly([[0, -1], [0.6, -0.25], [0, 1], [-0.6, -0.25]]); g.globalAlpha = 0.5; g.fillStyle = '#ffffff'; poly([[0, -1], [0.2, -0.25], [0, 0.6], [-0.2, -0.25]]); break;
    case 'st:hex': g.lineWidth = r * 0.12; g.beginPath(); for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3 + Math.PI / 6; g.lineTo(Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.9); } g.closePath(); g.stroke(); g.globalAlpha = 0.25; g.fill(); break;
    case 'st:arrowup': poly([[0, -1], [0.7, -0.15], [0.25, -0.15], [0.25, 0.9], [-0.25, 0.9], [-0.25, -0.15], [-0.7, -0.15]]); break;
    case 'st:target': g.lineWidth = r * 0.1; circ(0, 0, 0.85, false); circ(0, 0, 0.5, false); circ(0, 0, 0.16); g.beginPath(); g.moveTo(-r, 0); g.lineTo(-r * 0.6, 0); g.moveTo(r, 0); g.lineTo(r * 0.6, 0); g.moveTo(0, -r); g.lineTo(0, -r * 0.6); g.moveTo(0, r); g.lineTo(0, r * 0.6); g.stroke(); break;
    case 'st:crack': g.lineWidth = r * 0.1; g.beginPath(); g.moveTo(-r * 0.9, r * 0.1); g.lineTo(-r * 0.4, -r * 0.1); g.lineTo(-r * 0.1, r * 0.25); g.lineTo(r * 0.3, -r * 0.05); g.lineTo(r * 0.9, r * 0.15); g.moveTo(-r * 0.1, r * 0.25); g.lineTo(0, r * 0.7); g.moveTo(r * 0.3, -r * 0.05); g.lineTo(r * 0.45, -r * 0.6); g.stroke(); break;
    case 'st:petal': for (let i = 0; i < 5; i++) { g.save(); g.rotate((i * Math.PI * 2) / 5); g.beginPath(); g.ellipse(0, -r * 0.5, r * 0.25, r * 0.45, 0, 0, 7); g.fill(); g.restore(); } g.fillStyle = '#ffe27a'; circ(0, 0, 0.2); break;
    case 'st:chevron': g.lineWidth = r * 0.16; for (const ox of [-0.5, 0, 0.5]) { g.beginPath(); g.moveTo((ox - 0.25) * r, -r * 0.5); g.lineTo((ox + 0.15) * r, 0); g.lineTo((ox - 0.25) * r, r * 0.5); g.stroke(); } break;
    // hình đạn có sẵn
    case 'fireball': { const gr = g.createRadialGradient(0, 0, 0, 0, 0, r); gr.addColorStop(0, '#fff3b0'); gr.addColorStop(0.4, '#ff9a3d'); gr.addColorStop(1, 'rgba(255,60,20,0)'); g.fillStyle = gr; circ(0, 0, 1); break; }
    case 'orb': { const gr = g.createRadialGradient(0, 0, 0, 0, 0, r); gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.35, color); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; circ(0, 0, 1); break; }
    case 'arrow': g.strokeStyle = '#c8a26a'; g.lineWidth = r * 0.12; g.beginPath(); g.moveTo(-r * 0.8, 0); g.lineTo(r * 0.6, 0); g.stroke(); g.fillStyle = '#e0e0e0'; poly([[0.9, 0], [0.5, -0.22], [0.5, 0.22]]); break;
    case 'knife': g.fillStyle = '#d8dde8'; poly([[0.85, 0], [-0.2, -0.16], [-0.2, 0.16]]); g.fillStyle = '#6b4a2a'; g.fillRect(-r * 0.6, -r * 0.1, r * 0.4, r * 0.2); break;
    case 'bomb': g.fillStyle = '#2a2236'; circ(0, 0.1, 0.6); g.strokeStyle = '#ffb060'; g.lineWidth = r * 0.1; g.beginPath(); g.moveTo(r * 0.2, -r * 0.4); g.lineTo(r * 0.45, -r * 0.8); g.stroke(); break;
    default: g.globalAlpha = 0.5; circ(0, 0, 0.6);
  }
  g.restore();
}

/** Ảnh (data URL) của biểu tượng em:* / st:* - dùng cho thanh kỹ năng trong game. */
const urlCache = new Map();
export function stickerURL(key, size = 32, color = '#ffffff') {
  const k = `${key}|${size}|${color}`;
  if (urlCache.has(k)) return urlCache.get(k);
  const c = document.createElement('canvas');
  c.width = c.height = size;
  drawSticker(c.getContext('2d'), key, size / 2, size / 2, size * 0.44, color);
  const url = c.toDataURL();
  urlCache.set(k, url);
  return url;
}
