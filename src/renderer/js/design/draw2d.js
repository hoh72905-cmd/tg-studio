// Vẽ hình dạng vật thể 2D bằng Canvas 2D: dùng cho khung màn chơi và ô xem trước trong kho vật thể.
// Hình phải khớp với cách runtime (lib/tg/tg2d.js) vẽ trong game.

export function shapePath(ctx, shape, w, h) {
  ctx.beginPath();
  switch (shape) {
    case 'ellipse':
      ctx.ellipse(0, 0, w / 2, h / 2, 0, 0, Math.PI * 2);
      break;
    case 'triangle':
      ctx.moveTo(0, -h / 2);
      ctx.lineTo(w / 2, h / 2);
      ctx.lineTo(-w / 2, h / 2);
      ctx.closePath();
      break;
    case 'roundrect':
      ctx.roundRect(-w / 2, -h / 2, w, h, Math.min(w, h) * 0.25);
      break;
    case 'star':
      for (let i = 0; i < 10; i++) {
        const r = i % 2 === 0 ? 0.5 : 0.22;
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const x = Math.cos(a) * r * w;
        const y = Math.sin(a) * r * h;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      break;
    default:
      ctx.rect(-w / 2, -h / 2, w, h);
  }
}

/**
 * Vẽ một vật thể quanh gốc toạ độ hiện tại (đã dịch tới tâm và xoay).
 * `images`: hàm (path) => HTMLImageElement đã tải xong hoặc null.
 * Trả về kích thước hộp bao (với chữ thì đo theo nội dung).
 */
export function drawLook(ctx, e, images) {
  const look = e.look ?? {};
  const w = e.width;
  const h = e.height;
  ctx.globalAlpha *= look.opacity ?? 1;
  if (look.kind === 'text') {
    ctx.font = `${look.fontSize ?? 24}px system-ui, sans-serif`;
    ctx.fillStyle = look.color ?? '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const text = String(look.text ?? '');
    ctx.fillText(text, 0, 0);
    const size = (look.fontSize ?? 24) * 1.25;
    return { w: Math.max(20, ctx.measureText(text).width), h: size };
  }
  if ((look.kind === 'image' || look.kind === 'sprite') && look.asset) {
    const img = images(look.asset);
    if (img) {
      ctx.save();
      if (look.flipX) ctx.scale(-1, 1);
      if (look.kind === 'sprite') {
        ctx.imageSmoothingEnabled = false;
        const fw = look.frameWidth || img.naturalWidth;
        const fh = look.frameHeight || img.naturalHeight;
        const cols = Math.max(1, Math.floor(img.naturalWidth / fw));
        const index = look.startFrame ?? 0;
        ctx.drawImage(img, (index % cols) * fw, Math.floor(index / cols) * fh, fw, fh, -w / 2, -h / 2, w, h);
      } else {
        ctx.drawImage(img, -w / 2, -h / 2, w, h);
      }
      ctx.restore();
    } else {
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.fillRect(-w / 2, -h / 2, w, h);
    }
    return { w, h };
  }
  shapePath(ctx, look.shape ?? 'rect', w, h);
  ctx.fillStyle = look.color ?? '#ffffff';
  ctx.fill();
  return { w, h };
}

/** Ô xem trước nhỏ cho một vật thể mẫu. */
export function drawPreview(canvas, entity) {
  const ctx = canvas.getContext('2d');
  const size = canvas.width;
  ctx.clearRect(0, 0, size, size);
  const look = entity.look ?? {};
  ctx.save();
  ctx.translate(size / 2, size / 2);
  if (look.kind === 'text') {
    ctx.font = `bold ${size * 0.45}px system-ui, sans-serif`;
    ctx.fillStyle = look.color ?? '#fff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Aa', 0, 0);
  } else {
    const scale = (size * 0.78) / Math.max(entity.width, entity.height);
    ctx.globalAlpha = Math.max(0.6, look.opacity ?? 1);
    shapePath(ctx, look.shape ?? 'rect', entity.width * scale, entity.height * scale);
    ctx.fillStyle = look.color ?? '#fff';
    ctx.fill();
  }
  ctx.restore();
}
