#!/usr/bin/env node
// Tải các bộ tài nguyên chọn sẵn (hoặc bộ chỉ định) từ Kaggle vào thư viện của TG Studio.
//   npm run library                 -> tải mọi bộ chọn sẵn
//   npm run library -- chu/ten-bo   -> tải một bộ bất kỳ
import { execFileSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { CURATED, downloadDataset } from '../src/main/kaggle.js';

function documentsDir() {
  if (process.platform === 'linux') {
    try {
      const dir = execFileSync('xdg-user-dir', ['DOCUMENTS'], { encoding: 'utf8' }).trim();
      if (dir) return dir;
    } catch {
      // không có xdg-user-dir
    }
  }
  return path.join(os.homedir(), 'Documents');
}

const workspace = process.env.TG_STUDIO_DATA || path.join(documentsDir(), 'TG Studio');
const library = path.join(workspace, 'library');
const refs = process.argv.slice(2).length ? process.argv.slice(2) : CURATED.map((c) => c.ref);
console.log(`Thư viện: ${library}`);
for (const ref of refs) {
  process.stdout.write(`- ${ref}: `);
  try {
    const result = await downloadDataset(library, ref, {
      onProgress: (p) => {
        if (p.phase === 'extract') process.stdout.write('giải nén… ');
      },
    });
    console.log(`${result.images} ảnh · ${result.license} · ${result.author}`);
  } catch (err) {
    console.log(`lỗi: ${err.message}`);
    process.exitCode = 1;
  }
}
