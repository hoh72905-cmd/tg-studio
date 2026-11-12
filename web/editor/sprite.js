// Tab "🎨 Xưởng nhân vật": vẽ pixel nhiều khung hoạt ảnh + ghép phụ kiện (Kenney Roguelike Characters, CC0).
// Hình lưu thành tài nguyên của dự án (dải khung PNG) nên dùng ngay cho nhân vật chính / kẻ địch và đi theo khi xuất game.
import { PARTS, PARTS_IMAGE, PART_ORDER } from '../runtime/parts.js';
import { animCanvas } from './assets.js';
import { bound, card, field, h, row } from './ui.js';

// Bảng màu Endesga 32 (dùng tự do) + trong suốt
const PALETTE = ['#be4a2f', '#d77643', '#ead4aa', '#e4a672', '#b86f50', '#733e39', '#3e2731', '#a22633', '#e43b44', '#f77622', '#feae34', '#fee761', '#63c74d', '#3e8948', '#265c42', '#193c3e', '#124e89', '#0099db', '#2ce8f5', '#ffffff', '#c0cbdc', '#8b9bb4', '#5a6988', '#3a4466', '#262b44', '#181425', '#ff0044', '#68386c', '#b55088', '#f6757a', '#e8b796', '#c28569'];
const SIZES = [16, 24, 32, 48, 64];
const TOOLS = [
  ['pen', '✏', 'Bút (B)', 'b'],
  ['eraser', '⌫', 'Tẩy (E)', 'e'],
  ['fill', '🪣', 'Đổ màu (G)', 'g'],
  ['picker', '💧', 'Hút màu (I)', 'i'],
  ['line', '╱', 'Đường thẳng (L)', 'l'],
  ['rect', '▭', 'Hình chữ nhật (R)', 'r'],
];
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
function composeRecipe(recipe, w, hgt) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = hgt;
  const ctx = c.getContext('2d');
  const ox = Math.floor((w - 16) / 2);
  const oy = hgt - 16;
  for (const key of PART_ORDER) {
    const cell = recipe[key];
    if (!cell) continue;
    ctx.drawImage(partsImage, cell[0] * 17, cell[1] * 17, 16, 16, ox, oy, 16, 16);
  }
  return ctx.getImageData(0, 0, w, hgt);
}

export function randomRecipe() {
  const pick = (k, chance = 1) => (Math.random() < chance ? PARTS[k].items[Math.floor(Math.random() * PARTS[k].items.length)] : null);
  return { body: pick('body'), legs: pick('legs'), feet: pick('feet'), torso: pick('torso'), beard: pick('beard', 0.25), hair: pick('hair', 0.85), hat: pick('hat', 0.4), shield: pick('shield', 0.35), weapon: pick('weapon', 0.7) };
}

