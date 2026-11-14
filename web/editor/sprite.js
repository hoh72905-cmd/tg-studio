// Tab "🎨 Xưởng nhân vật": vẽ pixel nhiều khung hoạt ảnh + ghép phụ kiện (Kenney Roguelike Characters, CC0).
// Hình lưu thành tài nguyên của dự án (dải khung PNG) nên dùng ngay cho nhân vật chính / kẻ địch và đi theo khi xuất game.
import { PARTS, PARTS_IMAGE, PART_ORDER } from '../runtime/parts.js';
import { animCanvas, assetInfo, syncPartAssets } from './assets.js';
import { aiPixel } from './ai-gen.js';
import { aiReady } from './ai.js';
import { bound, card, field, h, row, slotsOk } from './ui.js';

// Bảng màu Endesga 32 (dùng tự do) + trong suốt
const PALETTE = ['#be4a2f', '#d77643', '#ead4aa', '#e4a672', '#b86f50', '#733e39', '#3e2731', '#a22633', '#e43b44', '#f77622', '#feae34', '#fee761', '#63c74d', '#3e8948', '#265c42', '#193c3e', '#124e89', '#0099db', '#2ce8f5', '#ffffff', '#c0cbdc', '#8b9bb4', '#5a6988', '#3a4466', '#262b44', '#181425', '#ff0044', '#68386c', '#b55088', '#f6757a', '#e8b796', '#c28569'];
const SIZES = [16, 24, 32, 48, 64, 96, 128];
const TOOLS = [
  ['pen', '✏', 'Bút (B)', 'b'],
  ['eraser', '⌫', 'Tẩy (E)', 'e'],
  ['fill', '🪣', 'Đổ màu (G)', 'g'],
  ['picker', '💧', 'Hút màu (I)', 'i'],
  ['line', '╱', 'Đường thẳng (L)', 'l'],
  ['rect', '▭', 'Hình chữ nhật (R)', 'r'],
  ['shade', '☀', 'Tô sáng (chuột trái) / tô tối (chuột phải) để đánh bóng (S)', 's'],
  ['replace', '🔁', 'Thay mọi điểm cùng màu bằng màu đang chọn (H)', 'h'],
];
const ZOOMS = { 0: 'Vừa khung', 4: '×4', 8: '×8', 12: '×12', 16: '×16', 24: '×24' };
const uid = () => `a${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
const partsImage = new Image();
partsImage.src = PARTS_IMAGE;

const hexToRgba = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 255];
};
const rgbaToHex = (r, g, b) => `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;

/** Trạng thái tài liệu đang vẽ (giữ khi chuyển tab). */
let doc = null;
/** Hình nhân vật đang làm dở khi chuyển sang vẽ phụ kiện. */
let prevDoc = null;
/** Phụ kiện người dùng tự vẽ: project.parts = { id: { name, slot, src } }; công thức ghép dùng "custom:<id>". */
let customParts = {};
const customImgs = new Map();
function customImg(id) {
  const part = customParts[id];
  if (!part) return null;
  let im = customImgs.get(id);
  if (!im || im.srcKey !== part.src) {
    im = new Image();
    im.srcKey = part.src;
    im.src = part.src;
    customImgs.set(id, im);
  }
  return im;
}
/** Ảnh 16×16 của một phụ kiện (Kenney [cột, hàng] hoặc "custom:<id>"). */
function partImageData(cell) {
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 16;
  const cx = c.getContext('2d');
  if (typeof cell === 'string') {
    const im = customImg(cell.replace(/^custom:/, ''));
    if (im?.complete && im.width) cx.drawImage(im, 0, 0, 16, 16);
  } else if (cell) cx.drawImage(partsImage, cell[0] * 17, cell[1] * 17, 16, 16, 0, 0, 16, 16);
  return cx.getImageData(0, 0, 16, 16);
}
const frameURL = (f) => {
  const c = document.createElement('canvas');
  c.width = f.width;
  c.height = f.height;
  c.getContext('2d').putImageData(f, 0, 0);
  return c.toDataURL('image/png');
};
/** Đặt hình vào khung w×h (giữa - dưới, cắt phần thừa). */
function fitTo(img, w, hh) {
  if (img.width === w && img.height === hh) return img;
  const out = new ImageData(w, hh);
  const ox = Math.floor((w - img.width) / 2);
  const oy = hh - img.height;
  for (let y = 0; y < img.height; y++) for (let x = 0; x < img.width; x++) {
    const tx = x + ox;
    const ty = y + oy;
    if (tx >= 0 && ty >= 0 && tx < w && ty < hh) out.data.set(img.data.subarray((y * img.width + x) * 4, (y * img.width + x) * 4 + 4), (ty * w + tx) * 4);
  }
  return out;
}
const AI_TEMPLATES = [
  ['🧍 Nhân vật', 'character', 'Nhân vật [nghề nghiệp] mặc [trang phục] màu [màu], tóc [kiểu tóc], cầm [vũ khí]'],
  ['👹 Quái vật', 'monster', 'Quái vật [loài vật] màu [màu], có [đặc điểm nổi bật], trông [hung dữ / dễ thương]'],
  ['🎩 Phụ kiện', 'part', '[Mũ / kiếm / khiên / áo giáp] bằng [chất liệu] màu [màu], có [hoa văn]'],
  ['🌳 Đồ vật', 'object', '[Cây / đuốc / rương / cột đá] cho bối cảnh [rừng / hầm ngục / thành phố], màu [màu]'],
  ['✨ Sửa hình đang vẽ', 'edit', 'Thêm [mũ / áo choàng / vũ khí] màu [màu] cho nhân vật, giữ nguyên phần còn lại'],
  ['🚶 Khung hoạt ảnh tiếp theo', 'frame', 'Khung tiếp theo: nhân vật [bước chân trái lên / giơ kiếm chém / nhảy lên], giữ nguyên màu và kích thước'],
];
const aiState = { prompt: '', kind: 'character', size: 16, where: 'new', busy: false, msg: '' };

function newDoc(w = 16, hgt = 16, name = 'Nhân vật mới') {
  return { id: null, name, w, h: hgt, frames: [new ImageData(w, hgt)], frame: 0, fps: 6, undo: [], redo: [], recipe: null };
}

/** Mở một hình đã có trong dự án để sửa (cắt dải khung thành từng khung). */
async function docFromAsset(id, a) {
  const img = new Image();
  img.src = a.src;
  await img.decode();
  const c = document.createElement('canvas');
  c.width = img.width;
  c.height = img.height;
  const ctx = c.getContext('2d');
  ctx.drawImage(img, 0, 0);
  const cols = Math.max(1, Math.floor(img.width / a.frameW));
  const frames = [];
  for (let i = 0; i < Math.max(1, a.frames); i++) {
    const fi = (a.start | 0) + i;
    frames.push(ctx.getImageData((fi % cols) * a.frameW, Math.floor(fi / cols) * a.frameH, a.frameW, a.frameH));
  }
  return { id, name: a.name, w: a.frameW, h: a.frameH, frames, frame: 0, fps: a.fps || 6, undo: [], redo: [], recipe: a.recipe ?? null };
}

/** Ghép dải khung thành PNG data URL. */
function stripDataURL(d) {
  const c = document.createElement('canvas');
  c.width = d.w * d.frames.length;
  c.height = d.h;
  const ctx = c.getContext('2d');
  d.frames.forEach((f, i) => ctx.putImageData(f, i * d.w, 0));
  return c.toDataURL('image/png');
}

/** Ghép phụ kiện theo công thức thành một khung (cỡ khung bất kỳ, nhân vật 16x16 ở giữa dưới). */
export function composeRecipe(recipe, w, hgt) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = hgt;
  const ctx = c.getContext('2d');
  const ox = Math.floor((w - 16) / 2);
  const oy = hgt - 16;
  for (const key of PART_ORDER) {
    const cell = recipe[key];
    if (!cell) continue;
    if (typeof cell === 'string') {
      const im = customImg(cell.replace(/^custom:/, ''));
      if (im?.complete && im.width) ctx.drawImage(im, 0, 0, 16, 16, ox, oy, 16, 16);
      continue;
    }
    ctx.drawImage(partsImage, cell[0] * 17, cell[1] * 17, 16, 16, ox, oy, 16, 16);
  }
  return ctx.getImageData(0, 0, w, hgt);
}

