// Trình vẽ nhân vật: vẽ pixel nhiều khung hình (hoạt ảnh), lưu thành ảnh PNG (các khung xếp ngang)
// trong assets/sprites/, kèm file .sprite.json chứa dữ liệu để mở ra sửa tiếp.
import { api, h, toast } from '../util.js';

const SIZES = [16, 24, 32, 48, 64];
const PALETTE = [
  '#000000', '#1d2b53', '#7e2553', '#008751', '#ab5236', '#5f574f', '#c2c3c7', '#fff1e8',
  '#ff004d', '#ffa300', '#ffec27', '#00e436', '#29adff', '#83769c', '#ff77a8', '#ffccaa',
  '#291814', '#111d35', '#422136', '#125359', '#742f29', '#49333b', '#a28879', '#f3ef7d',
  '#be1250', '#ff6c24', '#a8e72e', '#00b543', '#065ab5', '#754665', '#ff6e59', '#ff9d81',
];
const MAX_UNDO = 60;

const slugify = (name) =>
  String(name).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[đĐ]/g, 'd').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'nhan-vat';

/** Nhân vật mẫu đơn giản (2 khung đi bộ) để người dùng không phải bắt đầu từ trang trắng. */
function starterFrames(w, hgt) {
  const frames = [];
  const s = w / 16;
  const skin = '#ffccaa';
  const shirt = '#29adff';
  const pants = '#1d2b53';
  const hair = '#742f29';
  for (let f = 0; f < 2; f++) {
    const px = new Array(w * hgt).fill(null);
    const rect = (x0, y0, x1, y1, color) => {
      for (let y = Math.floor(y0 * s); y < Math.floor(y1 * s); y++) {
        for (let x = Math.floor(x0 * s); x < Math.floor(x1 * s); x++) if (x >= 0 && y >= 0 && x < w && y < hgt) px[y * w + x] = color;
      }
    };
    const k = hgt / w;
    rect(5, 1 * k, 11, 2.5 * k, hair);
    rect(5, 2.5 * k, 11, 6 * k, skin);
    rect(9, 3.5 * k, 10, 4.5 * k, '#000000');
    rect(4, 6 * k, 12, 11 * k, shirt);
    rect(3, 6.5 * k, 4, 10 * k, skin);
    rect(12, 6.5 * k, 13, 10 * k, skin);
    if (f === 0) {
      rect(5, 11 * k, 7.5, 15 * k, pants);
      rect(8.5, 11 * k, 11, 15 * k, pants);
    } else {
      rect(4, 11 * k, 6.5, 14.5 * k, pants);
      rect(9.5, 11 * k, 12, 14.5 * k, pants);
    }
    frames.push(px);
  }
  return frames;
}

