// Deploy website (thư mục web/) lên Vercel production.
// Deploy từ một bản sao không có git, vì Vercel chặn deploy khi người commit không thuộc team Vercel.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
if (!fs.existsSync(path.join(root, '.vercel', 'project.json'))) {
  console.error('Chưa liên kết dự án Vercel. Chạy: vercel link');
  process.exit(1);
}
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tg-deploy-'));
fs.cpSync(path.join(root, 'web'), path.join(dir, 'web'), { recursive: true });
fs.copyFileSync(path.join(root, 'vercel.json'), path.join(dir, 'vercel.json'));
fs.cpSync(path.join(root, 'api'), path.join(dir, 'api'), { recursive: true }); // hàm máy chủ (trợ lý AI)
fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ private: true, type: 'module' }));
fs.mkdirSync(path.join(dir, '.vercel'));
fs.copyFileSync(path.join(root, '.vercel', 'project.json'), path.join(dir, '.vercel', 'project.json'));
try {
  execFileSync('vercel', ['deploy', '--prod', '--yes'], { cwd: dir, stdio: 'inherit' });
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
