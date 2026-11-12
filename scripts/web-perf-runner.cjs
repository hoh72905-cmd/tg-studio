// Đo hiệu năng chơi thử: máy tự chơi trong khung "Chơi thử" của trình biên tập, ghi FPS, số đối tượng, lỗi.
// Chạy: TG_RUNNER=web-perf-runner.cjs node scripts/web-test.mjs   (TG_PERF_GENRE=topdown để đo thể loại nhìn từ trên)
const { app, BrowserWindow } = require('electron');
const BASE = process.env.TG_WEB_URL;
const GENRE = process.env.TG_PERF_GENRE ?? 'platformer';
const SECONDS = Number(process.env.TG_PERF_SECONDS ?? 60);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 1280, height: 760, show: false, webPreferences: { offscreen: true, backgroundThrottling: false } });
  win.webContents.setFrameRate(60);
  const errors = [];
  win.webContents.on('console-message', (e) => e.level === 'error' && errors.push(e.message));
  win.webContents.on('did-frame-navigate', () => {});
  await win.loadURL(BASE);
  const js = (c) => win.webContents.executeJavaScript(c, true);
  for (let i = 0; i < 100 && !(await js('!!window.TG_EDITOR && !!TG_EDITOR.store.project')); i++) await sleep(100);
  await js(`(() => { window.prompt = () => 'Perf'; const s = document.querySelector('#project-select'); s.value = '__new:${GENRE}'; s.dispatchEvent(new Event('change')); TG_EDITOR.show('play'); return true; })()`);
  const frame = () => win.webContents.mainFrame.framesInSubtree.find((f) => f.url.includes('play.html'));
  for (let i = 0; i < 200; i++) {
    try { if (frame() && (await frame().executeJavaScript(`!!(window.TG_GAME && TG_GAME.scene.getScene('game')?.mode === 'playing')`))) break; } catch {}
    await sleep(100);
  }
  const f = frame();
  frame().on?.('console-message', () => {});
  // bot: chạy, nhảy, chém, bắn, lăn ngẫu nhiên; bất tử để chơi lâu
  await f.executeJavaScript(`(() => {
    const s = TG_GAME.scene.getScene('game');
    window.__errs = [];
    window.addEventListener('error', (e) => __errs.push(e.error?.stack || e.message));
    window.__perf = { samples: [], last: performance.now(), frames: 0, worst: 0 };
    const tick = () => { const now = performance.now(); const dt = now - __perf.last; __perf.last = now; __perf.frames++; __perf.worst = Math.max(__perf.worst, dt); requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
    const keys = ['KeyD', 'KeyA', 'KeyW', 'KeyS', 'Space', 'KeyJ', 'KeyK', 'KeyL'];
    const down = new Set();
    setInterval(() => {
      if (s.run) s.run.hp = s.run.maxHp;
      for (const k of keys) {
        const want = Math.random() < (k === 'KeyJ' ? 0.5 : k === 'KeyD' ? 0.6 : 0.2);
        if (want && !down.has(k)) { down.add(k); window.dispatchEvent(new KeyboardEvent('keydown', { code: k })); }
        else if (!want && down.has(k)) { down.delete(k); window.dispatchEvent(new KeyboardEvent('keyup', { code: k })); }
      }
      if (s.mode !== 'playing' && s.mode === 'rest') s.continueRun?.(null);
    }, 120);
    return true;
  })()`);
  console.log('giây | fps | khung tệ nhất ms | đối tượng | tween | hạt | kẻ địch | đạn | game time');
  let lastGameTime = 0, frozen = 0;
  for (let t = 1; t <= SECONDS; t++) {
    await sleep(1000);
    const r = await f.executeJavaScript(`(() => {
      const s = TG_GAME.scene.getScene('game'); const p = __perf;
      const out = { fps: p.frames, worst: Math.round(p.worst), objs: s.children.list.length, tweens: s.tweens.getTweens().length,
        parts: s.children.list.filter((o) => o.type === 'ParticleEmitter').reduce((n, e) => n + e.getAliveParticleCount(), 0),
        enemies: s.enemies?.length ?? 0, proj: s.projectiles?.length ?? 0, time: Math.round(s.time.now), mode: s.mode, timers: s.time._active?.length ?? 0 };
      p.frames = 0; p.worst = 0; return out; })()`);
    if (r.time === lastGameTime) frozen++;
    lastGameTime = r.time;
    if (t % 5 === 0 || r.fps < 40 || r.worst > 100) console.log(`${t} | ${r.fps} | ${r.worst} | ${r.objs} | ${r.tweens} | ${r.parts} | ${r.enemies} | ${r.proj} | ${r.time} ${r.mode} timers=${r.timers}`);
  }
  console.log(`Số giây game đứng hình: ${frozen}`);
  console.log('Vết lỗi:', (await f.executeJavaScript('JSON.stringify([...window.__errs, ...(window.TG_ERRORS ?? [])].slice(0, 3))')));
  console.log(`Lỗi JS: ${errors.length ? errors.slice(0, 5).join('\n') : 'không'}`);
  app.exit(0);
});
