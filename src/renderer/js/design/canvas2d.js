// Khung màn chơi 2D của trình thiết kế: vẽ màn chơi, chọn / kéo / đổi kích thước / xoay vật thể,
// cuộn và phóng to, nhận vật thể kéo từ kho.
import { BEHAVIORS } from '/tg-runtime/catalog.js';
import { drawLook } from './draw2d.js';

const HANDLE = 7; // bán kính vùng bấm của tay nắm (pixel màn hình)
const MIN_SIZE = 4;

export function createCanvas2D({ host, store, assetUrl, prefs }) {
  const canvas = document.createElement('canvas');
  canvas.className = 'design-canvas';
  canvas.tabIndex = 0;
  host.append(canvas);
  const ctx = canvas.getContext('2d');

  let zoom = 1;
  let camX = 0; // toạ độ thế giới ở góc trên-trái khung
  let camY = 0;
  let dpr = window.devicePixelRatio || 1;
  let drag = null;
  let hoverId = null;
  let spaceDown = false;
  let queued = false;
  const images = new Map();
  const boxes = new Map(); // id -> kích thước đo được (cho chữ)

  // ---------- toạ độ ----------
  const toScreen = (x, y) => ({ x: (x - camX) * zoom, y: (y - camY) * zoom });
  const toWorld = (sx, sy) => ({ x: sx / zoom + camX, y: sy / zoom + camY });
  function clientToWorld(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    return toWorld(clientX - rect.left, clientY - rect.top);
  }
  const rad = (deg) => (deg * Math.PI) / 180;
  const rotate = (x, y, angle) => ({ x: x * Math.cos(angle) - y * Math.sin(angle), y: x * Math.sin(angle) + y * Math.cos(angle) });
  const sizeOf = (e) => (e.look?.kind === 'text' ? boxes.get(e.id) ?? { w: e.width, h: e.height } : { w: e.width, h: e.height });

  function image(path) {
    const url = assetUrl(path);
    let entry = images.get(url);
    if (!entry) {
      const img = new Image();
      entry = { img, ready: false };
      img.onload = () => {
        entry.ready = true;
        redraw();
      };
      img.onerror = () => {
        entry.failed = true;
      };
      img.src = url;
      images.set(url, entry);
    }
    return entry.ready ? entry.img : null;
  }

  // ---------- vẽ ----------
  function redraw() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(draw);
  }

  function draw() {
    queued = false;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#070a14';
    ctx.fillRect(0, 0, width, height);
    const doc = store.doc;
    const scene = store.scene();
    if (!doc || !scene) return;
    const sw = scene.width ?? doc.settings.width;
    const sh = scene.height ?? doc.settings.height;

    ctx.save();
    ctx.translate(-camX * zoom, -camY * zoom);
    ctx.scale(zoom, zoom);

    // nền màn chơi
    ctx.fillStyle = scene.background ?? '#000';
    ctx.fillRect(0, 0, sw, sh);

    // lưới
    const grid = prefs.grid;
    if (prefs.showGrid && grid * zoom >= 6) {
      ctx.beginPath();
      ctx.lineWidth = 1 / zoom;
      ctx.strokeStyle = 'rgba(255,255,255,0.06)';
      const x0 = Math.max(0, Math.floor(camX / grid) * grid);
      const y0 = Math.max(0, Math.floor(camY / grid) * grid);
      const x1 = Math.min(sw, camX + width / zoom);
      const y1 = Math.min(sh, camY + height / zoom);
      for (let x = x0; x <= x1; x += grid) {
        ctx.moveTo(x, Math.max(0, camY));
        ctx.lineTo(x, y1);
      }
      for (let y = y0; y <= y1; y += grid) {
        ctx.moveTo(Math.max(0, camX), y);
        ctx.lineTo(x1, y);
      }
      ctx.stroke();
    }

    // vật thể
    for (const e of scene.entities) {
      ctx.save();
      ctx.translate(e.x, e.y);
      ctx.rotate(rad(e.rotation ?? 0));
      ctx.globalAlpha = e.hidden || e.template ? 0.55 : 1;
      const box = drawLook(ctx, e, image);
      if (e.look?.kind === 'text') boxes.set(e.id, box);
      ctx.globalAlpha = 1;
      if (e.hidden || e.template) {
        ctx.setLineDash([6 / zoom, 4 / zoom]);
        ctx.lineWidth = 1.5 / zoom;
        ctx.strokeStyle = e.template ? '#ffb703' : 'rgba(255,255,255,0.6)';
        ctx.strokeRect(-box.w / 2, -box.h / 2, box.w, box.h);
        ctx.setLineDash([]);
      }
      ctx.restore();
    }

    // khung hình camera ban đầu
    ctx.setLineDash([10 / zoom, 6 / zoom]);
    ctx.lineWidth = 1.5 / zoom;
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.strokeRect(0, 0, doc.settings.width, doc.settings.height);
    ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(109,141,255,0.5)';
    ctx.strokeRect(0, 0, sw, sh);
    ctx.restore();

    // nhãn trong không gian màn hình
    ctx.font = '11px system-ui, sans-serif';
    ctx.textBaseline = 'bottom';
    for (const e of scene.entities) {
      const { w, h } = sizeOf(e);
      const icons = (e.behaviors ?? []).map((b) => BEHAVIORS[b.type]?.icon).filter(Boolean).join('');
      const label = e.template ? `MẪU · ${e.name}` : icons;
      if (!label || zoom < 0.35) continue;
      const p = toScreen(e.x - w / 2, e.y - h / 2);
      ctx.fillStyle = e.template ? '#ffb703' : 'rgba(255,255,255,0.75)';
      ctx.fillText(label, p.x, p.y - 2);
    }

    const hover = hoverId && hoverId !== store.selectedId ? store.entity(hoverId) : null;
    if (hover) outline(hover, 'rgba(255,255,255,0.45)', false);
    const selected = store.selected();
    if (selected) outline(selected, '#6d8dff', !selected.locked && !store.locked);
  }

  function corners(e) {
    const { w, h } = sizeOf(e);
    const a = rad(e.rotation ?? 0);
    return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => {
      const p = rotate((sx * w) / 2, (sy * h) / 2, a);
      return toScreen(e.x + p.x, e.y + p.y);
    });
  }

  function handlesOf(e) {
    const { w, h } = sizeOf(e);
    const a = rad(e.rotation ?? 0);
    const list = [];
    // Vật thể nhỏ trên màn hình: tay nắm sẽ che kín nó, nên chỉ cho kéo di chuyển (phóng to để đổi kích thước).
    const resizable = e.look?.kind !== 'text' && w * zoom >= 22 && h * zoom >= 22;
    if (resizable) {
      for (const sx of [-1, 0, 1]) {
        for (const sy of [-1, 0, 1]) {
          if (!sx && !sy) continue;
          const p = rotate((sx * w) / 2, (sy * h) / 2, a);
          list.push({ kind: 'resize', sx, sy, ...toScreen(e.x + p.x, e.y + p.y) });
        }
      }
    }
    if (w * zoom >= 10 && h * zoom >= 10) {
      const top = rotate(0, -h / 2 - 26 / zoom, a);
      list.push({ kind: 'rotate', ...toScreen(e.x + top.x, e.y + top.y) });
    }
    return list;
  }

  function outline(e, color, withHandles) {
    const pts = corners(e);
    ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.closePath();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = color;
    ctx.stroke();
    if (!withHandles) return;
    const handles = handlesOf(e);
    const rot = handles.find((hd) => hd.kind === 'rotate');
    if (!rot) return;
    const topMid = toScreen(...(() => {
      const { h } = sizeOf(e);
      const p = rotate(0, -h / 2, rad(e.rotation ?? 0));
      return [e.x + p.x, e.y + p.y];
    })());
    ctx.beginPath();
    ctx.moveTo(topMid.x, topMid.y);
    ctx.lineTo(rot.x, rot.y);
    ctx.stroke();
    for (const hd of handles) {
      ctx.beginPath();
      if (hd.kind === 'rotate') ctx.arc(hd.x, hd.y, 5, 0, Math.PI * 2);
      else ctx.rect(hd.x - 4, hd.y - 4, 8, 8);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.stroke();
    }
  }

  // ---------- chọn ----------
  function hitEntity(wx, wy) {
    const scene = store.scene();
    if (!scene) return null;
    for (let i = scene.entities.length - 1; i >= 0; i--) {
      const e = scene.entities[i];
      const { w, h } = sizeOf(e);
      const p = rotate(wx - e.x, wy - e.y, -rad(e.rotation ?? 0));
      const pad = Math.max(0, 4 / zoom - Math.min(w, h) / 2); // vật thể rất nhỏ vẫn bấm được
      if (Math.abs(p.x) <= w / 2 + pad && Math.abs(p.y) <= h / 2 + pad) return e;
    }
    return null;
  }

  function hitHandle(sx, sy) {
    const e = store.selected();
    if (!e || e.locked || store.locked) return null;
    return handlesOf(e).find((hd) => Math.hypot(hd.x - sx, hd.y - sy) <= HANDLE) ?? null;
  }

  const snapOn = (event) => prefs.snap !== event.altKey; // giữ Alt để tạm bỏ hít lưới
  const snap = (v) => Math.round(v / prefs.grid) * prefs.grid;
  const round2 = (v) => Math.round(v * 100) / 100;

  // ---------- chuột ----------
  canvas.addEventListener('pointerdown', (event) => {
    canvas.focus();
    const rect = canvas.getBoundingClientRect();
    const sx = event.clientX - rect.left;
    const sy = event.clientY - rect.top;
    const world = toWorld(sx, sy);
    canvas.setPointerCapture(event.pointerId);

    if (event.button === 1 || event.button === 2 || spaceDown) {
      drag = { mode: 'pan', sx, sy, camX, camY };
      return;
    }
    const handle = hitHandle(sx, sy);
    const selected = store.selected();
    if (handle && store.beginGesture()) {
      const { w, h } = sizeOf(selected);
      drag = { mode: handle.kind, handle, id: selected.id, start: { x: selected.x, y: selected.y, w, h, rotation: selected.rotation ?? 0 } };
      return;
    }
    const hit = hitEntity(world.x, world.y);
    if (hit) {
      store.select(hit.id);
      if (!hit.locked && store.beginGesture()) {
        drag = { mode: 'move', id: hit.id, offX: world.x - hit.x, offY: world.y - hit.y, moved: false, sx, sy };
      }
      redraw();
      return;
    }
    store.select(null);
    drag = { mode: 'pan', sx, sy, camX, camY };
  });

  canvas.addEventListener('pointermove', (event) => {
    const rect = canvas.getBoundingClientRect();
    const sx = event.clientX - rect.left;
    const sy = event.clientY - rect.top;
    const world = toWorld(sx, sy);
    if (!drag) {
      const handle = hitHandle(sx, sy);
      const hit = handle ? null : hitEntity(world.x, world.y);
      canvas.style.cursor = spaceDown ? 'grab' : handle ? (handle.kind === 'rotate' ? 'crosshair' : 'nwse-resize') : hit ? (hit.locked ? 'not-allowed' : 'move') : 'default';
      if ((hit?.id ?? null) !== hoverId) {
        hoverId = hit?.id ?? null;
        redraw();
      }
      return;
    }

    if (drag.mode === 'pan') {
      camX = drag.camX - (sx - drag.sx) / zoom;
      camY = drag.camY - (sy - drag.sy) / zoom;
      canvas.style.cursor = 'grabbing';
      redraw();
      return;
    }

    const id = drag.id;
    if (drag.mode === 'move') {
      if (!drag.moved && Math.hypot(sx - drag.sx, sy - drag.sy) < 3) return;
      drag.moved = true;
      store.live(() => {
        const e = store.entity(id);
        let x = world.x - drag.offX;
        let y = world.y - drag.offY;
        if (snapOn(event)) {
          const { w, h } = sizeOf(e);
          if (!(e.rotation ?? 0) && e.look?.kind !== 'text') {
            x = snap(x - w / 2) + w / 2;
            y = snap(y - h / 2) + h / 2;
          } else {
            x = snap(x);
            y = snap(y);
          }
        }
        e.x = round2(x);
        e.y = round2(y);
      });
    } else if (drag.mode === 'resize') {
      const { sx: hx, sy: hy } = drag.handle;
      const s0 = drag.start;
      const a = rad(s0.rotation);
      let local = rotate(world.x - s0.x, world.y - s0.y, -a);
      if (snapOn(event) && !s0.rotation) {
        local = { x: snap(s0.x + local.x) - s0.x, y: snap(s0.y + local.y) - s0.y };
      }
      const anchor = { x: (-hx * s0.w) / 2, y: (-hy * s0.h) / 2 };
      let w = hx ? Math.max(MIN_SIZE, (local.x - anchor.x) * hx) : s0.w;
      let h = hy ? Math.max(MIN_SIZE, (local.y - anchor.y) * hy) : s0.h;
      if (event.shiftKey && hx && hy) {
        const k = Math.max(w / s0.w, h / s0.h);
        w = s0.w * k;
        h = s0.h * k;
      }
      const center = rotate(hx ? anchor.x + (hx * w) / 2 : 0, hy ? anchor.y + (hy * h) / 2 : 0, a);
      store.live(() => {
        const e = store.entity(id);
        e.width = round2(w);
        e.height = round2(h);
        e.x = round2(s0.x + center.x);
        e.y = round2(s0.y + center.y);
      });
    } else if (drag.mode === 'rotate') {
      const s0 = drag.start;
      let angle = (Math.atan2(world.y - s0.y, world.x - s0.x) * 180) / Math.PI + 90;
      if (event.shiftKey || snapOn(event)) angle = Math.round(angle / 15) * 15;
      angle = ((angle + 540) % 360) - 180;
      store.live(() => {
        store.entity(id).rotation = round2(angle);
      });
    }
    redraw();
  });

  const endDrag = () => {
    if (!drag) return;
    if (drag.mode !== 'pan') store.endGesture();
    drag = null;
    canvas.style.cursor = 'default';
  };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  canvas.addEventListener('pointerleave', () => {
    if (hoverId) {
      hoverId = null;
      redraw();
    }
  });

  canvas.addEventListener(
    'wheel',
    (event) => {
      event.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const sx = event.clientX - rect.left;
      const sy = event.clientY - rect.top;
      if (!event.ctrlKey && Math.abs(event.deltaX) > Math.abs(event.deltaY) * 0.5 && event.deltaMode === 0 && Math.abs(event.deltaX) > 0) {
        camX += event.deltaX / zoom;
        camY += event.deltaY / zoom;
      } else {
        setZoom(zoom * Math.exp(-event.deltaY * (event.deltaMode === 1 ? 0.05 : 0.0015)), sx, sy);
      }
      redraw();
    },
    { passive: false },
  );

  window.addEventListener('keydown', (event) => {
    if (event.code === 'Space' && document.activeElement === canvas) {
      spaceDown = true;
      event.preventDefault();
    }
  });
  window.addEventListener('keyup', (event) => {
    if (event.code === 'Space') spaceDown = false;
  });

  new ResizeObserver(() => {
    dpr = window.devicePixelRatio || 1;
    redraw();
  }).observe(canvas);

  function setZoom(value, sx = canvas.clientWidth / 2, sy = canvas.clientHeight / 2) {
    const before = toWorld(sx, sy);
    zoom = Math.min(8, Math.max(0.08, value));
    camX = before.x - sx / zoom;
    camY = before.y - sy / zoom;
    onZoom?.(zoom);
    redraw();
  }

  /** Thu phóng để thấy trọn màn chơi. */
  function fit() {
    const doc = store.doc;
    const scene = store.scene();
    if (!doc || !scene) return;
    const sw = scene.width ?? doc.settings.width;
    const sh = scene.height ?? doc.settings.height;
    const w = canvas.clientWidth || 800;
    const h = canvas.clientHeight || 500;
    zoom = Math.min(4, Math.max(0.08, Math.min((w - 60) / sw, (h - 60) / sh)));
    camX = sw / 2 - w / 2 / zoom;
    camY = sh / 2 - h / 2 / zoom;
    onZoom?.(zoom);
    redraw();
  }

  function focusEntity(e) {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    camX = e.x - w / 2 / zoom;
    camY = e.y - h / 2 / zoom;
    redraw();
  }

  let onZoom = null;
  return {
    canvas,
    redraw,
    fit,
    focusEntity,
    setZoom,
    get zoom() {
      return zoom;
    },
    onZoom(fn) {
      onZoom = fn;
    },
    /** Toạ độ thế giới tại một điểm trên màn hình, hoặc null nếu điểm nằm ngoài khung. */
    dropPoint(clientX, clientY) {
      const rect = canvas.getBoundingClientRect();
      if (clientX < rect.left || clientX > rect.right || clientY < rect.top || clientY > rect.bottom) return null;
      const p = clientToWorld(clientX, clientY);
      return prefs.snap ? { x: snap(p.x), y: snap(p.y) } : p;
    },
    center() {
      return toWorld(canvas.clientWidth / 2, canvas.clientHeight / 2);
    },
    clearImages() {
      images.clear();
      redraw();
    },
  };
}
