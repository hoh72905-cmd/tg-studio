// Chạy một kịch bản tuỳ ý trên website (Electron chạy ẩn) để chụp ảnh / thử nhanh khi phát triển:
//   TG_RUNNER=web-shot-runner.cjs TG_SCENARIO=/đường/dẫn/kich-ban.cjs node scripts/web-test.mjs
// Kịch bản: module.exports = async ({ win, js, shot, sleep, waitFor, frameOf, key, hold, tap, mouse, BASE, OUT }) => { ... }
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const BASE = process.env.TG_WEB_URL;
const OUT = process.env.TG_WEB_OUT;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitFor(fn, ms, label) {
  const end = Date.now() + ms;
  let last;
  while (Date.now() < end) {
    try {
      last = await fn();
      if (last) return last;
    } catch (err) {
      last = err;
    }
    await sleep(120);
  }
  throw new Error(`Hết thời gian chờ ${label} (${last})`);
}

app.whenReady().then(async () => {
  const [w, hgt] = (process.env.TG_SIZE ?? '1280x760').split('x').map(Number);
  const win = new BrowserWindow({ width: w, height: hgt, show: false, webPreferences: { offscreen: true } });
  win.webContents.on('console-message', (e) => {
    if (e.level === 'error') console.log(`[console.error] ${e.message}`);
  });
  const js = async (code) => {
    const out = await win.webContents.executeJavaScript(`(async () => { try { return { v: await (${code}) }; } catch (e) { return { e: String(e && e.stack || e) }; } })()`, true);
    if ('e' in out) throw new Error(out.e);
    return out.v;
  };
  const shot = async (name, sel = null) => {
    // sel: chỉ chụp phần tử này (vd khung game) cho dễ nhìn
    let rect;
    if (sel) {
      const r = await js(`(() => { const r = document.querySelector(${JSON.stringify(sel)})?.getBoundingClientRect(); return r ? { x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.width), height: Math.round(r.height) } : null; })()`);
      if (r && r.width > 0) rect = r;
    }
    fs.writeFileSync(path.join(OUT, `${name}.png`), (await (rect ? win.webContents.capturePage(rect) : win.webContents.capturePage())).toPNG());
  };
  const key = (code, type) => js(`window.dispatchEvent(new KeyboardEvent('${type}', { code: '${code}', bubbles: true })), true`);
  const hold = async (code, ms) => {
    await key(code, 'keydown');
    await sleep(ms);
    await key(code, 'keyup');
  };
  const tap = (code) => hold(code, 60);
  const mouse = (type, x, y, button = 'left') => win.webContents.sendInputEvent({ type, x: Math.round(x), y: Math.round(y), button, clickCount: 1 });
  const frameOf = (part) => win.webContents.mainFrame.framesInSubtree.filter((f) => f.url.includes(part)).at(-1);
  let code = 0;
  try {
    await win.webContents.session.clearStorageData();
    await win.loadURL(BASE);
    await require(path.resolve(process.env.TG_SCENARIO))({ win, js, shot, sleep, waitFor, frameOf, key, hold, tap, mouse, BASE, OUT });
  } catch (err) {
    console.log(`[kịch bản lỗi] ${err.stack || err}`);
    code = 1;
  }
  app.exit(code || process.exitCode || 0);
});
