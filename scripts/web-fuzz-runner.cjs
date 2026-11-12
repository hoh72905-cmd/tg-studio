// Tìm lỗi ngầm: máy chơi "phá phách" trong khung Chơi thử - đánh lung tung, dịch chuyển tới quái / rương / cổng,
// tương tác mọi thứ, qua trạm nghỉ, đánh trùm, cố tình gục ngã rồi chơi lại. Ghi mọi lỗi JavaScript.
// Chạy: TG_RUNNER=web-fuzz-runner.cjs TG_PERF_GENRE=topdown TG_PERF_SECONDS=120 node scripts/web-test.mjs
const { app, BrowserWindow } = require('electron');
const BASE = process.env.TG_WEB_URL;
const GENRE = process.env.TG_PERF_GENRE ?? 'platformer';
const SECONDS = Number(process.env.TG_PERF_SECONDS ?? 120);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 1280, height: 760, show: false, webPreferences: { offscreen: true, backgroundThrottling: false } });
  win.webContents.setFrameRate(60);
  const errors = [];
  win.webContents.on('console-message', (e) => e.level === 'error' && errors.push(e.message));
  await win.loadURL(BASE);
  const js = (c) => win.webContents.executeJavaScript(c, true);
  for (let i = 0; i < 100 && !(await js('!!window.TG_EDITOR && !!TG_EDITOR.store.project')); i++) await sleep(100);
  await js(`(() => { TG_EDITOR.store.create('Fuzz', '${GENRE}'); TG_EDITOR.show('play'); return TG_EDITOR.store.project.name; })()`);
  const frame = () => win.webContents.mainFrame.framesInSubtree.find((f) => f.url.includes('play.html'));
  for (let i = 0; i < 200; i++) {
    try { if (frame() && (await frame().executeJavaScript(`!!(window.TG_GAME && ['playing', 'menu'].includes(TG_GAME.scene.getScene('game')?.mode) && TG_GAME.scene.getScene('game').run)`))) break; } catch {}
    await sleep(100);
  }
  const f = frame();
  await f.executeJavaScript(`(() => {
    const s = TG_GAME.scene.getScene('game');
    window.__errs = [];
    window.addEventListener('error', (e) => __errs.push(e.error?.stack || e.message));
    window.addEventListener('unhandledrejection', (e) => __errs.push(String(e.reason?.stack || e.reason)));
    window.__stats = { biomes: new Set(), modes: new Set(), deaths: 0, wins: 0, chests: 0, actions: 0 };
    const keys = ['KeyD', 'KeyA', 'KeyW', 'KeyS', 'Space', 'KeyJ', 'KeyK', 'KeyL', 'KeyQ', 'KeyE'];
    const down = new Set();
    const rnd = (a) => a[Math.floor(Math.random() * a.length)];
    let immortalUntil = performance.now() + 20000;
    // chiến dịch: chơi ngẫu nhiên các màn (bỏ qua bản đồ / hội thoại)
    const stageIds = (TG_PROJECT.campaign?.enabled ? TG_PROJECT.campaign.chapters.flatMap((c) => c.stages.map((st) => st.id)) : []);
    const begin = () => { document.querySelector('.tt-overlay').hidden = true; s.startRun(stageIds.length ? rnd(stageIds) : null); __stats.stages = (__stats.stages ?? 0) + (stageIds.length ? 1 : 0); };
    if (s.mode !== 'playing') begin();
    setInterval(() => {
      try {
        __stats.modes.add(s.mode);
        if (s.run) __stats.biomes.add(s.run.biome);
        if (s.mode === 'rest') return s.continueRun(rnd(['survival', 'brutality', 'swift', null]));
        if (s.mode === 'dead' || s.mode === 'victory') {
          if (s.mode === 'dead') __stats.deaths++; else __stats.wins++;
          s.quitToMenu();
          setTimeout(begin, 300);
          immortalUntil = performance.now() + 25000;
          return;
        }
        if (s.mode !== 'playing' || !s.player) return;
        if (performance.now() < immortalUntil) s.run.hp = s.run.maxHp;
        for (const k of keys) {
          const want = Math.random() < (k === 'KeyJ' ? 0.5 : k === 'KeyD' ? 0.5 : 0.18);
          if (want && !down.has(k)) { down.add(k); window.dispatchEvent(new KeyboardEvent('keydown', { code: k })); }
          else if (!want && down.has(k)) { down.delete(k); window.dispatchEvent(new KeyboardEvent('keyup', { code: k })); }
        }
        if (Math.random() < 0.12) {
          __stats.actions++;
          const alive = s.enemies.filter((e) => !e.dead);
          const r = Math.random();
          const tp = (x, y) => s.player.body.body.reset(x, y);
          if (r < 0.4 && alive.length) {
            const e = rnd(alive); tp(e.x - 18, e.y - 4); e.active = true;
            if (e.boss && Math.random() < 0.3) e.hp = Math.min(e.hp, 25);
          } else if (r < 0.7 && s.interactables.length) {
            const it = rnd(s.interactables); tp(it.x, it.y + 4);
            if (/rương/i.test(it.label ?? '')) __stats.chests++;
            it.use?.();
          } else if (r < 0.8) {
            for (const e of alive) if (!e.boss) e.takeHit(9999, { fromX: s.player.x, knock: 50 });
          } else if (r < 0.88) {
            s.completeBiome?.();
          } else if (r < 0.92 && performance.now() > immortalUntil) {
            s.run.hp = 1;
          } else {
            s.player.useSkill?.();
          }
        }
      } catch (err) { __errs.push('BOT: ' + (err.stack || err)); }
    }, 100);
    return true;
  })()`);
  for (let t = 0; t < SECONDS; t += 10) {
    await sleep(10000);
    const r = await f.executeJavaScript(`(() => { const s = TG_GAME.scene.getScene('game'); return { mode: s.mode, biome: s.run?.biome, objs: s.children.list.length, fps: Math.round(TG_GAME.loop.actualFps), errs: __errs.length + (window.TG_ERRORS?.length ?? 0) }; })()`);
    console.log(`${t + 10}s`, JSON.stringify(r));
  }
  const out = await f.executeJavaScript(`JSON.stringify({ stats: { ...__stats, biomes: [...__stats.biomes], modes: [...__stats.modes] }, errs: [...__errs, ...(window.TG_ERRORS ?? [])].map((e) => e.split('\\n').slice(0, 6).join('\\n')) })`);
  const { stats, errs } = JSON.parse(out);
  console.log('Mẫu:', GENRE, '· số vùng:', await f.executeJavaScript("TG_GAME.scene.getScene('game') && JSON.stringify(window.TG_GAME.scene.getScene('game').run ? 1 : 0) && document.title"));
  console.log('Thống kê:', JSON.stringify(stats));
  console.log(`Lỗi (${errs.length}):`);
  for (const e of [...new Set(errs)].slice(0, 8)) console.log(' -', e.replace(/http:\/\/127\.0\.0\.1:\d+\//g, ''));
  console.log('Console:', errors.slice(0, 5).join(' | ') || 'không');
  if (process.env.TG_WEB_OUT) require('node:fs').writeFileSync(require('node:path').join(process.env.TG_WEB_OUT, `fuzz-${GENRE}.png`), (await win.webContents.capturePage()).toPNG());
  app.exit(0);
});
