// Chụp ảnh giao diện thật cho "Hướng dẫn bằng hình" và đo vị trí các số đánh dấu.
// Chạy: TG_RUNNER=guide-shots-runner.cjs node scripts/web-test.mjs
// Ra: web/assets/guide/<id>.jpg + web/assets/guide/shots.json
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const BASE = process.env.TG_WEB_URL;
const OUT = path.join(__dirname, '..', 'web', 'assets', 'guide');
const W = 1440;
const H = 860;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

app.whenReady().then(async () => {
  const { VISUAL_STEPS } = await import(pathToFileURL(path.join(__dirname, '..', 'web', 'editor', 'guide-steps.js')).href);
  fs.mkdirSync(OUT, { recursive: true });
  const win = new BrowserWindow({ width: W, height: H, useContentSize: true, show: false, webPreferences: { offscreen: true, zoomFactor: 1 } });
  win.webContents.setZoomFactor(1);
  const js = async (code) => {
    const out = await win.webContents.executeJavaScript(`(async () => { try { return { v: await (${code}) }; } catch (e) { return { e: String(e && e.stack || e) }; } })()`, true);
    if ('e' in out) throw new Error(out.e);
    return out.v;
  };
  const waitFor = async (code, ms = 15000) => {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      if (await js(code).catch(() => false)) return true;
      await sleep(150);
    }
    throw new Error(`Hết thời gian chờ: ${code}`);
  };
  let code = 1;
  try {
    await win.webContents.session.clearStorageData();
    await win.loadURL(`${BASE}?notour`);
    await waitFor(`!!window.TG_EDITOR && !!TG_EDITOR.store.project`);
    await js(`(localStorage.setItem('tg-web.tourDone', '1'), localStorage.setItem('tg-web.mode', 'simple'), localStorage.setItem('tg-web.split', '0'), true)`);
    // dự án đẹp để chụp: mẫu "Rừng Phép Thuật" (có chiến dịch)
    await js(`(TG_EDITOR.show('home'), document.querySelector('[data-create="magic-forest"]').click(), true)`);
    await waitFor(`TG_EDITOR.store.project.campaign?.enabled`);
    // ảnh hướng dẫn chụp bố cục đầy đủ (không bật xem song song)
    await js(`(!document.querySelector('#dock').hidden && document.querySelector('#btn-split')?.click(), true)`);
    // đánh dấu vài bước đã làm cho thanh bước trông thật
    await js(`(() => { const p = TG_EDITOR.store.project; p.meta = { ...p.meta, visited: { rules: true, project: true } }; TG_EDITOR.store.saveNow(); return true; })()`);
    const shots = {};
    for (const st of VISUAL_STEPS) {
      if (st.prep) await js(`(${st.prep}, true)`);
      await js(`(TG_EDITOR.show(${JSON.stringify(st.tab)}), true)`);
      await sleep(500);
      // cuộn các vùng về đầu
      await js(`(document.querySelectorAll('.main, .side').forEach((n) => (n.scrollTop = 0)), true)`);
      if (st.after) {
        await js(`(${st.after}, true)`);
        await sleep(500);
      }
      if (st.tab === 'play') await sleep(3500); // chờ game chạy
      await sleep(900);
      const marks = await js(`(${JSON.stringify(st.marks.map((m) => m.sel))}).map((sel) => {
        const el = document.querySelector(sel);
        if (!el || el.offsetParent === null) return null;
        const r = el.getBoundingClientRect();
        const x = Math.max(0, r.left), y = Math.max(0, r.top), x2 = Math.min(innerWidth, r.right), y2 = Math.min(innerHeight, r.bottom);
        if (x2 - x < 4 || y2 - y < 4) return null;
        const pct = (v, d) => Math.round((v / d) * 10000) / 100;
        return { x: pct(x, innerWidth), y: pct(y, innerHeight), w: pct(x2 - x, innerWidth), h: pct(y2 - y, innerHeight) };
      })`);
      const img = await win.webContents.capturePage();
      fs.writeFileSync(path.join(OUT, `${st.id}.jpg`), img.resize({ width: 1200, quality: 'best' }).toJPEG(80));
      shots[st.id] = { marks };
      const missing = marks.map((m, i) => (m ? null : st.marks[i].sel)).filter(Boolean);
      console.log(`  ${missing.length ? '⚠' : '✓'} ${st.id}${missing.length ? ` - không thấy: ${missing.join(', ')}` : ''}`);
    }
    fs.writeFileSync(path.join(OUT, 'shots.json'), `${JSON.stringify(shots, null, 1)}\n`);
    console.log(`Đã lưu ${Object.keys(shots).length} ảnh vào ${OUT}`);
    code = 0;
  } catch (err) {
    console.error(err);
  }
  app.exit(code);
});
