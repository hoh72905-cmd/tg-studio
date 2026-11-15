#!/usr/bin/env node
// Máy chủ web tĩnh để chạy website làm game ở máy: `npm run web` rồi mở http://localhost:5173
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_MODEL, callGemini, limitInfo, rateLimited } from '../api/_gemini.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', process.argv[2] ?? 'web');
const port = Number(process.env.PORT) || 5173;
const MIME = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', json: 'application/json; charset=utf-8', png: 'image/png', jpg: 'image/jpeg', svg: 'image/svg+xml', md: 'text/markdown; charset=utf-8', ico: 'image/x-icon' };

// Khoá Gemini cho trợ lý AI: biến môi trường GEMINI_API_KEY, hoặc dòng GEMINI_API_KEY=... trong .env.local / .env (không đưa lên git)
for (const name of ['.env.local', '.env']) {
  try {
    const text = fs.readFileSync(path.join(root, '..', name), 'utf8');
    for (const key of ['GEMINI_API_KEY', 'GOOGLE_CLIENT_ID']) {
      const m = text.match(new RegExp(`^${key}\\s*=\\s*"?([^"\\n]+)"?`, 'm'));
      if (m && !process.env[key]) process.env[key] = m[1].trim();
    }
  } catch {
    // không có file
  }
}

/** /api/ai như hàm Vercel (api/ai.js), để chạy ở máy cũng có AI. */
async function apiAi(req, res) {
  const send = (status, obj) => res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }).end(JSON.stringify(obj));
  if (req.method === 'GET') return send(200, { enabled: Boolean(process.env.GEMINI_API_KEY), model: DEFAULT_MODEL(), limits: limitInfo('local') });
  if (rateLimited('local')) return send(429, { error: 'Hết lượt AI của website trong lúc này.', limits: limitInfo('local'), site: true });
  if (rateLimited('local')) return send(429, { error: 'Hết lượt AI của website trong lúc này.', limits: limitInfo('local'), site: true });
  let raw = '';
  for await (const chunk of req) raw += chunk;
  try {
    const out = await callGemini({ key: process.env.GEMINI_API_KEY, ...JSON.parse(raw || '{}') });
    send(out.status, out.error ? { error: out.error, limits: limitInfo('local') } : { text: out.text, model: out.model, limits: limitInfo('local') });
  } catch (err) {
    send(502, { error: err.message });
  }
}

http
  .createServer((req, res) => {
    if (req.url.startsWith('/api/ai')) return apiAi(req, res);
    if (req.url.startsWith('/api/config')) return res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ googleClientId: process.env.GOOGLE_CLIENT_ID || null }));
    let pathname = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (pathname.endsWith('/')) pathname += 'index.html';
    const file = path.join(root, pathname);
    if (!file.startsWith(root + path.sep)) {
      res.writeHead(403).end('Forbidden');
      return;
    }
    fs.readFile(file, (err, data) => {
      if (err) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Not found');
        return;
      }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file).slice(1)] ?? 'application/octet-stream', 'Cache-Control': 'no-store' });
      res.end(data);
    });
  })
  .listen(port, '127.0.0.1', () => console.log(`Website làm game: http://localhost:${port}/  (thư mục ${root})`));
