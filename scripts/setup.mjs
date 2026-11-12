#!/usr/bin/env node
// Chạy sau `npm install`. Tạo ra các file sinh tự động mà app cần:
//   1. resources/engines/  - runtime của engine game (Phaser, Three.js, cannon-es), được chép vào mỗi dự án game mới
//   2. src/renderer/vendor/codemirror.js - trình soạn code, gộp thành một file
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const nm = (...p) => path.join(root, 'node_modules', ...p);
const enginesDir = path.join(root, 'resources', 'engines');

function copyFile(src, dest) {
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(src, dest);
}

function copyDir(src, dest, keep) {
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const from = path.join(src, entry.name);
    const to = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      if (keep(from, true)) copyDir(from, to, keep);
    } else if (entry.isFile() && keep(from, false)) {
      copyFile(from, to);
    }
  }
}

function listFiles(dir, base = dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? listFiles(full, base) : [path.relative(base, full).split(path.sep).join('/')];
  });
}

const version = (pkg) => JSON.parse(fs.readFileSync(nm(pkg, 'package.json'), 'utf8')).version;

function syncEngines() {
  fs.rmSync(enginesDir, { recursive: true, force: true });

  // Phaser 3 (2D): một file script cổ điển, tạo biến toàn cục `Phaser`.
  copyFile(nm('phaser', 'dist', 'phaser.min.js'), path.join(enginesDir, 'phaser', 'phaser.min.js'));
  copyFile(nm('phaser', 'LICENSE.md'), path.join(enginesDir, 'phaser', 'LICENSE.md'));

  // Three.js (3D): bản ES module + một phần chọn lọc của examples/jsm ("addons").
  const threeOut = path.join(enginesDir, 'three');
  copyFile(nm('three', 'build', 'three.module.js'), path.join(threeOut, 'three.module.js'));
  copyFile(nm('three', 'build', 'three.core.js'), path.join(threeOut, 'three.core.js'));
  copyFile(nm('three', 'LICENSE'), path.join(threeOut, 'LICENSE'));

  const addonDirs = [
    'animation', 'controls', 'curves', 'effects', 'environments', 'geometries', 'helpers', 'lights',
    'lines', 'loaders', 'math', 'misc', 'modifiers', 'objects', 'postprocessing', 'shaders', 'utils',
  ];
  const jsm = nm('three', 'examples', 'jsm');
  // Bỏ các addon cần bản WebGPU/TSL của three (không đi kèm) để mọi file được chép đều import được.
  const needsWebGPU = (file) => /from\s+['"]three\/(webgpu|tsl)['"]/.test(fs.readFileSync(file, 'utf8'));
  for (const dir of addonDirs) {
    copyDir(path.join(jsm, dir), path.join(threeOut, 'addons', dir), (file, isDir) => {
      if (isDir) return path.basename(file) !== 'webgpu';
      return file.endsWith('.js') && !needsWebGPU(file);
    });
  }
  // Các thư viện nhỏ mà loader cần (fflate...). Bỏ các thư mục wasm nặng (draco, basis, ammo...).
  for (const entry of fs.readdirSync(path.join(jsm, 'libs'), { withFileTypes: true })) {
    const file = path.join(jsm, 'libs', entry.name);
    if (entry.isFile() && entry.name.endsWith('.js') && fs.statSync(file).size < 300_000) {
      copyFile(file, path.join(threeOut, 'addons', 'libs', entry.name));
    }
  }

  // cannon-es: vật lý 3D gọn nhẹ, một file ES module.
  copyFile(nm('cannon-es', 'dist', 'cannon-es.js'), path.join(enginesDir, 'cannon-es', 'cannon-es.js'));
  copyFile(nm('cannon-es', 'LICENSE'), path.join(enginesDir, 'cannon-es', 'LICENSE'));

  const manifest = {
    phaser: version('phaser'),
    three: version('three'),
    cannonEs: version('cannon-es'),
    threeAddons: listFiles(path.join(threeOut, 'addons')).sort(),
  };
  fs.writeFileSync(path.join(enginesDir, 'manifest.json'), JSON.stringify(manifest, null, 2));
  return manifest;
}

async function bundleEditor() {
  const esbuild = await import('esbuild');
  const bundles = [
    ['codemirror-entry.mjs', 'codemirror.js'],
    ['three-editor-entry.mjs', 'three-editor.js'],
  ];
  for (const [entry, out] of bundles) {
    await esbuild.build({
      entryPoints: [path.join(root, 'scripts', entry)],
      bundle: true,
      format: 'esm',
      minify: true,
      target: 'chrome120',
      outfile: path.join(root, 'src', 'renderer', 'vendor', out),
      logLevel: 'warning',
    });
  }
}

/** Thư viện cho website làm game (web/): Phaser cho game, fflate để nén file .zip khi xuất game. */
function syncWebVendor() {
  const vendor = path.join(root, 'web', 'vendor');
  fs.mkdirSync(vendor, { recursive: true });
  copyFile(nm('phaser', 'dist', 'phaser.min.js'), path.join(vendor, 'phaser.min.js'));
  copyFile(nm('fflate', 'esm', 'browser.js'), path.join(vendor, 'fflate.js'));
  copyFile(nm('rot-js', 'dist', 'rot.min.js'), path.join(vendor, 'rot.min.js'));
}

if (!fs.existsSync(nm('phaser')) || !fs.existsSync(nm('three'))) {
  console.warn('[setup] Chưa có devDependencies (phaser/three) - bỏ qua. Chạy `npm install` đầy đủ rồi `npm run setup`.');
  process.exit(0);
}

const manifest = syncEngines();
syncWebVendor();
await bundleEditor();
console.log(
  `[setup] Xong: Phaser ${manifest.phaser}, Three.js ${manifest.three} (${manifest.threeAddons.length} addon), cannon-es ${manifest.cannonEs}, CodeMirror, Three.js cho trình thiết kế.`,
);
