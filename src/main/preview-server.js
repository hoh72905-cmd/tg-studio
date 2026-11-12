// Máy chủ tĩnh chỉ nghe trên 127.0.0.1, phục vụ thư mục của dự án đang mở cho khung xem thử.
// Game do AI viết chạy ở origin riêng này (http://127.0.0.1:<cổng>), tách khỏi giao diện app,
// nên code của game không chạm được vào API key hay hệ thống file.
import fsp from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { isInside } from './util.js';

const MIME = {
  html: 'text/html; charset=utf-8', htm: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8',
  mjs: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', json: 'application/json; charset=utf-8',
  svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif',
  webp: 'image/webp', avif: 'image/avif', ico: 'image/x-icon', bmp: 'image/bmp',
  mp3: 'audio/mpeg', ogg: 'audio/ogg', wav: 'audio/wav', m4a: 'audio/mp4', flac: 'audio/flac',
  mp4: 'video/mp4', webm: 'video/webm', wasm: 'application/wasm',
  glb: 'model/gltf-binary', gltf: 'model/gltf+json', obj: 'text/plain; charset=utf-8', mtl: 'text/plain; charset=utf-8',
  fbx: 'application/octet-stream', bin: 'application/octet-stream', hdr: 'application/octet-stream', ktx2: 'image/ktx2',
  ttf: 'font/ttf', otf: 'font/otf', woff: 'font/woff', woff2: 'font/woff2',
  txt: 'text/plain; charset=utf-8', md: 'text/plain; charset=utf-8', xml: 'application/xml', csv: 'text/csv; charset=utf-8',
  glsl: 'text/plain; charset=utf-8', vert: 'text/plain; charset=utf-8', frag: 'text/plain; charset=utf-8',
  wgsl: 'text/plain; charset=utf-8', tmj: 'application/json; charset=utf-8', tsj: 'application/json; charset=utf-8',
  atlas: 'text/plain; charset=utf-8', fnt: 'text/plain; charset=utf-8',
};
const HOOK_URL = '/__tgstudio/console-hook.js';
const HOOK_TAG = `<script src="${HOOK_URL}"></script>`;

export class PreviewServer {
  #server = null;
  #root = null;
  #hookFile;
  #missing = [];
  port = 0;

  #libraryRoot = null;

  constructor(hookFile, libraryRoot) {
    this.#hookFile = hookFile;
    this.#libraryRoot = libraryRoot;
  }

  get origin() {
    return `http://127.0.0.1:${this.port}`;
  }

  async start() {
    this.#server = http.createServer((req, res) => {
      this.#handle(req, res).catch(() => this.#send(res, 500, 'Internal error'));
    });
    await new Promise((resolve, reject) => {
      this.#server.once('error', reject);
      this.#server.listen(0, '127.0.0.1', resolve);
    });
    this.port = this.#server.address().port;
  }

  stop() {
    this.#server?.close();
  }

  /** Đặt thư mục dự án đang được phục vụ (null = không phục vụ gì). */
  setRoot(dir) {
    this.#root = dir;
    this.#missing = [];
  }

  /** Các file game đã yêu cầu nhưng không tồn tại kể từ lần gọi trước (lỗi đường dẫn asset...). */
  takeMissing() {
    const missing = [...new Set(this.#missing)];
    this.#missing = [];
    return missing;
  }

  #send(res, status, body, headers = {}) {
    if (res.headersSent) return res.end();
    res.writeHead(status, {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': headers['Cache-Control'] ?? 'no-store',
      'X-Content-Type-Options': 'nosniff',
      // Cho trình thiết kế (origin app://studio) đọc điểm ảnh khi ghép/cắt spritesheet.
      'Access-Control-Allow-Origin': 'app://studio',
      ...headers,
    });
    res.end(body);
  }

  async #handle(req, res) {
    // Chỉ nhận yêu cầu gửi thẳng tới địa chỉ loopback (chặn DNS rebinding từ trang web bên ngoài).
    const host = req.headers.host;
    if (host !== `127.0.0.1:${this.port}` && host !== `localhost:${this.port}`) return this.#send(res, 403, 'Forbidden');
    if (req.method !== 'GET' && req.method !== 'HEAD') return this.#send(res, 405, 'Method not allowed');

    let pathname;
    try {
      pathname = decodeURIComponent(new URL(req.url, this.origin).pathname);
    } catch {
      return this.#send(res, 400, 'Bad request');
    }

    if (pathname === HOOK_URL) {
      return this.#send(res, 200, await fsp.readFile(this.#hookFile), { 'Content-Type': MIME.js });
    }
    if (pathname.startsWith('/__tglib/') && this.#libraryRoot) {
      // Ảnh trong thư viện tài nguyên dùng chung (để trình duyệt thư viện hiện ảnh xem trước).
      const file = path.join(this.#libraryRoot, pathname.slice('/__tglib/'.length));
      if (!isInside(this.#libraryRoot, file) || !/\.(png|jpe?g|gif|webp|bmp)$/i.test(file)) return this.#send(res, 404, 'Not found');
      const data = await fsp.readFile(file).catch(() => null);
      if (!data) return this.#send(res, 404, 'Not found');
      return this.#send(res, 200, data, { 'Content-Type': MIME[path.extname(file).slice(1).toLowerCase()] ?? 'application/octet-stream', 'Cache-Control': 'max-age=3600' });
    }
    if (!this.#root) return this.#send(res, 404, 'No project is open');
    if (pathname.endsWith('/')) pathname += 'index.html';
    if (pathname.split('/').some((segment) => segment.startsWith('.'))) return this.#send(res, 404, 'Not found');

    const file = path.join(this.#root, pathname);
    if (!isInside(this.#root, file)) return this.#send(res, 403, 'Forbidden');

    const stat = await fsp.stat(file).catch(() => null);
    if (!stat || !stat.isFile()) {
      if (pathname !== '/favicon.ico') this.#missing.push(pathname.slice(1));
      return this.#send(res, 404, 'Not found');
    }

    const ext = path.extname(file).slice(1).toLowerCase();
    const type = MIME[ext] ?? 'application/octet-stream';
    let body = await fsp.readFile(file);
    if (ext === 'html' || ext === 'htm') {
      // Chèn console-hook vào đầu trang để bắt được cả lỗi xảy ra sớm nhất.
      const html = body.toString('utf8');
      const head = html.match(/<head[^>]*>/i);
      body = Buffer.from(head ? html.replace(head[0], head[0] + HOOK_TAG) : HOOK_TAG + html, 'utf8');
    }
    this.#send(res, 200, req.method === 'HEAD' ? undefined : body, { 'Content-Type': type, 'Content-Length': body.length });
  }
}
