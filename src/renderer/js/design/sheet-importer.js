// Nhập nhân vật có sẵn (ví dụ tải từ OpenGameArt, itch.io, Kenney, Kaggle):
//  - một ảnh spritesheet (nhiều khung xếp theo lưới) -> chọn số cột / hàng, hàng dùng làm hoạt ảnh;
//  - nhiều ảnh khung rời (idle_1.png, idle_2.png...) -> ghép thành một dải khung.
// Kết quả là ảnh trong assets/ kèm file <tên>.sheet.json (cách cắt khung + tác giả / giấy phép).
import { api, h, toast } from '../util.js';

export const LICENSES = {
  '': 'Chưa rõ - hãy kiểm tra trước khi phát hành',
  CC0: 'CC0 - dùng tự do, không cần ghi tên',
  'CC-BY-4.0': 'CC-BY 4.0 - phải ghi tên tác giả',
  'CC-BY-3.0': 'CC-BY 3.0 - phải ghi tên tác giả',
  'CC-BY-SA': 'CC-BY-SA - ghi tên, chia sẻ cùng giấy phép',
  'OGA-BY': 'OGA-BY - phải ghi tên tác giả',
  GPL: 'GPL - xem điều khoản',
  own: 'Tự tôi làm',
  other: 'Khác (ghi rõ ở phần nguồn)',
};
const IMAGE = /\.(png|jpe?g|webp|gif|bmp)$/i;

const slugify = (name) =>
  String(name).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[đĐ]/g, 'd').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'nhan-vat';