export function randomRecipe(rng = Math.random) {
  const pick = (k, chance = 1) => (rng() < chance ? PARTS[k].items[Math.floor(rng() * PARTS[k].items.length)] : null);
  return { body: pick('body'), legs: pick('legs'), feet: pick('feet'), torso: pick('torso'), beard: pick('beard', 0.25), hair: pick('hair', 0.85), hat: pick('hat', 0.4), shield: pick('shield', 0.35), weapon: pick('weapon', 0.7) };
}

/** Mở một nhân vật ghép sẵn (từ tab Thư viện) trong Xưởng nhân vật: 2 khung đi bộ, chưa lưu. */
export function openRecipeInStudio(recipe, name = 'Nhân vật ghép') {
  doc = newDoc(16, 16, name);
  doc.recipe = structuredClone(recipe);
  const base = composeRecipe(doc.recipe, 16, 16);
  const up = new ImageData(16, 16);
  for (let y = 1; y < 16; y++) up.data.set(base.data.subarray(y * 64, (y + 1) * 64), (y - 1) * 64);
  doc.frames = [base, up];
  doc.dirty = true;
}

/** Mở một hình (của dự án hoặc thư viện) trong Xưởng nhân vật để sửa tay. Hình thư viện được sửa thành bản sao. */
export async function openAssetInStudio(project, id) {
  const a = assetInfo(project, id);
  if (!a) return false;
  customParts = project.parts ?? {};
  prevDoc = null;
  doc = await docFromAsset(id, a);
  if (String(id).startsWith('lib:')) Object.assign(doc, { id: null, name: `${a.name} (bản sửa)`, dirty: true });
  return true;
}

/** Mở các khung hình bất kỳ (ví dụ AI vẽ) trong Xưởng nhân vật, chưa lưu. */
export function openFramesInStudio(frames, name = 'Nhân vật AI', recipe = null) {
  doc = newDoc(frames[0].width, frames[0].height, name);
  doc.frames = frames.map((f) => new ImageData(new Uint8ClampedArray(f.data), f.width, f.height));
  doc.recipe = recipe;
  doc.dirty = true;
}

