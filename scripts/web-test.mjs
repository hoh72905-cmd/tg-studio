#!/usr/bin/env node
// Kiểm thử website làm game: `npm run web:test`
// Chạy máy chủ web tĩnh, mở trang trong Electron chạy ẩn (Chromium thật), điều khiển như người dùng.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const webRoot = path.join(root, process.env.TG_WEB_ROOT ?? 'web');
const MIME = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', json: 'application/json', png: 'image/png', jpg: 'image/jpeg', md: 'text/plain; charset=utf-8' };
// TG_TEST_AI=1: phục vụ /api/ai bằng khoá trong .env.local để kiểm thử trợ lý AI (tốn vài lượt Gemini)
const { callGemini, DEFAULT_MODEL, limitInfo, rateLimited } = await import('../api/_gemini.js');
const aiKey = process.env.TG_TEST_AI ? (fs.readFileSync(path.join(root, '.env.local'), 'utf8').match(/^GEMINI_API_KEY=(.+)$/m)?.[1] ?? '').trim() : '';
async function apiAi(req, res) {
  const send = (status, obj) => res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(obj));
  if (req.method === 'GET') return send(200, { enabled: Boolean(aiKey), model: DEFAULT_MODEL(), limits: limitInfo('local') });
  if (rateLimited('local')) return send(429, { error: 'Hết lượt AI của website trong lúc này.', limits: limitInfo('local'), site: true });
  let raw = '';
  for await (const c of req) raw += c;
  const out = await callGemini({ key: aiKey, ...JSON.parse(raw || '{}') }).catch((err) => ({ status: 502, error: err.message }));
  send(out.status, out.error ? { error: out.error, limits: limitInfo('local') } : { text: out.text, model: out.model, limits: limitInfo('local') });
}
const server = http.createServer((req, res) => {
  if (req.url.startsWith('/api/ai')) return apiAi(req, res);
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p.endsWith('/')) p += 'index.html';
  const file = path.join(webRoot, p);
  fs.readFile(file, (err, data) => {
    if (err || !file.startsWith(webRoot)) return res.writeHead(404).end();
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file).slice(1)] ?? 'application/octet-stream' }).end(data);
  });
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const url = process.env.TG_TEST_URL ?? `http://127.0.0.1:${server.address().port}/`; // TG_TEST_URL: kiểm thử website đã deploy
const outDir = process.env.TG_SELFTEST_DIR ? path.join(process.env.TG_SELFTEST_DIR, `web-${Date.now()}`) : fs.mkdtempSync(path.join(os.tmpdir(), 'tg-web-'));
fs.mkdirSync(outDir, { recursive: true });

// Bản xuất game phải chứa mọi module mà runtime import (tránh game xuất ra bị thiếu file)
{
  const { GAME_FILES } = await import(path.join(webRoot, 'editor', 'export.js').replace(/^/, 'file://'));
  const seen = new Set();
  const todo = ['runtime/main.js'];
  while (todo.length) {
    const f = todo.pop();
    if (seen.has(f)) continue;
    seen.add(f);
    for (const m of fs.readFileSync(path.join(webRoot, f), 'utf8').matchAll(/from '\.\/([\w-]+\.js)'/g)) todo.push(`runtime/${m[1]}`);
  }
  const missing = [...seen].filter((f) => !GAME_FILES.includes(f));
  if (missing.length) {
    console.error(`[web-test] Danh sách file xuất game (editor/export.js) thiếu: ${missing.join(', ')}`);
    process.exit(1);
  }
}

const env = { ...process.env, TG_WEB_URL: url, TG_WEB_OUT: outDir };
delete env.ELECTRON_RUN_AS_NODE;
const electron = createRequire(import.meta.url)('electron');
/** Chạy một bộ kiểm thử trong Electron; trả về mã thoát. */
function runOne(runner, extra = {}) {
  return new Promise((resolve) => {
    const child = spawn(electron, [path.join(root, 'scripts', runner)], { env: { ...env, ...extra }, stdio: ['ignore', 'inherit', 'pipe'] });
    child.stderr.on('data', (d) => {
      const text = String(d).split('\n').filter((l) => l.trim() && !/vaapi|libva|dbus|Fontconfig|gpu_init|ozone|GLib|sandbox|bus\.cc/i.test(l)).join('\n');
      if (text) process.stderr.write(text + '\n');
    });
    const timer = setTimeout(() => child.kill('SIGKILL'), 300_000);
    child.on('exit', (code) => {
      clearTimeout(timer);
      resolve(code ?? 1);
    });
  });
}
let code = await runOne(process.env.TG_RUNNER ?? 'web-test-runner.cjs');
// kịch bản thêm (Đấu trường online / với máy, cơ chế bản đồ mới, chạy thử mọi dụng cụ kỹ năng) - chỉ khi chạy bộ kiểm thử chính
if (!process.env.TG_RUNNER && !process.env.TG_SKIP_EXTRA) {
  for (const [file, extra] of [['editor-new.cjs', {}], ['arena.cjs', { TG_SIZE: '700x800' }], ['mech-new.cjs', {}], ['skill-smoke.cjs', { TG_SMOKE: 'tools' }]]) {
    console.log(`[web-test] Kịch bản ${file}`);
    const c = await runOne('web-shot-runner.cjs', { TG_SCENARIO: path.join(root, 'scripts', 'scenarios', file), ...extra });
    if (c) code = c;
  }
}
server.close();
console.log(`[web-test] Ảnh chụp: ${outDir}`);
process.exit(code);