const naturalSort = (a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });
const sidecarOf = (imagePath) => imagePath.replace(/\.[^./]+$/, '.sheet.json');

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous'; // máy chủ xem thử cho phép, để canvas đọc được điểm ảnh khi ghép
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Không mở được ảnh ${url.split('?')[0].split('/').pop()}`));
    img.src = url;
  });
}

/** Đoán lưới khung: dải ngang các khung vuông là phổ biến nhất. */
function guessGrid(w, hgt) {
  if (hgt > 0 && w % hgt === 0 && w / hgt <= 64) return { cols: w / hgt, rows: 1 };
  if (w > 0 && hgt % w === 0 && hgt / w <= 64) return { cols: 1, rows: hgt / w };
  for (const size of [128, 96, 64, 48, 32, 24, 16]) {
    if (w % size === 0 && hgt % size === 0 && w / size <= 32 && hgt / size <= 32) return { cols: w / size, rows: hgt / size };
  }
  return { cols: 1, rows: 1 };
}

/**
 * Ghép các ảnh khung (đã nằm trong dự án) thành một dải PNG trong assets/sprites/ và ghi .sheet.json.
 * Dùng cho thư viện (nhân vật 4 hướng) - không cần mở hộp thoại.
 */
export async function composeAndSave({ projectId, assetUrl, paths, name, credit, directions, existing, removeSources = true, fps = 8 }) {
  const images = await Promise.all(paths.map((p) => loadImage(assetUrl(p))));
  const w = Math.max(...images.map((img) => img.naturalWidth));
  const hgt = Math.max(...images.map((img) => img.naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = w * images.length;
  canvas.height = hgt;
  const ctx = canvas.getContext('2d');
  images.forEach((img, i) => ctx.drawImage(img, i * w + Math.floor((w - img.naturalWidth) / 2), hgt - img.naturalHeight));
  const base = `assets/sprites/${slugify(name)}`;
  let imagePath = `${base}.png`;
  for (let n = 2; existing.has(imagePath); n++) imagePath = `${base}-${n}.png`;
  existing.add(imagePath);
  await api.files.writeImage(projectId, imagePath, canvas.toDataURL('image/png').split(',')[1]);
  const meta = {
    format: 1,
    kind: 'sheet',
    name,
    image: imagePath.split('/').pop(),
    frameWidth: w,
    frameHeight: hgt,
    columns: images.length,
    rows: 1,
    startFrame: directions ? directions.down : 0,
    frames: directions ? 1 : images.length,
    fps,
    ...(directions ? { directions } : {}),
    credit: credit ?? {},
  };
  await api.files.write(projectId, sidecarOf(imagePath), `${JSON.stringify(meta, null, 2)}\n`);
  if (removeSources) for (const p of paths) await api.files.remove(projectId, p).catch(() => {});
  return { path: imagePath, name, frameWidth: w, frameHeight: hgt, frames: meta.frames, startFrame: meta.startFrame, fps, directions };
}

export function createSheetImporter() {
  let dialog = null;
  let resolveClose = null;
  let st = null;

  function build() {
    dialog = h('dialog', { class: 'modal sprite-modal', id: 'sheet-dialog' });
    document.body.append(dialog);
    dialog.addEventListener('close', () => {
      clearInterval(st?.timer);
      resolveClose?.(st?.saved ?? null);
      resolveClose = null;
    });
  }

  const frameW = () => Math.floor(st.sheetW / st.cols);
  const frameH = () => Math.floor(st.sheetH / st.rows);

  function drawSheet() {
    const canvas = st.canvas;
    const area = st.area.getBoundingClientRect();
    const scale = Math.max(0.1, Math.min((area.width - 24) / st.sheetW, (area.height - 24) / st.sheetH, 8));
    canvas.width = Math.round(st.sheetW * scale);
    canvas.height = Math.round(st.sheetH * scale);
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = scale < 1;
    ctx.drawImage(st.sheet, 0, 0, canvas.width, canvas.height);
    const fw = frameW() * scale;
    const fh = frameH() * scale;
    // khung được dùng
    ctx.fillStyle = 'rgba(109,141,255,0.22)';
    for (let i = 0; i < st.frames; i++) {
      const index = st.start + i;
      ctx.fillRect((index % st.cols) * fw, Math.floor(index / st.cols) * fh, fw, fh);
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let c = 0; c <= st.cols; c++) {
      ctx.moveTo(Math.round(c * fw) + 0.5, 0);
      ctx.lineTo(Math.round(c * fw) + 0.5, canvas.height);
    }
    for (let r = 0; r <= st.rows; r++) {
      ctx.moveTo(0, Math.round(r * fh) + 0.5);
      ctx.lineTo(canvas.width, Math.round(r * fh) + 0.5);
    }
    ctx.stroke();
    st.scale = scale;
  }

  function startPreview() {
    clearInterval(st.timer);
    let i = 0;
    const tick = () => {
      const fw = frameW();
      const fh = frameH();
      const c = st.preview;
      c.width = fw;
      c.height = fh;
      const ctx = c.getContext('2d');
      ctx.imageSmoothingEnabled = false;
      const index = st.start + (i % Math.max(1, st.frames));
      ctx.clearRect(0, 0, fw, fh);
      ctx.drawImage(st.sheet, (index % st.cols) * fw, Math.floor(index / st.cols) * fh, fw, fh, 0, 0, fw, fh);
      i++;
    };
    tick();
    st.timer = setInterval(tick, 1000 / Math.max(1, st.fps));
  }

  function refresh() {
    st.cols = Math.max(1, Math.min(64, Math.round(st.cols)));
    st.rows = Math.max(1, Math.min(64, Math.round(st.rows)));
    const total = st.cols * st.rows;
    st.start = Math.max(0, Math.min(total - 1, st.start));
    st.frames = Math.max(1, Math.min(total - st.start, st.frames));
    st.info.textContent = `Mỗi khung ${frameW()} × ${frameH()} px · dùng khung ${st.start + 1}–${st.start + st.frames} / ${total}`;
    st.inputs.cols.value = st.cols;
    st.inputs.rows.value = st.rows;
    st.inputs.start.value = st.start + 1;
    st.inputs.frames.value = st.frames;
    drawSheet();
    startPreview();
  }

  /** Ghép nhiều ảnh khung rời thành một dải ngang (căn giữa, đáy thẳng hàng). */
  function compose(images) {
    const w = Math.max(...images.map((img) => img.naturalWidth));
    const hgt = Math.max(...images.map((img) => img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = w * images.length;
    canvas.height = hgt;
    const ctx = canvas.getContext('2d');
    images.forEach((img, i) => ctx.drawImage(img, i * w + Math.floor((w - img.naturalWidth) / 2), hgt - img.naturalHeight));
    return canvas;
  }

  async function save() {
    const name = st.nameInput.value.trim() || 'Nhân vật';
    let imagePath = st.imagePath;
    try {
      if (st.composed) {
        const base64 = st.sheet.toDataURL('image/png').split(',')[1];
        const base = `assets/sprites/${slugify(name)}`;
        imagePath = `${base}.png`;
        for (let n = 2; st.existing.has(imagePath); n++) imagePath = `${base}-${n}.png`;
        await api.files.writeImage(st.projectId, imagePath, base64);
        // các ảnh khung rời đã ghép xong - xoá bản sao vừa nhập vào dự án
        for (const frame of st.framePaths) await api.files.remove(st.projectId, frame).catch(() => {});
      }
      const meta = {
        format: 1,
        kind: 'sheet',
        name,
        image: imagePath.split('/').pop(),
        frameWidth: frameW(),
        frameHeight: frameH(),
        columns: st.cols,
        rows: st.rows,
        startFrame: st.start,
        frames: st.frames,
        fps: st.fps,
        credit: { author: st.author.value.trim(), license: st.license.value, source: st.source.value.trim() },
      };
      await api.files.write(st.projectId, sidecarOf(imagePath), `${JSON.stringify(meta, null, 2)}\n`);
      st.saved = { path: imagePath, name, frameWidth: meta.frameWidth, frameHeight: meta.frameHeight, frames: meta.frames, startFrame: meta.startFrame, fps: meta.fps };
      dialog.close();
    } catch (err) {
      toast(`Không lưu được: ${err.message}`, { bad: true });
    }
  }

  /**
   * images: đường dẫn ảnh vừa nhập (1 ảnh = spritesheet; nhiều ảnh = các khung rời).
   * editPath: sửa lại cách cắt của một spritesheet đã nhập trước đó.
   */
  async function open({ projectId, assetUrl, images = [], editPath = null, existing = new Set(), credit = null }) {
    if (!dialog) build();
    const paths = editPath ? [editPath] : images.filter((p) => IMAGE.test(p)).sort(naturalSort);
    if (!paths.length) {
      toast('Hãy chọn file ảnh PNG / JPG / WEBP.', { bad: true });
      return null;
    }
    let loaded;
    try {
      loaded = await Promise.all(paths.map((p) => loadImage(assetUrl(p))));
    } catch (err) {
      toast(err.message, { bad: true });
      return null;
    }
    let meta = null;
    if (editPath) {
      try {
        meta = JSON.parse(await api.files.read(projectId, sidecarOf(editPath)));
      } catch {
        meta = null;
      }
    }
    const composed = paths.length > 1;
    const sheet = composed ? compose(loaded) : loaded[0];
    const sheetW = composed ? sheet.width : sheet.naturalWidth;
    const sheetH = composed ? sheet.height : sheet.naturalHeight;
    const grid = composed ? { cols: paths.length, rows: 1 } : meta ? { cols: meta.columns, rows: meta.rows } : guessGrid(sheetW, sheetH);
    const baseName = paths[0].split('/').pop().replace(/\.[^.]+$/, '').replace(/[-_ ]?\d+$/, '').replace(/[-_]+/g, ' ').trim();
    st = {
      projectId,
      existing,
      composed,
      framePaths: composed ? paths : [],
      imagePath: composed ? null : paths[0],
      sheet, // canvas (khi ghép) hoặc ảnh gốc
      sheetW,
      sheetH,
      cols: grid.cols,
      rows: grid.rows,
      start: meta?.startFrame ?? 0,
      frames: meta?.frames ?? grid.cols,
      fps: meta?.fps ?? 8,
      saved: null,
    };
    st.canvas = h('canvas', { class: 'pixel-canvas sheet-canvas' });
    st.area = h('div', { class: 'pixel-area' }, st.canvas);
    st.preview = h('canvas', { class: 'pixel-preview' });
    st.info = h('p', { class: 'hint' });
    const num = (key, label, attrs, onChange) => {
      const input = h('input', { type: 'number', ...attrs, onchange: (e) => (onChange(Number(e.target.value)), refresh()) });
      st.inputs[key] = input;
      return h('label', { class: 'field' }, h('span', { class: 'field-label' }, label), input);
    };
    st.inputs = {};
    st.nameInput = h('input', { type: 'text', value: meta?.name ?? (baseName || 'Nhân vật'), maxLength: 40 });
    st.author = h('input', { type: 'text', value: meta?.credit?.author ?? credit?.author ?? '', placeholder: 'Tên tác giả' });
    st.source = h('input', { type: 'text', value: meta?.credit?.source ?? credit?.source ?? '', placeholder: 'https://opengameart.org/...' });
    st.license = h('select', {}, ...Object.entries(LICENSES).map(([value, label]) => h('option', { value }, label)));
    const presetLicense = meta?.credit?.license ?? credit?.license ?? '';
    if (presetLicense && !LICENSES[presetLicense]) st.license.append(h('option', { value: presetLicense }, presetLicense));
    st.license.value = presetLicense;
    const licenseHint = h('p', { class: 'hint' });
    const updateLicenseHint = () => {
      const v = st.license.value;
      licenseHint.textContent = !v
        ? 'Chỉ dùng tài nguyên bạn được phép dùng. Trang tải về luôn ghi giấy phép (License).'
        : /BY|GPL|SA/.test(v)
          ? 'Khi xuất game, TG Studio tự thêm tên tác giả vào file CREDITS.txt.'
          : '';
    };
    st.license.addEventListener('change', updateLicenseHint);
    updateLicenseHint();

    // Bấm vào một ô trên ảnh để bắt đầu hoạt ảnh từ hàng chứa ô đó.
    st.canvas.addEventListener('click', (event) => {
      const rect = st.canvas.getBoundingClientRect();
      const col = Math.floor(((event.clientX - rect.left) / rect.width) * st.cols);
      const row = Math.floor(((event.clientY - rect.top) / rect.height) * st.rows);
      st.start = row * st.cols + (event.shiftKey ? col : 0);
      st.frames = event.shiftKey ? st.frames : st.cols;
      refresh();
    });

    dialog.replaceChildren(
      h('header', { class: 'modal-head' },
        h('h2', {}, editPath ? 'Sửa cách cắt khung' : composed ? `Ghép ${paths.length} ảnh thành hoạt ảnh` : 'Nhập nhân vật từ spritesheet'),
        h('div', { class: 'row grow-row' }, h('span', { class: 'hint' }, 'Tên'), st.nameInput),
        h('button', { class: 'icon-btn', type: 'button', onclick: () => dialog.close() }, '✕'),
      ),
      h('div', { class: 'sheet-body' },
        st.area,
        h('div', { class: 'sprite-side' },
          h('h4', {}, 'Cắt khung'),
          h('div', { class: 'field-pair' },
            num('cols', 'Số cột', { min: 1, max: 64, disabled: composed }, (v) => (st.cols = v)),
            num('rows', 'Số hàng', { min: 1, max: 64, disabled: composed }, (v) => (st.rows = v)),
          ),
          h('div', { class: 'field-pair' },
            num('start', 'Bắt đầu từ khung', { min: 1 }, (v) => (st.start = v - 1)),
            num('frames', 'Số khung', { min: 1 }, (v) => (st.frames = v)),
          ),
          st.info,
          h('p', { class: 'hint' }, 'Bấm vào một hàng trên ảnh để dùng hàng đó làm hoạt ảnh (Shift+bấm để bắt đầu từ đúng ô đó).'),
          h('h4', {}, 'Xem hoạt ảnh'),
          h('div', { class: 'preview-box' }, st.preview),
          h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Khung hình mỗi giây'),
            h('input', { type: 'number', min: 1, max: 30, value: st.fps, onchange: (e) => ((st.fps = Math.max(1, Math.min(30, Number(e.target.value) || 8))), startPreview()) })),
          h('h4', {}, 'Nguồn & giấy phép'),
          h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Giấy phép'), st.license),
          licenseHint,
          h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Tác giả'), st.author),
          h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Link nguồn'), st.source),
        ),
      ),
      h('div', { class: 'sprite-frames' },
        h('div', { class: 'frame-actions' },
          h('div', { class: 'spacer' }),
          h('button', { class: 'btn', type: 'button', onclick: () => dialog.close() }, 'Huỷ'),
          h('button', { class: 'btn primary', type: 'button', id: 'sheet-save', onclick: save }, editPath ? 'Lưu' : 'Thêm nhân vật'),
        ),
      ),
    );
    dialog.showModal();
    requestAnimationFrame(refresh);
    const result = await new Promise((resolve) => {
      resolveClose = resolve;
    });
    // Huỷ khi đang ghép khung rời: xoá các bản sao vừa nhập.
    if (!result && composed) for (const frame of paths) await api.files.remove(projectId, frame).catch(() => {});
    return result;
  }

  return { open };
}