export function spritePanel(host, project, changed, { onAssign } = {}) {
  doc ??= newDoc();
  let tool = 'pen';
  let color = '#e43b44';
  let mirror = false;
  let onion = true;
  let grid = true;
  let partTab = 'torso';
  const zoom = () => Math.max(4, Math.floor(Math.min(520, window.innerHeight - 300) / Math.max(doc.w, doc.h)));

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
  }

  // ---------------------------------------------------------------- thao tác điểm ảnh
  const frameData = () => doc.frames[doc.frame];
  const getPx = (x, y) => {
    const d = frameData().data;
    const i = (y * doc.w + x) * 4;
    return [d[i], d[i + 1], d[i + 2], d[i + 3]];
  };
  const setPx = (x, y, rgba) => {
    if (x < 0 || y < 0 || x >= doc.w || y >= doc.h) return;
    const d = frameData().data;
    const put = (px) => {
      const i = (y * doc.w + px) * 4;
      d[i] = rgba[0];
      d[i + 1] = rgba[1];
      d[i + 2] = rgba[2];
      d[i + 3] = rgba[3];
    };
    put(x);
    if (mirror) put(doc.w - 1 - x);
  };
  const ink = () => (tool === 'eraser' ? [0, 0, 0, 0] : hexToRgba(color));
  function snapshot() {
    doc.undo.push({ frame: doc.frame, data: new ImageData(new Uint8ClampedArray(frameData().data), doc.w, doc.h) });
    if (doc.undo.length > 60) doc.undo.shift();
    doc.redo = [];
  }
  function undo(stack = doc.undo, other = doc.redo) {
    const s = stack.pop();
    if (!s) return;
    doc.frame = Math.min(s.frame, doc.frames.length - 1);
    other.push({ frame: doc.frame, data: new ImageData(new Uint8ClampedArray(frameData().data), doc.w, doc.h) });
    doc.frames[doc.frame] = s.data;
    refreshAll();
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
    const rgba = erase ? [0, 0, 0, 0] : ink();
    if (tool === 'fill') {
      fill(x, y, rgba);
      return commit();
    }
    drag = { x, y, lx: x, ly: y, rgba, base: new Uint8ClampedArray(frameData().data) };
    if (tool === 'pen' || tool === 'eraser') setPx(x, y, rgba);
    paint();
  });
  canvas.addEventListener('pointermove', (e) => {
    const [x, y] = cellAt(e);
    status.textContent = x >= 0 && y >= 0 && x < doc.w && y < doc.h ? `Ô (${x}, ${y}) · ${doc.w}×${doc.h} · khung ${doc.frame + 1}/${doc.frames.length}` : '';
    if (!drag) return;
    if (tool === 'pen' || tool === 'eraser') {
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
    add: () => (doc.frames.splice(doc.frame + 1, 0, new ImageData(doc.w, doc.h)), doc.frame++, commit()),
    dup: () => (doc.frames.splice(doc.frame + 1, 0, new ImageData(new Uint8ClampedArray(frameData().data), doc.w, doc.h)), doc.frame++, commit()),
    del: () => {
      if (doc.frames.length <= 1) return alert('Cần ít nhất một khung.');
      doc.frames.splice(doc.frame, 1);
      doc.frame = Math.max(0, doc.frame - 1);
      commit();
    },
    left: () => {
      if (doc.frame === 0) return;
      [doc.frames[doc.frame - 1], doc.frames[doc.frame]] = [doc.frames[doc.frame], doc.frames[doc.frame - 1]];
      doc.frame--;
      commit();
    },
    right: () => {
      if (doc.frame >= doc.frames.length - 1) return;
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
      const base = new Uint8ClampedArray(doc.frames[0].data);
      const up = new ImageData(doc.w, doc.h);
      for (let y = 1; y < doc.h; y++) up.data.set(base.subarray(y * doc.w * 4, (y + 1) * doc.w * 4), (y - 1) * doc.w * 4);
      doc.frames = [new ImageData(base, doc.w, doc.h), up];
      doc.frame = 0;
      commit();
    },
  };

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
  const partTabs = h('div', { class: 'part-tabs' });
  function renderParts() {
    doc.recipe ??= { body: PARTS.body.items[0], legs: PARTS.legs.items[0], feet: PARTS.feet.items[0], torso: PARTS.torso.items[0], hair: PARTS.hair.items[0] };
    partTabs.replaceChildren(...PART_ORDER.map((k) => h('button', { type: 'button', class: `chip${k === partTab ? ' active' : ''}`, onclick: () => ((partTab = k), renderParts()) }, PARTS[k].name)));
    const none = h('button', { type: 'button', class: `part${!doc.recipe[partTab] ? ' active' : ''}`, title: 'Không dùng', onclick: () => setPart(null) }, '∅');
    partGrid.replaceChildren(...(partTab === 'body' ? [] : [none]), ...PARTS[partTab].items.map((cell) => {
      const c = h('canvas', { width: 16, height: 16 });
      const draw = () => c.getContext('2d').drawImage(partsImage, cell[0] * 17, cell[1] * 17, 16, 16, 0, 0, 16, 16);
      if (partsImage.complete) draw();
      else partsImage.addEventListener('load', draw, { once: true });
      const active = doc.recipe[partTab]?.join() === cell.join();
      return h('button', { type: 'button', class: `part${active ? ' active' : ''}`, onclick: () => setPart(cell) }, c);
    }));
  }
  function setPart(cell) {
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
    const sizeSel = { v: 16 };
    const targets = { '': '- chọn -' };
    if (project.genre === 'topdown') targets.__hero = `Nhân vật chính (${project.hero.name})`;
    for (const [eid, e] of Object.entries(project.enemies)) targets[eid] = `Kẻ địch: ${e.name}`;
    const target = { v: '' };
    host.replaceChildren(
      h('aside', { class: 'side' },
        h('h3', {}, 'Hình đã vẽ / nhập'),
        h('div', { class: 'list' }, ...drawn().map(([id, a]) => h('button', { type: 'button', class: `item with-icon${id === doc.id ? ' active' : ''}`, onclick: () => open(id) }, animCanvas(a, 24), a.name))),
        h('h3', {}, 'Bắt đầu hình mới'),
        row(field('Cỡ khung (px)', bound(sizeSel, 'v', () => {}, { options: Object.fromEntries(SIZES.map((s) => [s, `${s}×${s}`])), parse: Number })), h('button', { type: 'button', class: 'btn', onclick: () => startNew(Number(sizeSel.v)) }, '＋ Trống')),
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
          h('button', { type: 'button', class: 'btn small', title: 'Hoàn tác (Ctrl+Z)', onclick: () => undo() }, '↶'),
          h('button', { type: 'button', class: 'btn small', title: 'Làm lại (Ctrl+Y)', onclick: () => undo(doc.redo, doc.undo) }, '↷'),
        ),
        h('div', { class: 'px-stage' }, canvas),
        h('div', { class: 'toolbar small' },
          status, h('span', { class: 'spacer' }),
          h('button', { type: 'button', class: 'btn small', onclick: () => frameOps.shift(-1, 0) }, '←'),
          h('button', { type: 'button', class: 'btn small', onclick: () => frameOps.shift(1, 0) }, '→'),
          h('button', { type: 'button', class: 'btn small', onclick: () => frameOps.shift(0, -1) }, '↑'),
          h('button', { type: 'button', class: 'btn small', onclick: () => frameOps.shift(0, 1) }, '↓'),
          h('button', { type: 'button', class: 'btn small', onclick: frameOps.flip }, 'Lật ngang'),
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
        h('button', { type: 'button', class: 'btn primary', id: 'px-save', onclick: save }, doc.id ? '💾 Lưu thay đổi' : '💾 Lưu vào tài nguyên'),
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
        h('p', { class: 'muted small' }, 'Chọn thân, áo, tóc, mũ, khiên, vũ khí… Ghép xong có thể vẽ sửa tay từng điểm ảnh.'),
        partTabs, partGrid,
        h('button', { type: 'button', class: 'btn small', onclick: () => ((doc.recipe = randomRecipe()), (doc.recipe.body ??= PARTS.body.items[0]), applyRecipe(), renderParts()) }, '🎲 Ngẫu nhiên'),
        h('p', { class: 'muted small' }, 'Phụ kiện: Roguelike Characters - Kenney (CC0).'),
      ),
    );
    setColor(color);
    renderParts();
    refreshAll();
  }
  render();
}
