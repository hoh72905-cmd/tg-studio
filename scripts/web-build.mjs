#!/usr/bin/env node
// Đóng gói website làm game thành thư mục tĩnh dist-web/ (đưa lên GitHub Pages, Netlify, Vercel, itch.io...).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = path.join(root, 'web');
const out = path.join(root, 'dist-web');
if (!fs.existsSync(path.join(src, 'vendor', 'phaser.min.js'))) {
  console.error('Thiếu web/vendor - hãy chạy `npm install` (hoặc `npm run setup`) trước.');
  process.exit(1);
}
fs.rmSync(out, { recursive: true, force: true });
fs.cpSync(src, out, { recursive: true });
let files = 0;
let bytes = 0;
(function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else {
      files++;
      bytes += fs.statSync(p).size;
    }
  }
})(out);
console.log(`Xong: ${out} (${files} file, ${(bytes / 1024 / 1024).toFixed(1)} MB). Đưa cả thư mục này lên một máy chủ web tĩnh là chạy.`);
