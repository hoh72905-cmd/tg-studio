#!/usr/bin/env node
// Khởi động TG Studio ở chế độ phát triển: `npm start`
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// Trong Node, gói `electron` trả về đường dẫn tới file chạy của Electron.
const electronBinary = createRequire(import.meta.url)('electron');

const env = { ...process.env };
// Terminal của một số trình soạn code (VS Code...) đặt biến này khiến Electron chạy như Node thường.
delete env.ELECTRON_RUN_AS_NODE;

const child = spawn(electronBinary, [root, ...process.argv.slice(2)], { stdio: 'inherit', env });
child.on('exit', (code, signal) => process.exit(code ?? (signal ? 1 : 0)));