export function spritePanel(host, project, changed, { onAssign } = {}) {
  doc ??= newDoc();
  customParts = project.parts ?? {};
  let tool = 'pen';
  let color = '#e43b44';
  let mirror = false;
  let onion = true;
  let grid = true;
  let partTab = 'torso';
  let brush = 1;
  let zoomLevel = 0;
  const zoom = () => Math.max(6, Math.floor(Math.min(560, window.innerHeight - 280) / Math.max(doc.w, doc.h)));

  const canvas = h('canvas', { class: 'px-canvas', tabindex: 0 });
  const preview = h('div', { class: 'px-preview' });
  const frameStrip = h('div', { class: 'px-frames' });
  const swatch = h('input', { type: 'color', value: color, title: 'Màu tuỳ chọn' });
  const status = h('span', { class: 'muted small' });
  const ctx = canvas.getContext('2d');

  // ---------------------------------------------------------------- vẽ khung lên canvas
  function paint() {
    const z = zoom();
    canvas.width = doc.w * z;
    canvas.height = doc.h * z;
    canvas.classList.toggle('zoomed', zoomLevel > 0);
    canvas.style.width = zoomLevel > 0 ? `${doc.w * zoomLevel}px` : '';
    ctx.imageSmoothingEnabled = false;
    for (let y = 0; y < doc.h; y++) for (let x = 0; x < doc.w; x++) {
      ctx.fillStyle = (x + y) % 2 ? '#2a2238' : '#1f1a2b';
      ctx.fillRect(x * z, y * z, z, z);
    }
    const draw = (data, alpha) => {
      const c = document.createElement('canvas');
      c.width = doc.w;
      c.height = doc.h;
      c.getContext('2d').putImageData(data, 0, 0);
      ctx.globalAlpha = alpha;
      ctx.drawImage(c, 0, 0, doc.w * z, doc.h * z);
      ctx.globalAlpha = 1;
    };
    if (doc.guide) draw(doc.guide, 0.28); // vẽ phụ kiện: nhân vật mờ phía sau để căn chỗ
    if (onion && doc.frame > 0) draw(doc.frames[doc.frame - 1], 0.3);
    draw(doc.frames[doc.frame], 1);
    if (grid && z >= 6) {
      ctx.strokeStyle = 'rgba(255,255,255,0.07)';
      ctx.beginPath();
      for (let x = 1; x < doc.w; x++) ctx.moveTo(x * z + 0.5, 0), ctx.lineTo(x * z + 0.5, doc.h * z);
      for (let y = 1; y < doc.h; y++) ctx.moveTo(0, y * z + 0.5), ctx.lineTo(doc.w * z, y * z + 0.5);
      ctx.stroke();
    }
    if (mirror) {
      ctx.strokeStyle = 'rgba(255,179,107,0.6)';
      ctx.beginPath();
      ctx.moveTo((doc.w * z) / 2, 0);
      ctx.lineTo((doc.w * z) / 2, doc.h * z);
      ctx.stroke();
    }
  }
  function refreshAll() {
    paint();
    renderFrames();
    renderPreview();
    renderCheck();
  }

  // ---------------------------------------------------------------- thao tác điểm ảnh
  const frameData = () => doc.frames[doc.frame];
  const getPx = (x, y) => {
    const d = frameData().data;
    const i = (y * doc.w + x) * 4;
    return [d[i], d[i + 1], d[i + 2], d[i + 3]];
  };
  const setOne = (x, y, rgba) => {
    if (x < 0 || y < 0 || x >= doc.w || y >= doc.h) return;
    const d = frameData().data;
    const put = (px) => {
      const i = (y * doc.w + px) * 4;
      if (typeof rgba === 'function') {
        const v = rgba([d[i], d[i + 1], d[i + 2], d[i + 3]]);
        if (!v) return;
        [d[i], d[i + 1], d[i + 2], d[i + 3]] = v;
        return;
      }
      d[i] = rgba[0];
      d[i + 1] = rgba[1];
      d[i + 2] = rgba[2];
      d[i + 3] = rgba[3];
    };
    put(x);
    if (mirror) put(doc.w - 1 - x);
  };
  /** Vẽ một điểm theo cỡ bút (1-3). */
  const setPx = (x, y, rgba) => {
    const r = brush - 1;
    for (let dy = 0; dy <= r; dy++) for (let dx = 0; dx <= r; dx++) setOne(x + dx - Math.floor(r / 2), y + dy - Math.floor(r / 2), rgba);
  };
  /** Làm sáng / tối một màu (đánh bóng). */
  const shadeFn = (darker) => (px) => {
    if (!px[3]) return null;
    const k = darker ? 0.8 : 1.18;
    return [Math.min(255, Math.round(px[0] * k + (darker ? 0 : 8))), Math.min(255, Math.round(px[1] * k + (darker ? 0 : 8))), Math.min(255, Math.round(px[2] * k + (darker ? 0 : 8))), px[3]];
  };
  const ink = () => (tool === 'eraser' ? [0, 0, 0, 0] : hexToRgba(color));
  const copyFrames = () => doc.frames.map((f) => new ImageData(new Uint8ClampedArray(f.data), f.width, f.height));
  const state = () => ({ frame: doc.frame, w: doc.w, h: doc.h, frames: copyFrames() });
  /** Chụp lại toàn bộ hình (mọi khung) trước mỗi thao tác để hoàn tác được cả thêm / xoá / đổi khung. */
  function snapshot() {
    doc.undo.push(state());
    if (doc.undo.length > 80) doc.undo.shift();
    doc.redo = [];
  }
  function undo(stack = doc.undo, other = doc.redo) {
    const s = stack.pop();
    if (!s) return;
    other.push(state());
    const resized = s.w !== doc.w || s.h !== doc.h;
    Object.assign(doc, { w: s.w, h: s.h, frames: s.frames, frame: Math.min(s.frame, s.frames.length - 1), dirty: true });
    if (resized) return render(); // đổi cỡ: vẽ lại cả bảng (cỡ khung, khung hình)
    refreshAll();
    updateHistoryButtons();
  }
  const undoBtn = h('button', { type: 'button', class: 'btn small', id: 'px-undo', title: 'Hoàn tác (Ctrl+Z)', onclick: () => undo() }, '↶ Hoàn tác');
  const redoBtn = h('button', { type: 'button', class: 'btn small', id: 'px-redo', title: 'Làm lại (Ctrl+Y)', onclick: () => undo(doc.redo, doc.undo) }, '↷ Làm lại');
  function updateHistoryButtons() {
    undoBtn.disabled = !doc.undo.length;
    redoBtn.disabled = !doc.redo.length;
  }
  function line(x0, y0, x1, y1, rgba) {
    const dx = Math.abs(x1 - x0);
    const dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      setPx(x0, y0, rgba);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) (err += dy), (x0 += sx);
      if (e2 <= dx) (err += dx), (y0 += sy);
    }
  }
  function fill(x, y, rgba) {
    const target = getPx(x, y).join(',');
    if (target === rgba.join(',')) return;
    const stack = [[x, y]];
    const seen = new Set();
    while (stack.length) {
      const [cx, cy] = stack.pop();
      if (cx < 0 || cy < 0 || cx >= doc.w || cy >= doc.h || seen.has(cy * doc.w + cx) || getPx(cx, cy).join(',') !== target) continue;
      seen.add(cy * doc.w + cx);
      setPx(cx, cy, rgba);
      stack.push([cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]);
    }
  }

  // ---------------------------------------------------------------- chuột
  let drag = null;
  const cellAt = (e) => {
    const r = canvas.getBoundingClientRect();
    return [Math.floor(((e.clientX - r.left) / r.width) * doc.w), Math.floor(((e.clientY - r.top) / r.height) * doc.h)];
  };
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  // kéo phụ kiện thả vào khung vẽ để mặc lên nhân vật
  canvas.addEventListener('dragover', (e) => e.dataTransfer.types.includes('text/x-tg-part') && (e.preventDefault(), canvas.classList.add('drop-over')));
  canvas.addEventListener('dragleave', () => canvas.classList.remove('drop-over'));
  canvas.addEventListener('drop', (e) => {
    const raw = e.dataTransfer.getData('text/x-tg-part');
    canvas.classList.remove('drop-over');
    if (!raw) return;
    e.preventDefault();
    const { key, cell } = JSON.parse(raw);
    doc.recipe ??= {};
    doc.recipe.body ??= PARTS.body.items[0];
    doc.recipe[key] = cell;
    applyRecipe();
    renderParts();
  });
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    const [x, y] = cellAt(e);
    const erase = e.button === 2;
    if (tool === 'picker') {
      const px = getPx(x, y);
      if (px[3]) setColor(rgbaToHex(px[0], px[1], px[2]));
      return;
    }
    snapshot();
    const rgba = tool === 'shade' ? shadeFn(erase) : erase ? [0, 0, 0, 0] : ink();
    if (tool === 'fill') {
      fill(x, y, rgba);
      return commit();
    }
    if (tool === 'replace') {
      const target = getPx(x, y).join(',');
      const to = erase ? [0, 0, 0, 0] : ink();
      const d = frameData().data;
      for (let i = 0; i < d.length; i += 4) if ([d[i], d[i + 1], d[i + 2], d[i + 3]].join(',') === target) d.set(to, i);
      return commit();
    }
    drag = { x, y, lx: x, ly: y, rgba, base: new Uint8ClampedArray(frameData().data) };
    if (tool === 'pen' || tool === 'eraser' || tool === 'shade') setPx(x, y, rgba);
    paint();
  });
  canvas.addEventListener('pointermove', (e) => {
    const [x, y] = cellAt(e);
    status.textContent = x >= 0 && y >= 0 && x < doc.w && y < doc.h ? `Ô (${x}, ${y}) · ${doc.w}×${doc.h} · khung ${doc.frame + 1}/${doc.frames.length}` : '';
    if (!drag) return;
    if (tool === 'pen' || tool === 'eraser' || tool === 'shade') {
      if (tool === 'shade' && x === drag.lx && y === drag.ly) return;
      line(drag.lx, drag.ly, x, y, drag.rgba);
      drag.lx = x;
      drag.ly = y;
    } else if (tool === 'line' || tool === 'rect') {
      frameData().data.set(drag.base);
      if (tool === 'line') line(drag.x, drag.y, x, y, drag.rgba);
      else {
        line(drag.x, drag.y, x, drag.y, drag.rgba);
        line(x, drag.y, x, y, drag.rgba);
        line(x, y, drag.x, y, drag.rgba);
        line(drag.x, y, drag.x, drag.y, drag.rgba);
      }
    }
    paint();
  });
  const end = () => {
    if (!drag) return;
    drag = null;
    commit();
  };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  function commit() {
    doc.dirty = true;
    refreshAll();
    updateHistoryButtons();
  }
  canvas.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') return e.preventDefault(), e.shiftKey ? undo(doc.redo, doc.undo) : undo();
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') return e.preventDefault(), undo(doc.redo, doc.undo);
    const t = TOOLS.find((x) => x[3] === e.key.toLowerCase());
    if (t) setTool(t[0]);
    if (e.key.toLowerCase() === 'm') toggleMirror();
  });

  // ---------------------------------------------------------------- khung hình
  function renderFrames() {
    frameStrip.replaceChildren(...doc.frames.map((f, i) => {
      const c = h('canvas', { width: doc.w, height: doc.h, class: `px-thumb${i === doc.frame ? ' active' : ''}`, title: `Khung ${i + 1}` });
      c.getContext('2d').putImageData(f, 0, 0);
      c.addEventListener('click', () => ((doc.frame = i), refreshAll()));
      return c;
    }));
  }
  const frameOps = {
    add: () => (snapshot(), doc.frames.splice(doc.frame + 1, 0, new ImageData(doc.w, doc.h)), doc.frame++, commit()),
    dup: () => (snapshot(), doc.frames.splice(doc.frame + 1, 0, new ImageData(new Uint8ClampedArray(frameData().data), doc.w, doc.h)), doc.frame++, commit()),
    del: () => {
      if (doc.frames.length <= 1) return alert('Cần ít nhất một khung.');
      snapshot();
      doc.frames.splice(doc.frame, 1);
      doc.frame = Math.max(0, doc.frame - 1);
      commit();
    },
    left: () => {
      if (doc.frame === 0) return;
      snapshot();
      [doc.frames[doc.frame - 1], doc.frames[doc.frame]] = [doc.frames[doc.frame], doc.frames[doc.frame - 1]];
      doc.frame--;
      commit();
    },
    right: () => {
      if (doc.frame >= doc.frames.length - 1) return;
      snapshot();
      [doc.frames[doc.frame + 1], doc.frames[doc.frame]] = [doc.frames[doc.frame], doc.frames[doc.frame + 1]];
      doc.frame++;
      commit();
    },
    flip: () => {
      snapshot();
      const src = new Uint8ClampedArray(frameData().data);
      const d = frameData().data;
      for (let y = 0; y < doc.h; y++) for (let x = 0; x < doc.w; x++) for (let k = 0; k < 4; k++) d[(y * doc.w + x) * 4 + k] = src[(y * doc.w + (doc.w - 1 - x)) * 4 + k];
      commit();
    },
    clear: () => (snapshot(), frameData().data.fill(0), commit()),
    shift: (dx, dy) => {
      snapshot();
      const src = new Uint8ClampedArray(frameData().data);
      const d = frameData().data;
      d.fill(0);
      for (let y = 0; y < doc.h; y++) for (let x = 0; x < doc.w; x++) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= doc.w || ny >= doc.h) continue;
        for (let k = 0; k < 4; k++) d[(ny * doc.w + nx) * 4 + k] = src[(y * doc.w + x) * 4 + k];
      }
      commit();
    },
    /** Tạo hoạt ảnh đi bộ đơn giản: khung nhún lên 1 px. */
    walk: () => {
      snapshot();
      const base = new Uint8ClampedArray(doc.frames[0].data);
      const up = new ImageData(doc.w, doc.h);
      for (let y = 1; y < doc.h; y++) up.data.set(base.subarray(y * doc.w * 4, (y + 1) * doc.w * 4), (y - 1) * doc.w * 4);
      doc.frames = [new ImageData(base, doc.w, doc.h), up];
      doc.frame = 0;
      commit();
    },
  };

  // ---------------------------------------------------------------- tự sửa: viền, căn đáy, cắt viền thừa
  /** Khung bao chung của mọi khung (điểm có màu). */
  function unionBox() {
    let box = null;
    for (const f of doc.frames) {
      for (let y = 0; y < doc.h; y++) for (let x = 0; x < doc.w; x++) {
        if (!f.data[(y * doc.w + x) * 4 + 3]) continue;
        box = box ? { x0: Math.min(box.x0, x), y0: Math.min(box.y0, y), x1: Math.max(box.x1, x), y1: Math.max(box.y1, y) } : { x0: x, y0: y, x1: x, y1: y };
      }
    }
    return box;
  }
  const fixes = {
    /** Viền 1 điểm ảnh màu đang chọn (hoặc gần đen) quanh nhân vật, ở mọi khung. */
    outline: (rgba = hexToRgba(color === '#ffffff' ? '#181425' : color)) => {
      snapshot();
      for (const f of doc.frames) {
        const src = new Uint8ClampedArray(f.data);
        const opaque = (x, y) => x >= 0 && y >= 0 && x < doc.w && y < doc.h && src[(y * doc.w + x) * 4 + 3] > 0;
        for (let y = 0; y < doc.h; y++) for (let x = 0; x < doc.w; x++) {
          if (opaque(x, y) || !(opaque(x - 1, y) || opaque(x + 1, y) || opaque(x, y - 1) || opaque(x, y + 1))) continue;
          f.data.set(rgba, (y * doc.w + x) * 4);
        }
      }
      commit();
    },
    /** Dời mọi khung xuống để chân chạm đáy khung (nhân vật không bị lơ lửng trong game). */
    alignBottom: () => {
      const box = unionBox();
      if (!box || box.y1 === doc.h - 1) return;
      const dy = doc.h - 1 - box.y1;
      const keep = doc.frame;
      for (let i = 0; i < doc.frames.length; i++) {
        doc.frame = i;
        if (i === 0) frameOps.shift(0, dy);
        else {
          const src = new Uint8ClampedArray(frameData().data);
          const d = frameData().data;
          d.fill(0);
          for (let y = 0; y + dy < doc.h; y++) d.set(src.subarray(y * doc.w * 4, (y + 1) * doc.w * 4), (y + dy) * doc.w * 4);
        }
      }
      doc.frame = keep;
      commit();
    },
    /** Cắt khoảng trống thừa quanh nhân vật (giữ mọi khung cùng cỡ) để nhân vật hiện to, rõ trong game. */
    crop: () => {
      const box = unionBox();
      if (!box) return;
      snapshot();
      const w = box.x1 - box.x0 + 1;
      const hh = box.y1 - box.y0 + 1;
      doc.frames = doc.frames.map((f) => {
        const out = new ImageData(w, hh);
        for (let y = 0; y < hh; y++) out.data.set(f.data.subarray(((box.y0 + y) * doc.w + box.x0) * 4, ((box.y0 + y) * doc.w + box.x0 + w) * 4), y * w * 4);
        return out;
      });
      doc.w = w;
      doc.h = hh;
      commit();
    },
  };

  /** Kiểm tra thiết kế nhân vật: lỗi khiến nhân vật hiện sai trong game + gợi ý cho đẹp hơn. */
  function checkDesign() {
    const out = [];
    const add = (level, text, fix, label) => out.push({ level, text, fix, label });
    const empty = doc.frames.map((f, i) => (f.data.some((v, k) => k % 4 === 3 && v) ? -1 : i)).filter((i) => i >= 0);
    if (empty.length === doc.frames.length) {
      add('error', 'Hình đang trống - hãy vẽ hoặc ghép phụ kiện.');
      return out;
    }
    if (empty.length) add('error', `Khung ${empty.map((i) => i + 1).join(', ')} trống - nhân vật sẽ nhấp nháy biến mất khi chạy hoạt ảnh.`, frameOps.del, 'Xoá khung đang chọn');
    const box = unionBox();
    if (box.y1 < doc.h - 2) add('warn', `Chân nhân vật cách đáy khung ${doc.h - 1 - box.y1} điểm ảnh - trong game nhân vật sẽ lơ lửng trên mặt đất.`, fixes.alignBottom, 'Căn xuống đáy');
    const bottoms = doc.frames.map((f) => {
      for (let y = doc.h - 1; y >= 0; y--) for (let x = 0; x < doc.w; x++) if (f.data[(y * doc.w + x) * 4 + 3]) return y;
      return -1;
    }).filter((y) => y >= 0);
    if (Math.max(...bottoms) - Math.min(...bottoms) > 2) add('warn', 'Chân nhân vật ở độ cao khác nhau giữa các khung - hoạt ảnh sẽ bị giật lên xuống. Dùng ↑ ↓ để chỉnh từng khung.');
    const bh = box.y1 - box.y0 + 1;
    const bw = box.x1 - box.x0 + 1;
    if (bh < doc.h * 0.6 || bw < doc.w * 0.5) add('tip', `Nhân vật chỉ chiếm ${bw}×${bh} trong khung ${doc.w}×${doc.h} - game phóng theo cỡ khung nên nhân vật sẽ trông nhỏ.`, fixes.crop, 'Cắt viền thừa');
    // màu
    const colors = new Set();
    let edge = 0;
    let darkEdge = 0;
    let lum = 0;
    let n = 0;
    let lonely = 0;
    const f = frameData().data;
    const at = (x, y) => (x < 0 || y < 0 || x >= doc.w || y >= doc.h ? 0 : f[(y * doc.w + x) * 4 + 3]);
    for (const fr of doc.frames) for (let i = 0; i < fr.data.length; i += 4) if (fr.data[i + 3]) colors.add(`${fr.data[i]},${fr.data[i + 1]},${fr.data[i + 2]}`);
    for (let y = 0; y < doc.h; y++) for (let x = 0; x < doc.w; x++) {
      const i = (y * doc.w + x) * 4;
      if (!f[i + 3]) continue;
      const L = 0.299 * f[i] + 0.587 * f[i + 1] + 0.114 * f[i + 2];
      lum += L;
      n++;
      const neighbours = [at(x - 1, y), at(x + 1, y), at(x, y - 1), at(x, y + 1)].filter(Boolean).length;
      if (neighbours < 4) {
        edge++;
        if (L < 70) darkEdge++;
      }
      if (neighbours === 0 && ![at(x - 1, y - 1), at(x + 1, y - 1), at(x - 1, y + 1), at(x + 1, y + 1)].some(Boolean)) lonely++;
    }
    if (edge > 8 && darkEdge / edge < 0.35) add('tip', 'Nhân vật chưa có viền tối - thêm viền giúp nhân vật nổi bật trên mọi cảnh nền.', () => fixes.outline(hexToRgba('#181425')), 'Thêm viền tối');
    if (n && lum / n < 45) add('warn', 'Nhân vật quá tối - khó nhìn thấy trên nền hầm ngục tối. Dùng công cụ ☀ để tô sáng bớt.');
    if (colors.size > 40) add('tip', `Dùng tới ${colors.size} màu - hình pixel đẹp thường chỉ 8-24 màu. Dùng 🔁 để gộp các màu gần giống nhau.`);
    if (lonely > 2) add('tip', `Có ${lonely} điểm ảnh lẻ loi đứng riêng - thường là chấm thừa, nên xoá cho gọn.`);
    if (doc.frames.length === 1) add('tip', 'Chỉ có 1 khung - thêm khung để nhân vật có hoạt ảnh sinh động.', frameOps.walk, '🚶 Tự tạo dáng đi');
    if (doc.dirty) add('warn', 'Hình chưa lưu - bấm 💾 Lưu để dùng trong game.');
    else if (doc.id && !(project.hero.asset === doc.id || Object.values(project.enemies).some((e) => e.asset === doc.id))) add('tip', 'Hình đã lưu nhưng chưa gán cho nhân vật / kẻ địch nào - dùng "Lưu & gán".');
    return out;
  }
  const checkBox = h('div', { class: 'px-check' });
  function renderCheck() {
    const list = checkDesign();
    checkBox.replaceChildren(
      ...(list.length ? list.map((i) => h('div', { class: `issue ${i.level}` }, h('span', {}, { error: '❌', warn: '⚠', tip: '💡' }[i.level]), h('span', { class: 'grow' }, i.text), i.fix ? h('button', { type: 'button', class: 'btn small', onclick: () => (i.fix(), renderCheck()) }, i.label) : null))
        : [h('p', { class: 'ok-line' }, '✓ Nhân vật ổn: có viền, chạm đáy, đủ khung.')]),
    );
  }

  // ---------------------------------------------------------------- xem trước hoạt ảnh
  let previewTimer = null;
  function renderPreview() {
    clearInterval(previewTimer);
    const c = h('canvas', { class: 'px-anim', width: doc.w, height: doc.h });
    const pctx = c.getContext('2d');
    let i = 0;
    const tick = () => {
      if (!c.isConnected && i > 0) return clearInterval(previewTimer);
      pctx.clearRect(0, 0, doc.w, doc.h);
      pctx.putImageData(doc.frames[i % doc.frames.length], 0, 0);
      i++;
    };
    tick();
    previewTimer = setInterval(tick, 1000 / Math.max(1, doc.fps));
    preview.replaceChildren(c, h('small', { class: 'muted' }, `${doc.frames.length} khung · ${doc.fps} khung/giây`));
  }

  // ---------------------------------------------------------------- công cụ, màu
  const toolButtons = TOOLS.map(([id, icon, label]) => h('button', { type: 'button', class: `px-tool${id === tool ? ' active' : ''}`, title: label, 'data-tool': id, onclick: () => setTool(id) }, icon));
  function setTool(id) {
    tool = id;
    for (const b of toolButtons) b.classList.toggle('active', b.dataset.tool === id);
    canvas.focus();
  }
  const mirrorButton = h('button', { type: 'button', class: 'px-tool', title: 'Vẽ đối xứng trái-phải (M)', onclick: () => toggleMirror() }, '⇋');
  function toggleMirror() {
    mirror = !mirror;
    mirrorButton.classList.toggle('active', mirror);
    paint();
  }
  const swatches = PALETTE.map((c) => h('button', { type: 'button', class: 'px-swatch', style: `background:${c}`, title: c, onclick: () => setColor(c) }));
  function setColor(c) {
    color = c;
    swatch.value = c;
    for (const s of swatches) s.classList.toggle('active', s.title === c);
    if (tool === 'eraser' || tool === 'picker') setTool('pen');
  }
  swatch.addEventListener('input', () => setColor(swatch.value));

  // ---------------------------------------------------------------- ghép phụ kiện
  const partGrid = h('div', { class: 'part-grid' });
  const partTools = h('div', { class: 'part-tools' });

  // ---------------------------------------------------------------- vẽ phụ kiện riêng
  /** Mở trình vẽ phụ kiện 16×16 cho mục đang chọn (từ trống hoặc từ một phụ kiện có sẵn để vẽ đè). */
  function drawPart(fromCell = null, id = null, name = null) {
    const slot = partTab;
    doc.recipe ??= {};
    const guide = composeRecipe({ ...doc.recipe, [slot]: null }, 16, 16);
    if (!doc.partSlot) prevDoc = doc;
    doc = newDoc(16, 16, name ?? `${PARTS[slot].name} của tôi`);
    Object.assign(doc, { partSlot: slot, partId: id, guide, recipe: null });
    if (fromCell) doc.frames = [partImageData(fromCell)];
    render();
  }
  function editPart(id) {
    const pt = customParts[id];
    if (!pt) return;
    partTab = pt.slot;
    const im = customImg(id);
    const go = () => drawPart(`custom:${id}`, id, pt.name);
    if (im.complete && im.width) go();
    else im.addEventListener('load', go, { once: true });
  }
  function savePart() {
    project.parts ??= {};
    const id = doc.partId ?? uid();
    project.parts[id] = { name: doc.name || 'Phụ kiện', slot: doc.partSlot, src: frameURL(doc.frames[doc.frame]) };
    customParts = project.parts;
    customImgs.delete(id);
    syncPartAssets(project); // phụ kiện cũng thành hình dùng được ở bản đồ / kẻ địch / kỹ năng
    doc.partId = id;
    doc.dirty = false;
    changed('parts');
    render();
    return id;
  }
  /** Xong phụ kiện: về lại nhân vật đang làm và mặc phụ kiện vừa vẽ. */
  function partDone(wear = true) {
    const slot = doc.partSlot;
    const id = wear ? (doc.dirty || !doc.partId ? savePart() : doc.partId) : null;
    doc = prevDoc ?? newDoc(16, 16, 'Nhân vật ghép');
    prevDoc = null;
    partTab = slot;
    if (!id) return render();
    doc.recipe ??= { body: PARTS.body.items[0] };
    doc.recipe[slot] = `custom:${id}`;
    render();
    customImg(id).decode().then(() => applyRecipe(), () => applyRecipe());
  }

  // ---------------------------------------------------------------- AI vẽ giúp
  function aiBox() {
    const ta = h('textarea', { rows: 3, id: 'px-ai-prompt', placeholder: 'Chọn một mẫu câu bên trên rồi thay chữ trong [ngoặc vuông], hoặc tự viết mô tả.' });
    ta.value = aiState.prompt;
    ta.addEventListener('input', () => (aiState.prompt = ta.value));
    // Tab: nhảy tới chỗ [ ... ] tiếp theo để thay
    ta.addEventListener('keydown', (e) => {
      if (e.key !== 'Tab') return;
      const i = ta.value.indexOf('[', e.shiftKey ? 0 : ta.selectionEnd);
      const j = i >= 0 ? ta.value.indexOf(']', i) : -1;
      if (i < 0 || j < 0) return;
      e.preventDefault();
      ta.setSelectionRange(i, j + 1);
    });
    const useTemplate = (kind, text) => {
      aiState.prompt = text;
      if (kind === 'edit' || kind === 'frame') aiState.where = kind;
      else {
        aiState.kind = kind;
        aiState.where = 'new'; // mẫu nhân vật / quái / phụ kiện / đồ vật: vẽ hình mới
      }
      render();
      const t = document.querySelector('#px-ai-prompt');
      t?.focus();
      const i = text.indexOf('[');
      if (t && i >= 0) t.setSelectionRange(i, text.indexOf(']', i) + 1);
    };
    const sel = (key, opts, id) => {
      const el = h('select', { id }, ...Object.entries(opts).map(([v, l]) => h('option', { value: v }, l)));
      el.value = String(aiState[key]);
      el.addEventListener('change', () => ((aiState[key] = key === 'size' ? Number(el.value) : el.value), render()));
      return el;
    };
    return h('div', { class: 'studio-ai px-ai' },
      h('strong', {}, '🤖 AI vẽ giúp'),
      h('div', { class: 'chips' }, ...AI_TEMPLATES.map(([label, kind, text]) => h('button', { type: 'button', class: 'chip', 'data-ai-template': kind, title: text, onclick: () => useTemplate(kind, text) }, label))),
      ta,
      h('small', { class: 'muted' }, 'Thay chữ trong [ngoặc vuông] bằng ý của bạn (phím Tab để nhảy tới chỗ tiếp theo).'),
      aiState.where !== 'new' ? null : field('Vẽ gì', sel('kind', { character: 'Nhân vật', monster: 'Quái vật', part: 'Phụ kiện (16×16)', object: 'Đồ vật / trang trí' }, 'px-ai-kind')),
      aiState.where !== 'new' || aiState.kind === 'part' ? null : field('Cỡ', sel('size', { 16: '16×16', 24: '24×24', 32: '32×32' }, 'px-ai-size')),
      field('Kết quả', sel('where', { new: 'Hình mới', frame: 'Thêm khung hoạt ảnh tiếp theo (dựa trên khung đang mở)', edit: 'Sửa hình đang vẽ theo yêu cầu' }, 'px-ai-where')),
      h('button', { type: 'button', class: 'btn primary small', id: 'px-ai-run', disabled: aiState.busy, onclick: runAI }, aiState.busy ? '⏳ AI đang vẽ…' : '✨ AI vẽ'),
      aiState.msg ? h('small', { class: aiState.msg.startsWith('✓') ? 'ok-line' : 'warn' }, aiState.msg) : h('small', { class: 'muted' }, 'Vẽ xong là hình bình thường: vẽ đè, tẩy, thêm khung, đổi màu thoải mái.'),
    );
  }
  async function runAI() {
    const text = aiState.prompt.trim();
    if (!aiReady()) return alert('Chưa kết nối AI - mở tab 🤖 Trợ lý AI để kiểm tra.');
    if (!text) return document.querySelector('#px-ai-prompt')?.focus();
    if (!slotsOk(text)) return;
    const where = aiState.where;
    if (where === 'edit' && (doc.w > 32 || doc.h > 32)) return alert('AI chỉ sửa được hình tối đa 32×32. Đổi cỡ hình nhỏ lại trước.');
    if (where === 'new' && aiState.kind !== 'part' && doc.dirty && !doc.partSlot && !confirm('Hình đang vẽ chưa lưu. AI vẽ hình mới sẽ thay hình này - tiếp tục?')) return;
    aiState.busy = true;
    aiState.msg = '';
    render();
    try {
      const kind = aiState.kind;
      // khung mới: AI vẽ tiếp dựa trên khung đang mở (giữ nhân vật, đổi dáng) - hình trống thì vẽ mới
      const cur = doc.frames[doc.frame];
      const hasArt = cur.data.some((v, i) => i % 4 === 3 && v > 0);
      const useBase = where === 'edit' || (where === 'frame' && hasArt && doc.w <= 32 && doc.h <= 32);
      const r = await aiPixel(where === 'frame' && useBase ? `Vẽ khung hoạt ảnh TIẾP THEO của chính nhân vật này (cùng màu, cùng cỡ, chỉ đổi dáng): ${text}` : text, { size: kind === 'part' ? 16 : aiState.size, kind, base: useBase ? cur : null });
      if (where === 'edit') {
        snapshot();
        doc.frames[doc.frame] = r.image;
        doc.dirty = true;
      } else if (where === 'frame') {
        snapshot();
        doc.frames.splice(doc.frame + 1, 0, fitTo(r.image, doc.w, doc.h));
        doc.frame += 1;
        doc.dirty = true;
      } else if (kind === 'part') {
        if (!doc.partSlot) drawPart();
        snapshot();
        doc.frames = [r.image];
        doc.frame = 0;
        doc.name = r.name || doc.name;
        doc.dirty = true;
      } else {
        doc = newDoc(r.image.width, r.image.height, r.name || 'Hình AI vẽ');
        doc.frames = [r.image];
        doc.dirty = true;
      }
      aiState.msg = `✓ AI đã vẽ "${r.name}". Giờ sửa tay thoải mái (vẽ đè, tẩy, thêm khung) rồi bấm 💾 Lưu.`;
    } catch (err) {
      aiState.msg = `✕ ${err.message}`;
    }
    aiState.busy = false;
    render();
  }
  const partTabs = h('div', { class: 'part-tabs' });
  function renderParts() {
    // đang vẽ phụ kiện: bảng phụ kiện dùng công thức của nhân vật đang làm dở (chỉ để xem / lấy mẫu vẽ đè)
    const rec = doc.partSlot ? (prevDoc?.recipe ?? {}) : (doc.recipe ??= { body: PARTS.body.items[0], legs: PARTS.legs.items[0], feet: PARTS.feet.items[0], torso: PARTS.torso.items[0], hair: PARTS.hair.items[0] });
    partTabs.replaceChildren(...PART_ORDER.map((k) => h('button', { type: 'button', class: `chip${k === partTab ? ' active' : ''}`, onclick: () => ((partTab = k), renderParts()) }, PARTS[k].name)));
    const none = h('button', { type: 'button', class: `part${!rec[partTab] ? ' active' : ''}`, title: 'Không dùng', onclick: () => setPart(null) }, '∅');
    const mine = Object.entries(customParts).filter(([, pt]) => pt.slot === partTab);
    const mineButtons = mine.map(([id, pt]) => {
      const c = h('canvas', { width: 16, height: 16 });
      const im = customImg(id);
      const draw = () => c.getContext('2d').drawImage(im, 0, 0, 16, 16);
      if (im.complete && im.width) draw();
      else im.addEventListener('load', draw, { once: true });
      const cell = `custom:${id}`;
      const b = h('button', { type: 'button', class: `part custom${String(rec[partTab]) === cell ? ' active' : ''}`, draggable: 'true', title: `★ ${pt.name} (bạn vẽ) - bấm để mặc, bấm đúp để sửa`, 'data-custom-part': id, onclick: () => setPart(cell), ondblclick: () => editPart(id) }, c);
      const key = partTab;
      b.addEventListener('dragstart', (e) => e.dataTransfer.setData('text/x-tg-part', JSON.stringify({ key, cell })));
      return b;
    });
    const curCell = doc.partSlot ? null : rec[partTab];
    partTools.replaceChildren(
      h('div', { class: 'row tight-row' },
        h('button', { type: 'button', class: 'btn small primary', id: 'px-draw-part', title: 'Tự vẽ một phụ kiện 16×16 cho mục này, nhân vật hiện mờ phía sau để căn chỗ', onclick: () => drawPart() }, `✏ Vẽ ${PARTS[partTab].name.toLowerCase()} mới`),
        curCell ? h('button', { type: 'button', class: 'btn small', title: 'Mở phụ kiện đang mặc để vẽ đè / sửa thành phụ kiện mới', onclick: () => (typeof curCell === 'string' ? editPart(curCell.slice(7)) : drawPart(curCell)) }, '⧉ Sửa phụ kiện đang mặc') : null,
      ),
      Object.keys(customParts).length ? h('div', { class: 'list my-parts', id: 'px-my-parts' }, h('strong', { class: 'small' }, '★ Phụ kiện bạn vẽ (mọi mục) - bấm "Mặc" để thêm lên nhân vật'), ...Object.entries(customParts).map(([id, pt]) => h('div', { class: `part-row${String(rec[pt.slot]) === `custom:${id}` ? ' worn' : ''}` },
        h('span', { class: 'grow' }, `★ ${pt.name}`, h('small', { class: 'muted' }, ` · ${PARTS[pt.slot]?.name ?? ''}`)),
        !doc.partSlot ? h('button', { type: 'button', class: 'btn small primary', 'data-wear-part': id, title: 'Mặc phụ kiện này lên nhân vật đang vẽ', onclick: () => { partTab = pt.slot; setPart(`custom:${id}`); } }, String(rec[pt.slot]) === `custom:${id}` ? '✓ Đang mặc' : 'Mặc') : null,
        h('button', { type: 'button', class: 'btn small', title: 'Sửa', onclick: () => editPart(id) }, '✏'),
        h('button', { type: 'button', class: 'btn small danger', title: 'Xoá phụ kiện', onclick: () => {
          if (!confirm(`Xoá phụ kiện "${pt.name}"?`)) return;
          delete project.parts[id];
          for (const k of Object.keys(rec)) if (rec[k] === `custom:${id}`) rec[k] = null;
          syncPartAssets(project);
          changed('parts');
          renderParts();
        } }, '🗑')))) : null,
    );
    partGrid.replaceChildren(...mineButtons, ...(partTab === 'body' ? [] : [none]), ...PARTS[partTab].items.map((cell) => {
      const c = h('canvas', { width: 16, height: 16 });
      const draw = () => c.getContext('2d').drawImage(partsImage, cell[0] * 17, cell[1] * 17, 16, 16, 0, 0, 16, 16);
      if (partsImage.complete) draw();
      else partsImage.addEventListener('load', draw, { once: true });
      const active = String(rec[partTab]) === String(cell);
      const b = h('button', { type: 'button', class: `part${active ? ' active' : ''}`, draggable: 'true', title: 'Bấm hoặc kéo thả vào khung vẽ', onclick: () => setPart(cell) }, c);
      const key = partTab;
      b.addEventListener('dragstart', (e) => e.dataTransfer.setData('text/x-tg-part', JSON.stringify({ key, cell })));
      return b;
    }));
  }
  function setPart(cell) {
    if (doc.partSlot) {
      // đang vẽ phụ kiện: lấy phụ kiện này làm mẫu để vẽ đè
      if (!cell) return;
      snapshot();
      doc.frames[doc.frame] = partImageData(cell);
      return commit();
    }
    doc.recipe[partTab] = cell;
    applyRecipe();
    renderParts();
  }
  function applyRecipe() {
    snapshot();
    const img = composeRecipe(doc.recipe, doc.w, doc.h);
    doc.frames = doc.frames.length > 1 ? doc.frames.map(() => new ImageData(new Uint8ClampedArray(img.data), doc.w, doc.h)) : [img];
    if (doc.frames.length > 1) frameOps.walk();
    else commit();
  }

  // ---------------------------------------------------------------- đổi cỡ hình đang vẽ (mọi khung)
  /** scale: phóng / thu hình theo tỉ lệ (điểm ảnh gần nhất, giữ nét); canvas: giữ hình, đổi khung (neo giữa - dưới). */
  function resizeDoc(size, mode) {
    if (!size || (size === doc.w && size === doc.h)) return;
    snapshot();
    doc.frames = doc.frames.map((f) => {
      const out = new ImageData(size, size);
      if (mode === 'scale') {
        const k = Math.min(size / doc.w, size / doc.h);
        const w = Math.max(1, Math.round(doc.w * k));
        const hh = Math.max(1, Math.round(doc.h * k));
        const ox = Math.floor((size - w) / 2);
        const oy = size - hh;
        for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) {
          const sx = Math.min(doc.w - 1, Math.floor(x / k));
          const sy = Math.min(doc.h - 1, Math.floor(y / k));
          out.data.set(f.data.subarray((sy * doc.w + sx) * 4, (sy * doc.w + sx) * 4 + 4), ((oy + y) * size + ox + x) * 4);
        }
      } else {
        const ox = Math.floor((size - doc.w) / 2);
        const oy = size - doc.h;
        for (let y = 0; y < doc.h; y++) for (let x = 0; x < doc.w; x++) {
          const tx = x + ox;
          const ty = y + oy;
          if (tx < 0 || ty < 0 || tx >= size || ty >= size) continue;
          out.data.set(f.data.subarray((y * doc.w + x) * 4, (y * doc.w + x) * 4 + 4), (ty * size + tx) * 4);
        }
      }
      return out;
    });
    doc.w = size;
    doc.h = size;
    doc.dirty = true;
    render();
  }

  // ---------------------------------------------------------------- mở ảnh từ máy để vẽ sửa
  const importInput = h('input', { type: 'file', accept: 'image/png,image/gif,image/webp,image/jpeg', hidden: true });
  importInput.addEventListener('change', async () => {
    const file = importInput.files?.[0];
    importInput.value = '';
    if (!file) return;
    if (doc.dirty && !confirm('Hình đang vẽ chưa lưu. Bỏ thay đổi?')) return;
    const img = new Image();
    img.src = URL.createObjectURL(file);
    await img.decode();
    const k = Math.min(1, 128 / Math.max(img.width, img.height));
    const w = Math.max(1, Math.round(img.width * k));
    const hh = Math.max(1, Math.round(img.height * k));
    const c = document.createElement('canvas');
    c.width = w;
    c.height = hh;
    const cx = c.getContext('2d');
    cx.imageSmoothingEnabled = false;
    cx.drawImage(img, 0, 0, w, hh);
    URL.revokeObjectURL(img.src);
    doc = newDoc(w, hh, file.name.replace(/\.[^.]+$/, ''));
    doc.frames = [cx.getImageData(0, 0, w, hh)];
    doc.dirty = true;
    render();
  });

  // ---------------------------------------------------------------- lưu, mở, gán
  function save() {
    project.assets ??= {};
    const id = doc.id ?? uid();
    const old = project.assets[id] ?? {};
    project.assets[id] = { ...old, kind: 'image', name: doc.name, src: stripDataURL(doc), w: doc.w * doc.frames.length, h: doc.h, frameW: doc.w, frameH: doc.h, frames: doc.frames.length, start: 0, fps: doc.fps, size: old.size ?? 0, facesLeft: old.facesLeft ?? false, drawn: true, recipe: doc.recipe ?? undefined };
    doc.id = id;
    doc.dirty = false;
    changed('assets');
    render();
    return id;
  }
  const drawn = () => Object.entries(project.assets ?? {}).filter(([, a]) => a.kind === 'image');
  async function open(id) {
    if (doc.dirty && !confirm('Hình đang vẽ chưa lưu. Bỏ thay đổi?')) return;
    doc = await docFromAsset(id, project.assets[id]);
    render();
  }
  function startNew(size) {
    if (doc.dirty && !confirm('Hình đang vẽ chưa lưu. Bỏ thay đổi?')) return;
    doc = newDoc(size, size);
    render();
  }

  // ---------------------------------------------------------------- bố cục
  function render() {
    const sizeSel = { v: SIZES.includes(doc.w) ? doc.w : 32 };
    const resize = { v: SIZES.find((x) => x > Math.max(doc.w, doc.h)) ?? 128, mode: 'scale' };
    const targets = { '': '- chọn -' };
    targets.__hero = `Nhân vật chính (${project.hero.name})`;
    for (const [eid, e] of Object.entries(project.enemies)) targets[eid] = `Kẻ địch: ${e.name}`;
    const target = { v: '' };
    host.replaceChildren(
      h('aside', { class: 'side' },
        h('h3', {}, 'Hình đã vẽ / nhập'),
        h('div', { class: 'list' }, ...drawn().map(([id, a]) => h('button', { type: 'button', class: `item with-icon${id === doc.id ? ' active' : ''}`, onclick: () => open(id) }, animCanvas(a, 24), a.name))),
        h('h3', {}, 'Bắt đầu hình mới'),
        row(field('Cỡ khung (px)', bound(sizeSel, 'v', () => {}, { options: Object.fromEntries(SIZES.map((s) => [s, `${s}×${s}`])), parse: Number })), h('button', { type: 'button', class: 'btn', id: 'px-new', onclick: () => startNew(Number(sizeSel.v)) }, '＋ Trống')),
        h('h3', {}, `Đổi cỡ hình đang vẽ (${doc.w}×${doc.h})`),
        field('Cỡ mới', bound(resize, 'v', () => {}, { options: Object.fromEntries(SIZES.filter((x) => x !== doc.w || doc.w !== doc.h).map((x) => [x, `${x}×${x}`])), parse: Number })),
        field('Cách đổi', bound(resize, 'mode', () => {}, { options: { scale: 'Phóng to / thu nhỏ hình theo (vẽ thêm chi tiết)', canvas: 'Giữ nguyên hình, thêm / bớt chỗ trống' } })),
        h('button', { type: 'button', class: 'btn', id: 'px-resize', onclick: () => resizeDoc(Number(resize.v), resize.mode) }, '⤢ Đổi cỡ'),
        h('p', { class: 'muted small' }, 'Phóng to ×2 rồi vẽ thêm chi tiết (bóng, viền, hoa văn) là cách nhanh để có nhân vật đẹp hơn. Hoàn tác được.'),
        aiBox(),
        h('button', { type: 'button', class: 'btn add', onclick: () => {
          if (doc.dirty && !confirm('Hình đang vẽ chưa lưu. Bỏ thay đổi?')) return;
          doc = newDoc(16, 16, 'Nhân vật ghép');
          doc.recipe = randomRecipe();
          doc.recipe.body ??= PARTS.body.items[0];
          doc.frames = [composeRecipe(doc.recipe, 16, 16)];
          render();
        } }, '🎲 Ghép nhân vật ngẫu nhiên'),
      ),
      h('section', { class: 'px-main' },
        h('div', { class: 'toolbar' },
          field('Tên hình', bound(doc, 'name', () => (doc.dirty = true))),
          h('div', { class: 'px-tools' }, ...toolButtons, mirrorButton),
          h('label', { class: 'check' }, (() => { const c = h('input', { type: 'checkbox', checked: onion }); c.addEventListener('change', () => ((onion = c.checked), paint())); return c; })(), 'Bóng khung trước'),
          h('label', { class: 'check' }, (() => { const c = h('input', { type: 'checkbox', checked: grid }); c.addEventListener('change', () => ((grid = c.checked), paint())); return c; })(), 'Lưới'),
          undoBtn, redoBtn,
          h('label', { class: 'inline' }, 'Cỡ bút', (() => { const sel = h('select', {}, ...[1, 2, 3].map((n) => h('option', { value: n }, `${n}×${n}`))); sel.value = brush; sel.addEventListener('change', () => (brush = Number(sel.value))); return sel; })()),
          h('label', { class: 'inline' }, 'Phóng to', (() => { const sel = h('select', { id: 'px-zoom' }, ...Object.entries(ZOOMS).map(([v, l]) => h('option', { value: v }, l))); sel.value = zoomLevel; sel.addEventListener('change', () => ((zoomLevel = Number(sel.value)), paint())); return sel; })()),
        ),
        doc.partSlot ? h('div', { class: 'banner part-banner' },
          h('span', {}, `✏ Đang vẽ phụ kiện "${PARTS[doc.partSlot].name}" (16×16). Nhân vật mờ phía sau chỉ để căn chỗ, không được lưu.`),
          h('button', { type: 'button', class: 'btn small primary', id: 'px-part-done', onclick: () => partDone(true) }, '✓ Xong, mặc lên nhân vật'),
          h('button', { type: 'button', class: 'btn small', id: 'px-save-part', onclick: savePart }, '💾 Lưu phụ kiện'),
          h('button', { type: 'button', class: 'btn small', onclick: () => (!doc.dirty || confirm('Bỏ phụ kiện đang vẽ?')) && partDone(false) }, 'Thoát'),
        ) : null,
        h('div', { class: 'px-stage' }, canvas),
        h('div', { class: 'toolbar small' },
          status, h('span', { class: 'spacer' }),
          h('button', { type: 'button', class: 'btn small', onclick: () => frameOps.shift(-1, 0) }, '←'),
          h('button', { type: 'button', class: 'btn small', onclick: () => frameOps.shift(1, 0) }, '→'),
          h('button', { type: 'button', class: 'btn small', onclick: () => frameOps.shift(0, -1) }, '↑'),
          h('button', { type: 'button', class: 'btn small', onclick: () => frameOps.shift(0, 1) }, '↓'),
          h('button', { type: 'button', class: 'btn small', onclick: frameOps.flip }, 'Lật ngang'),
          h('button', { type: 'button', class: 'btn small', title: 'Viền 1 điểm ảnh màu đang chọn quanh nhân vật (mọi khung)', onclick: () => fixes.outline() }, '◌ Thêm viền'),
          h('button', { type: 'button', class: 'btn small', title: 'Cho chân nhân vật chạm đáy khung', onclick: fixes.alignBottom }, '⤓ Căn đáy'),
          h('button', { type: 'button', class: 'btn small', title: 'Cắt khoảng trống thừa quanh nhân vật', onclick: fixes.crop }, '✂ Cắt viền thừa'),
          h('button', { type: 'button', class: 'btn small danger', onclick: frameOps.clear }, 'Xoá khung'),
        ),
        h('div', { class: 'px-palette' }, ...swatches, swatch),
        h('div', { class: 'px-frame-bar' },
          h('strong', {}, 'Khung hình'), frameStrip,
          h('button', { type: 'button', class: 'btn small', onclick: frameOps.add }, '＋ Khung trống'),
          h('button', { type: 'button', class: 'btn small', onclick: frameOps.dup }, '⧉ Nhân đôi'),
          h('button', { type: 'button', class: 'btn small', onclick: frameOps.left }, '◀'),
          h('button', { type: 'button', class: 'btn small', onclick: frameOps.right }, '▶'),
          h('button', { type: 'button', class: 'btn small danger', onclick: frameOps.del }, 'Xoá'),
          h('button', { type: 'button', class: 'btn small', title: 'Tạo 2 khung nhún lên xuống từ khung 1', onclick: frameOps.walk }, '🚶 Tự tạo dáng đi'),
        ),
      ),
      h('aside', { class: 'side right' },
        h('h3', {}, 'Xem trước'),
        preview,
        field('Tốc độ (khung/giây)', bound(doc, 'fps', () => renderPreview(), { type: 'range', min: 1, max: 20, step: 1 })),
        doc.partSlot ? h('button', { type: 'button', class: 'btn primary', onclick: () => partDone(true) }, '✓ Lưu & mặc phụ kiện') : h('button', { type: 'button', class: 'btn primary', id: 'px-save', onclick: save }, doc.id ? '💾 Lưu thay đổi' : '💾 Lưu vào tài nguyên'),
        h('div', { class: 'row tight-row' },
          h('button', { type: 'button', class: 'btn small', title: 'Lưu thành một hình mới, giữ nguyên hình cũ', onclick: () => ((doc.id = null), (doc.name = `${doc.name} (bản sao)`), save()) }, '⧉ Lưu bản sao'),
          h('button', { type: 'button', class: 'btn small', title: 'Tải dải khung PNG về máy', onclick: () => {
            const a = Object.assign(document.createElement('a'), { href: stripDataURL(doc), download: `${doc.name || 'nhan-vat'}.png` });
            document.body.append(a);
            a.click();
            a.remove();
          } }, '⬇ Tải PNG'),
          h('button', { type: 'button', class: 'btn small', title: 'Mở ảnh PNG trên máy để vẽ sửa (ảnh lớn được thu về tối đa 128 px)', onclick: () => importInput.click() }, '📂 Mở ảnh'),
          doc.id ? h('button', { type: 'button', class: 'btn small danger', onclick: () => {
            if (!confirm(`Xoá hình "${doc.name}" khỏi dự án? Nhân vật / kẻ địch đang dùng sẽ quay về hình có sẵn.`)) return;
            delete project.assets[doc.id];
            if (project.hero.asset === doc.id) project.hero.asset = null;
            for (const e of Object.values(project.enemies)) if (e.asset === doc.id) e.asset = null;
            doc = newDoc();
            changed('assets');
            render();
          } }, '🗑 Xoá hình') : null,
        ),
        doc.partSlot ? null : h('h3', {}, 'Kiểm tra thiết kế'),
        doc.partSlot ? null : checkBox,
        row(
          field('Dùng cho', bound(target, 'v', () => {}, { options: targets })),
          h('button', { type: 'button', class: 'btn small', onclick: () => {
            if (!target.v) return alert('Chọn nhân vật hoặc kẻ địch.');
            const id = save();
            if (target.v === '__hero') project.hero.asset = id;
            else project.enemies[target.v].asset = id;
            changed('assets');
            onAssign?.(target.v);
            alert('Đã gán. Bấm ▶ Chơi thử để xem.');
          } }, 'Lưu & gán'),
        ),
        h('h3', {}, 'Ghép phụ kiện'),
        h('p', { class: 'muted small' }, 'Chọn thân, áo, tóc, mũ, khiên, vũ khí… hoặc tự vẽ phụ kiện riêng (★). Ghép xong vẫn vẽ sửa tay từng điểm ảnh.'),
        partTabs, partGrid, partTools,
        h('button', { type: 'button', class: 'btn small', onclick: () => ((doc.recipe = randomRecipe()), (doc.recipe.body ??= PARTS.body.items[0]), applyRecipe(), renderParts()) }, '🎲 Ngẫu nhiên'),
        h('p', { class: 'muted small' }, 'Phụ kiện: Roguelike Characters - Kenney (CC0).'),
      ),
    );
    host.append(importInput);
    setColor(color);
    renderParts();
    refreshAll();
    updateHistoryButtons();
  }
  render();
}