export function createSpriteEditor() {
  let dialog = null;
  let st = null; // trạng thái phiên vẽ
  let resolveClose = null;

  function build() {
    dialog = h('dialog', { class: 'modal sprite-modal', id: 'sprite-dialog' });
    document.body.append(dialog);
    dialog.addEventListener('close', () => {
      clearInterval(st?.previewTimer);
      resolveClose?.(st?.saved ?? null);
      resolveClose = null;
    });
    dialog.addEventListener('keydown', onKey);
  }

  function snapshot() {
    return JSON.stringify(st.frames);
  }
  function pushUndo() {
    st.undo.push(snapshot());
    if (st.undo.length > MAX_UNDO) st.undo.shift();
    st.redo = [];
  }
  function undo() {
    if (!st.undo.length) return;
    st.redo.push(snapshot());
    st.frames = JSON.parse(st.undo.pop());
    st.frame = Math.min(st.frame, st.frames.length - 1);
    refreshAll();
  }
  function redo() {
    if (!st.redo.length) return;
    st.undo.push(snapshot());
    st.frames = JSON.parse(st.redo.pop());
    refreshAll();
  }

  // ---------- vẽ lên lưới ----------
  const cur = () => st.frames[st.frame];
  function setPixel(x, y, color) {
    const half = Math.floor((st.brush - 1) / 2);
    for (let dy = 0; dy < st.brush; dy++) {
      for (let dx = 0; dx < st.brush; dx++) {
        const px = x - half + dx;
        const py = y - half + dy;
        if (px < 0 || py < 0 || px >= st.w || py >= st.h) continue;
        cur()[py * st.w + px] = color;
        if (st.mirror) cur()[py * st.w + (st.w - 1 - px)] = color;
      }
    }
  }
  function line(x0, y0, x1, y1, color) {
    const dx = Math.abs(x1 - x0);
    const dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      setPixel(x0, y0, color);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) {
        err += dy;
        x0 += sx;
      }
      if (e2 <= dx) {
        err += dx;
        y0 += sy;
      }
    }
  }
  function fill(x, y, color) {
    const px = cur();
    const target = px[y * st.w + x];
    if (target === color) return;
    const stack = [[x, y]];
    while (stack.length) {
      const [cx, cy] = stack.pop();
      if (cx < 0 || cy < 0 || cx >= st.w || cy >= st.h) continue;
      const i = cy * st.w + cx;
      if (px[i] !== target) continue;
      px[i] = color;
      stack.push([cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]);
    }
  }

  function drawPixels(ctx, pixels, scale, alpha = 1) {
    ctx.globalAlpha = alpha;
    for (let y = 0; y < st.h; y++) {
      for (let x = 0; x < st.w; x++) {
        const color = pixels[y * st.w + x];
        if (!color) continue;
        ctx.fillStyle = color;
        ctx.fillRect(x * scale, y * scale, scale, scale);
      }
    }
    ctx.globalAlpha = 1;
  }

  function paintCanvas() {
    const canvas = st.canvas;
    const area = st.area.getBoundingClientRect();
    const scale = Math.max(2, Math.floor(Math.min((area.width - 24) / st.w, (area.height - 24) / st.h)));
    st.scale = scale;
    canvas.width = st.w * scale;
    canvas.height = st.h * scale;
    const ctx = canvas.getContext('2d');
    // nền ô cờ = trong suốt
    const cell = Math.max(scale, 8);
    for (let y = 0; y < canvas.height; y += cell) {
      for (let x = 0; x < canvas.width; x += cell) {
        ctx.fillStyle = ((x + y) / cell) % 2 ? '#2a3150' : '#222842';
        ctx.fillRect(x, y, cell, cell);
      }
    }
    if (st.onion && st.frame > 0) drawPixels(ctx, st.frames[st.frame - 1], scale, 0.25);
    drawPixels(ctx, cur(), scale);
    if (scale >= 8) {
      ctx.strokeStyle = 'rgba(255,255,255,0.07)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = 0; x <= st.w; x++) {
        ctx.moveTo(x * scale + 0.5, 0);
        ctx.lineTo(x * scale + 0.5, canvas.height);
      }
      for (let y = 0; y <= st.h; y++) {
        ctx.moveTo(0, y * scale + 0.5);
        ctx.lineTo(canvas.width, y * scale + 0.5);
      }
      ctx.stroke();
    }
    if (st.mirror) {
      ctx.strokeStyle = 'rgba(255,183,3,0.6)';
      ctx.beginPath();
      ctx.moveTo(canvas.width / 2, 0);
      ctx.lineTo(canvas.width / 2, canvas.height);
      ctx.stroke();
    }
  }

  function thumb(pixels, size = 48) {
    const c = h('canvas', { width: st.w, height: st.h });
    c.style.width = `${size}px`;
    c.style.height = `${(size * st.h) / st.w}px`;
    drawPixels(c.getContext('2d'), pixels, 1);
    return c;
  }

  function refreshFrames() {
    st.framesHost.replaceChildren(
      ...st.frames.map((pixels, index) =>
        h('button', { class: `frame${index === st.frame ? ' active' : ''}`, type: 'button', title: `Khung ${index + 1}`, onclick: () => ((st.frame = index), refreshAll()) },
          thumb(pixels), h('span', {}, String(index + 1)))),
    );
  }

  function refreshPalette() {
    st.paletteHost.replaceChildren(
      ...PALETTE.map((color) => h('button', { class: `swatch-btn${color === st.color ? ' active' : ''}`, type: 'button', style: `background:${color}`, title: color, onclick: () => setColor(color) })),
    );
    st.colorInput.value = st.color;
  }
  function setColor(color) {
    st.color = color;
    if (st.tool === 'eraser' || st.tool === 'picker') setTool('pencil');
    refreshPalette();
  }
  function setTool(tool) {
    st.tool = tool;
    for (const button of st.toolButtons) button.classList.toggle('active', button.dataset.tool === tool);
  }

  function refreshAll() {
    paintCanvas();
    refreshFrames();
  }

  function startPreview() {
    clearInterval(st.previewTimer);
    let i = 0;
    const tick = () => {
      const ctx = st.preview.getContext('2d');
      st.preview.width = st.w;
      st.preview.height = st.h;
      ctx.clearRect(0, 0, st.w, st.h);
      drawPixels(ctx, st.frames[i % st.frames.length], 1);
      i++;
    };
    tick();
    st.previewTimer = setInterval(tick, 1000 / Math.max(1, st.fps));
  }

  // ---------- chuột ----------
  function cellAt(event) {
    const rect = st.canvas.getBoundingClientRect();
    return {
      x: Math.floor(((event.clientX - rect.left) / rect.width) * st.w),
      y: Math.floor(((event.clientY - rect.top) / rect.height) * st.h),
    };
  }
  function onPointerDown(event) {
    event.preventDefault();
    st.canvas.setPointerCapture(event.pointerId);
    const { x, y } = cellAt(event);
    if (x < 0 || y < 0 || x >= st.w || y >= st.h) return;
    const tool = event.button === 2 ? 'eraser' : st.tool;
    if (tool === 'picker') {
      const color = cur()[y * st.w + x];
      if (color) setColor(color);
      return;
    }
    pushUndo();
    if (tool === 'fill') {
      fill(x, y, st.color);
      refreshAll();
      return;
    }
    st.stroke = { tool, x, y };
    setPixel(x, y, tool === 'eraser' ? null : st.color);
    paintCanvas();
  }
  function onPointerMove(event) {
    if (!st.stroke) return;
    const { x, y } = cellAt(event);
    line(st.stroke.x, st.stroke.y, Math.max(0, Math.min(st.w - 1, x)), Math.max(0, Math.min(st.h - 1, y)), st.stroke.tool === 'eraser' ? null : st.color);
    st.stroke.x = Math.max(0, Math.min(st.w - 1, x));
    st.stroke.y = Math.max(0, Math.min(st.h - 1, y));
    paintCanvas();
  }
  function onPointerUp() {
    if (!st.stroke) return;
    st.stroke = null;
    refreshFrames();
  }

  function onKey(event) {
    if (!st || event.target.tagName === 'INPUT') return;
    const ctrl = event.ctrlKey || event.metaKey;
    if (ctrl && event.key.toLowerCase() === 'z') {
      event.preventDefault();
      if (event.shiftKey) redo();
      else undo();
    } else if (ctrl && event.key.toLowerCase() === 'y') {
      event.preventDefault();
      redo();
    } else if (!ctrl) {
      const tool = { b: 'pencil', e: 'eraser', g: 'fill', i: 'picker' }[event.key.toLowerCase()];
      if (tool) setTool(tool);
    }
  }

  // ---------- khung hình ----------
  function addFrame() {
    pushUndo();
    st.frames.splice(st.frame + 1, 0, [...cur()]);
    st.frame++;
    refreshAll();
    startPreview();
  }
  function deleteFrame() {
    if (st.frames.length <= 1) return;
    pushUndo();
    st.frames.splice(st.frame, 1);
    st.frame = Math.max(0, st.frame - 1);
    refreshAll();
    startPreview();
  }
  function moveFrame(dir) {
    const to = st.frame + dir;
    if (to < 0 || to >= st.frames.length) return;
    pushUndo();
    [st.frames[st.frame], st.frames[to]] = [st.frames[to], st.frames[st.frame]];
    st.frame = to;
    refreshAll();
  }
  function resize(size) {
    if (st.frames.some((f) => f.some(Boolean)) && !confirm('Đổi kích thước sẽ xoá hình đang vẽ. Tiếp tục?')) {
      st.sizeSelect.value = String(st.w);
      return;
    }
    st.w = st.h = size;
    st.frames = [new Array(size * size).fill(null)];
    st.frame = 0;
    st.undo = [];
    refreshAll();
    startPreview();
  }

  // ---------- lưu ----------
  async function save() {
    const name = st.nameInput.value.trim() || 'Nhân vật';
    const sheet = document.createElement('canvas');
    sheet.width = st.w * st.frames.length;
    sheet.height = st.h;
    const ctx = sheet.getContext('2d');
    st.frames.forEach((pixels, index) => {
      for (let y = 0; y < st.h; y++) {
        for (let x = 0; x < st.w; x++) {
          const color = pixels[y * st.w + x];
          if (!color) continue;
          ctx.fillStyle = color;
          ctx.fillRect(index * st.w + x, y, 1, 1);
        }
      }
    });
    const base64 = sheet.toDataURL('image/png').split(',')[1];
    let path = st.path;
    if (!path) {
      const base = `assets/sprites/${slugify(name)}`;
      path = `${base}.png`;
      for (let n = 2; st.existing.has(path); n++) path = `${base}-${n}.png`;
    }
    const palette = [...new Set(st.frames.flat().filter(Boolean))];
    const index = new Map(palette.map((color, i) => [color, i + 1]));
    const meta = { format: 1, name, width: st.w, height: st.h, fps: st.fps, palette, frames: st.frames.map((f) => f.map((c) => (c ? index.get(c) : 0))) };
    try {
      await api.files.writeImage(st.projectId, path, base64);
      await api.files.write(st.projectId, path.replace(/\.png$/, '.sprite.json'), `${JSON.stringify(meta)}\n`);
    } catch (err) {
      toast(`Không lưu được hình: ${err.message}`, { bad: true });
      return;
    }
    st.saved = { path, name, frameWidth: st.w, frameHeight: st.h, frames: st.frames.length, fps: st.fps };
    dialog.close();
  }

  /**
   * Mở trình vẽ. `path` = hình có sẵn để sửa (null = vẽ mới). `existing` = các đường dẫn ảnh đã có (để không ghi đè).
   * Trả về thông tin hình đã lưu, hoặc null nếu người dùng đóng mà không lưu.
   */
  async function open({ projectId, path = null, existing = new Set() }) {
    if (!dialog) build();
    st = {
      projectId,
      path,
      existing,
      w: 32,
      h: 32,
      frames: [new Array(32 * 32).fill(null)],
      frame: 0,
      tool: 'pencil',
      color: '#29adff',
      brush: 1,
      mirror: false,
      onion: true,
      fps: 8,
      undo: [],
      redo: [],
      saved: null,
      name: 'Nhân vật',
    };
    if (path) {
      try {
        const meta = JSON.parse(await api.files.read(projectId, path.replace(/\.png$/, '.sprite.json')));
        st.w = meta.width;
        st.h = meta.height;
        st.fps = meta.fps ?? 8;
        st.name = meta.name ?? st.name;
        st.frames = meta.frames.map((frame) => frame.map((i) => (i ? meta.palette[i - 1] : null)));
      } catch (err) {
        toast(`Không mở được dữ liệu hình: ${err.message}`, { bad: true });
        return null;
      }
    }

    st.canvas = h('canvas', { class: 'pixel-canvas' });
    st.canvas.addEventListener('pointerdown', onPointerDown);
    st.canvas.addEventListener('pointermove', onPointerMove);
    st.canvas.addEventListener('pointerup', onPointerUp);
    st.canvas.addEventListener('pointercancel', onPointerUp);
    st.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    st.area = h('div', { class: 'pixel-area' }, st.canvas);
    st.preview = h('canvas', { class: 'pixel-preview' });
    st.framesHost = h('div', { class: 'frames' });
    st.paletteHost = h('div', { class: 'palette-grid' });
    st.colorInput = h('input', { type: 'color', value: st.color, oninput: (e) => setColor(e.target.value) });
    st.nameInput = h('input', { type: 'text', value: st.name, maxLength: 40 });
    st.sizeSelect = h('select', { disabled: Boolean(path), onchange: (e) => resize(Number(e.target.value)) }, ...SIZES.map((s) => h('option', { value: s }, `${s} × ${s}`)));
    st.sizeSelect.value = String(st.w);

    const tool = (id, icon, label) => h('button', { class: 'tool-btn', type: 'button', dataset: { tool: id }, title: label, onclick: () => setTool(id) }, icon);
    st.toolButtons = [tool('pencil', '✏', 'Bút (B)'), tool('eraser', '⌫', 'Tẩy (E) - hoặc bấm chuột phải'), tool('fill', '🪣', 'Đổ màu (G)'), tool('picker', '💧', 'Hút màu (I)')];
    const toggle = (label, key, onChange) => {
      const input = h('input', { type: 'checkbox', checked: st[key], onchange: (e) => ((st[key] = e.target.checked), onChange?.(), paintCanvas()) });
      return h('label', { class: 'check' }, input, label);
    };
    const brushSelect = h('select', { onchange: (e) => (st.brush = Number(e.target.value)) }, h('option', { value: 1 }, 'Cọ 1'), h('option', { value: 2 }, 'Cọ 2'), h('option', { value: 3 }, 'Cọ 3'));
    const fpsInput = h('input', { type: 'number', min: 1, max: 30, value: st.fps, onchange: (e) => ((st.fps = Math.max(1, Math.min(30, Number(e.target.value) || 8))), startPreview()) });

    dialog.replaceChildren(
      h('header', { class: 'modal-head' },
        h('h2', {}, path ? 'Sửa nhân vật' : 'Vẽ nhân vật'),
        h('div', { class: 'row grow-row' }, h('span', { class: 'hint' }, 'Tên'), st.nameInput, h('span', { class: 'hint' }, 'Kích thước'), st.sizeSelect),
        h('button', { class: 'icon-btn', type: 'button', onclick: () => dialog.close() }, '✕'),
      ),
      h('div', { class: 'sprite-body' },
        h('div', { class: 'sprite-tools' }, ...st.toolButtons, h('hr'), brushSelect, toggle('Đối xứng', 'mirror'), toggle('Hiện khung trước', 'onion'),
          h('hr'),
          h('button', { class: 'btn small', type: 'button', title: 'Đổ một nhân vật mẫu để sửa tiếp', onclick: () => {
            if (st.frames.some((f) => f.some(Boolean)) && !confirm('Thay hình đang vẽ bằng nhân vật mẫu?')) return;
            pushUndo();
            st.frames = starterFrames(st.w, st.h);
            st.frame = 0;
            refreshAll();
            startPreview();
          } }, 'Dùng mẫu'),
          h('button', { class: 'btn small', type: 'button', title: 'Hoàn tác (Ctrl+Z)', onclick: undo }, '↶'),
          h('button', { class: 'btn small', type: 'button', title: 'Làm lại (Ctrl+Y)', onclick: redo }, '↷'),
        ),
        st.area,
        h('div', { class: 'sprite-side' },
          h('h4', {}, 'Màu'), st.paletteHost, h('div', { class: 'row' }, st.colorInput, h('span', { class: 'hint' }, 'Màu khác')),
          h('h4', {}, 'Xem hoạt ảnh'), h('div', { class: 'preview-box' }, st.preview),
          h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Khung hình mỗi giây'), fpsInput),
          h('p', { class: 'hint' }, 'Nhiều khung = hoạt ảnh (ví dụ 2 khung bước chân). Trong game, hoạt ảnh chạy khi nhân vật di chuyển.'),
        ),
      ),
      h('div', { class: 'sprite-frames' },
        st.framesHost,
        h('div', { class: 'frame-actions' },
          h('button', { class: 'btn small', type: 'button', onclick: addFrame }, '＋ Thêm khung'),
          h('button', { class: 'btn small', type: 'button', onclick: () => moveFrame(-1) }, '◀'),
          h('button', { class: 'btn small', type: 'button', onclick: () => moveFrame(1) }, '▶'),
          h('button', { class: 'btn small', type: 'button', onclick: deleteFrame }, 'Xoá khung'),
          h('div', { class: 'spacer' }),
          h('button', { class: 'btn', type: 'button', onclick: () => dialog.close() }, 'Huỷ'),
          h('button', { class: 'btn primary', type: 'button', id: 'sprite-save', onclick: save }, 'Lưu nhân vật'),
        ),
      ),
    );
    setTool('pencil');
    refreshPalette();
    dialog.showModal();
    requestAnimationFrame(() => {
      refreshAll();
      startPreview();
    });
    return new Promise((resolve) => {
      resolveClose = resolve;
    });
  }

  return { open };
}
