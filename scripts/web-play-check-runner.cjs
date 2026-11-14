// Chơi thử tự động mọi mẫu game (và bản đồ có cơ chế) để tìm lỗi khi chơi.
// Chạy: TG_RUNNER=web-play-check-runner.cjs TG_PLAY_SECONDS=25 node scripts/web-test.mjs
// TG_PLAY_ONLY=forest,topdown:mech để chỉ chạy vài mẫu. ":mech" = thay bản đồ mỗi vùng bằng bản đồ cơ chế.
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const BASE = process.env.TG_WEB_URL;
const SECONDS = Number(process.env.TG_PLAY_SECONDS ?? 25);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 1280, height: 760, show: false, webPreferences: { offscreen: true, backgroundThrottling: false } });
  win.webContents.setFrameRate(60);
  const consoleErrs = [];
  win.webContents.on('console-message', (e) => e.level === 'error' && consoleErrs.push(`${e.message} @${String(e.sourceId).replace(/^.*\//, '')}:${e.lineNumber}`));
  await win.loadURL(`${BASE}?notour`);
  const js = (c) => win.webContents.executeJavaScript(c, true);
  for (let i = 0; i < 100 && !(await js('!!window.TG_EDITOR && !!TG_EDITOR.store.project')); i++) await sleep(100);
  const ids = JSON.parse(await js(`import('./runtime/templates.js').then((m) => JSON.stringify(m.GAME_TEMPLATES.map((t) => t.id)))`));
  let cases = [...ids, 'dungeon:mech', 'topdown:mech', 'magic-forest:mech', 'forest-knight:mech', 'blank-platformer:mech', 'blank-topdown:mech'];
  if (process.env.TG_PLAY_ONLY) cases = process.env.TG_PLAY_ONLY.split(',');
  const report = [];
  for (const c of cases) {
    const [tpl, mech] = c.split(':');
    consoleErrs.length = 0;
    await js(`(async () => {
      try {
      if ('${tpl}'.startsWith('gen-')) {
        // gen-<genre>-<setting>-<difficulty>: game do bộ tạo game sinh ra (giống "Tạo bằng AI")
        const [, genre, setting, difficulty] = '${tpl}'.split('-');
        const { buildGame } = await import('./runtime/generator.js');
        TG_EDITOR.store.adopt(buildGame({ genre, setting, difficulty, chapters: 2, stagesPer: 2, seed: Math.floor(Math.random() * 1e9) }));
      } else TG_EDITOR.store.create('Play ${c}', '${tpl}');
      ${mech ? `{ const { proceduralMap, MAP_PRESETS } = await import('./editor/mapgen.js');
      const p = TG_EDITOR.store.project;
      p.biomes.forEach((b, i) => {
        const presets = MAP_PRESETS[p.genre].filter((x) => x.params.mechanics);
        const pr = presets[i % presets.length];
        const m = proceduralMap(p.genre, pr.params, Boolean(b.boss));
        b.map = { rows: m.rows, props: m.props }; b.useMap = true;
      });
      TG_EDITOR.store.saveNow?.(); }` : ''}
      if ('${mech}' === 'forge') {
        // gắn mọi kỹ năng mẫu của Xưởng kỹ năng (nhân vật, kẻ địch, môi trường)
        const { PRESETS, syncForgeSkills } = await import('./editor/forge.js');
        const p = TG_EDITOR.store.project;
        p.abilities = {};
        PRESETS.forEach(([, a], i) => (p.abilities['kn-' + i] = { ...structuredClone(a), enemy: Object.keys(p.enemies)[i % Object.keys(p.enemies).length] }));
        syncForgeSkills(p);
        p.hero.startSkill = 'kn-0';
        TG_EDITOR.store.saveNow();
      }
      if ('${mech}' === 'custom') {
        // hình tự vẽ: 3 khung 20x28 (khác cỡ thường) cho nhân vật chính, mọi kẻ địch và đồ trang trí
        const p = TG_EDITOR.store.project;
        const cv = document.createElement('canvas'); cv.width = 60; cv.height = 28;
        const g = cv.getContext('2d');
        ['#e44', '#4e4', '#44e'].forEach((col, i) => { g.fillStyle = col; g.fillRect(i * 20 + 4, 2, 12, 26); });
        const one = document.createElement('canvas'); one.width = 9; one.height = 5; one.getContext('2d').fillRect(0, 0, 9, 5);
        p.assets = { ...p.assets, drawn1: { kind: 'image', name: 'Vẽ tay', src: cv.toDataURL(), w: 60, h: 28, frameW: 20, frameH: 28, frames: 3, start: 0, fps: 6, size: 0, facesLeft: false, drawn: true },
          tiny: { kind: 'image', name: 'Nhỏ', src: one.toDataURL(), w: 9, h: 5, frameW: 9, frameH: 5, frames: 4, start: 2, fps: 0, size: 0, facesLeft: true, drawn: true } };
        p.hero.asset = 'drawn1';
        Object.values(p.enemies).forEach((e, i) => (e.asset = i % 2 ? 'tiny' : 'drawn1'));
        const b = p.biomes[0];
        const rows = (b.map?.rows ?? []).map((r) => [...r]);
        if (rows.length) {
          for (let y = 1; y < rows.length - 1; y++) for (let x = 1; x < rows[0].length - 1; x++) if (rows[y][x] === '.' && Math.random() < 0.03) { rows[y][x] = 'A'; b.map.props[x + ',' + y] = { sprite: Math.random() < 0.5 ? 'drawn1' : 'tiny', size: 30, flip: true }; }
          b.map.rows = rows.map((r) => r.join(''));
        }
        TG_EDITOR.store.saveNow();
      }
      TG_EDITOR.show('home'); await new Promise((r) => setTimeout(r, 200));
      TG_EDITOR.show('play');
      return true;
      } catch (e) { console.error('SETUP ' + e.stack); }
    })()`);
    const frame = () => win.webContents.mainFrame.framesInSubtree.find((f) => f.url.includes('play.html'));
    let ready = false;
    for (let i = 0; i < 150; i++) {
      try { if (frame() && (await frame().executeJavaScript(`!!(window.TG_GAME && TG_GAME.scene.getScene('game')?.run !== undefined && TG_GAME.scene.getScene('game').sys.isActive())`))) { ready = true; break; } } catch {}
      await sleep(100);
    }
    if (!ready) { report.push({ c, errs: ['KHÔNG MỞ ĐƯỢC GAME'], console: consoleErrs.slice() }); console.log(`✗ ${c}: không mở được game`, consoleErrs.slice(0, 5).join(' | ').slice(0, 1500)); try { console.log('   iframe:', await frame()?.executeJavaScript(`JSON.stringify({ errs: window.TG_ERRORS, scene: !!window.TG_GAME, body: document.body.innerText.slice(0, 300) })`)); } catch (e) { console.log('   ', e.message); } continue; }
    const f = frame();
    await f.executeJavaScript(`(() => {
      const s = TG_GAME.scene.getScene('game');
      window.__errs = window.__errs ?? [];
      if (!window.__hooked) {
        window.__hooked = true;
        window.addEventListener('error', (e) => __errs.push(e.error?.stack || e.message));
        window.addEventListener('unhandledrejection', (e) => __errs.push(String(e.reason?.stack || e.reason)));
      }
      window.__stats = { biomes: new Set(), modes: new Set(), deaths: 0, wins: 0, actions: 0, stages: 0, mechUse: 0, stuck: 0, out: 0 };
      const HONEST = ${process.env.TG_PLAY_HONEST ? 'true' : 'false'};
      // kiểm tra bất biến mỗi khung: người chơi không kẹt trong ô đặc lâu, không rơi khỏi bản đồ
      let stuckT = 0;
      const check = () => {
        if (s.mode === 'playing' && s.player?.body?.body && s.ground && s.level) {
          const b = s.player.body.body;
          const tiles = s.ground.getTilesWithinWorldXY(b.left + 2, b.top + 2, b.width - 4, b.height - 4).filter((t) => t.collides);
          if (tiles.length) { stuckT++; if (stuckT === 40) { __stats.stuck++; const cx = Math.floor(b.center.x / 16), cy = Math.floor(b.center.y / 16); __errs.push('KẸT trong tường tại ô ' + cx + ',' + cy + ' vùng ' + s.run?.biome + ' ô gốc=' + JSON.stringify((s.level.handRows ?? TG_PROJECT.biomes[s.run?.biome]?.map?.rows)?.slice(cy - 1, cy + 2).map((r) => r.slice(cx - 2, cx + 3))) + ' lưới=' + JSON.stringify(s.level.grid.slice(cy - 1, cy + 2).map((r) => (Array.isArray(r) ? r.join('') : r).slice(cx - 2, cx + 3))) + ' việc cuối=' + window.__last + ' cách ' + Math.round(performance.now() - window.__lastT) + 'ms state=' + s.player.state); } }
          else stuckT = 0;
          const W = s.level.grid[0].length * 16, H = s.level.grid.length * 16;
          if (b.center.x < -8 || b.center.x > W + 8 || b.center.y < -40 || b.center.y > H + 32) { __stats.out++; if (__stats.out === 1) __errs.push('RƠI KHỎI BẢN ĐỒ tại ' + Math.round(b.center.x) + ',' + Math.round(b.center.y) + ' (bản đồ ' + W + 'x' + H + ') vùng ' + s.run?.biome); }
        }
        window.__chk = requestAnimationFrame(check);
      };
      cancelAnimationFrame(window.__chk); check();
      const keys = ['KeyD', 'KeyA', 'KeyW', 'KeyS', 'Space', 'KeyJ', 'KeyK', 'KeyL', 'KeyQ', 'KeyE', 'ArrowUp', 'ArrowDown', 'ShiftLeft'];
      const down = new Set();
      const rnd = (a) => a[Math.floor(Math.random() * a.length)];
      let immortalUntil = performance.now() + 15000;
      const stageIds = (TG_PROJECT.campaign?.enabled ? TG_PROJECT.campaign.chapters.flatMap((c) => c.stages.map((st) => st.id)) : []);
      const begin = () => { const o = document.querySelector('.tt-overlay'); if (o) o.hidden = true; s.startRun(stageIds.length ? rnd(stageIds) : null); __stats.stages++; };
      if (s.mode !== 'playing') begin();
      window.__bot = setInterval(() => {
        try {
          __stats.modes.add(s.mode);
          if (s.run) __stats.biomes.add(s.run.biome);
          if (s.mode === 'rest') return s.continueRun(rnd(['survival', 'brutality', 'swift', null]));
          if (s.mode === 'dead' || s.mode === 'victory') {
            if (s.mode === 'dead') __stats.deaths++; else __stats.wins++;
            s.quitToMenu();
            setTimeout(begin, 300);
            immortalUntil = performance.now() + 15000;
            return;
          }
          if (s.mode !== 'playing' || !s.player) return;
          if (performance.now() < immortalUntil) s.run.hp = s.run.maxHp;
          for (const k of keys) {
            const want = Math.random() < (k === 'KeyJ' ? 0.5 : k === 'KeyD' ? 0.5 : 0.15);
            if (want && !down.has(k)) { down.add(k); window.dispatchEvent(new KeyboardEvent('keydown', { code: k, key: k })); }
            else if (!want && down.has(k)) { down.delete(k); window.dispatchEvent(new KeyboardEvent('keyup', { code: k, key: k })); }
          }
          if (HONEST) {
            // chơi thật: chỉ bấm phím, thỉnh thoảng E và qua cửa khi đứng gần
            s.run.hp = s.run.maxHp;
            if (Math.random() < 0.006) s.completeBiome?.();
            return;
          }
          if (Math.random() < 0.15) {
            __stats.actions++;
            const alive = s.enemies.filter((e) => !e.dead);
            const r = Math.random();
            if ('${mech}' === 'forge' && Math.random() < 0.5) { const ks = Object.keys(TG_PROJECT.skills).filter((k) => TG_PROJECT.skills[k].forge); s.run.skill = rnd(ks); s.player.skillCd = 0; s.player.useSkill?.(); }
            const tp = (x, y, why) => { const t = s.ground.getTileAtWorldXY(x, y); if (t?.collides) return; s.player.body.body.reset(x, y); window.__last = 'tp ' + why; window.__lastT = performance.now(); };
            const mechs = s.mech?.state?.items ?? s.mech?.items ?? [];
            if (r < 0.3 && alive.length) {
              const e = rnd(alive); tp(e.x - 18, e.y - 4, 'quái'); e.active = true;
              if (e.boss && Math.random() < 0.3) e.hp = Math.min(e.hp, 25);
            } else if (r < 0.55 && s.interactables.length) {
              const it = rnd(s.interactables); tp(it.x, it.y + 4, 'đồ ' + it.label);
              __stats.mechUse++;
              it.use?.(); window.__last = 'dùng ' + it.label; window.__lastT = performance.now();
            } else if (r < 0.65) {
              for (const e of alive) if (!e.boss) e.takeHit(9999, { fromX: s.player.x, knock: 50 });
            } else if (r < 0.72) {
              s.completeBiome?.();
            } else if (r < 0.76 && performance.now() > immortalUntil) {
              s.run.hp = 1;
            } else if (r < 0.85 && s.level?.mech?.length) {
              const m = rnd(s.level.mech); tp(m.x * 16 + 8, m.y * 16 + 4, 'cơ chế ' + m.ch); __stats.mechUse++;
            } else {
              s.player.useSkill?.();
            }
          }
        } catch (err) { __errs.push('BOT: ' + (err.stack || err)); }
      }, 100);
      return true;
    })()`);
    await sleep(SECONDS * 1000);
    const out = JSON.parse(await f.executeJavaScript(`(() => { clearInterval(__bot); const r = JSON.stringify({ stats: { ...__stats, biomes: [...__stats.biomes], modes: [...__stats.modes] }, fps: Math.round(TG_GAME.loop.actualFps), errs: [...__errs, ...(window.TG_ERRORS ?? [])].map((e) => String(e).split('\\n').slice(0, 7).join('\\n')) }); __errs.length = 0; if (window.TG_ERRORS) TG_ERRORS.length = 0; return r; })()`));
    const errs = [...new Set(out.errs)];
    const cons = [...new Set(consoleErrs)].filter((m) => !/favicon|404/.test(m));
    report.push({ c, stats: out.stats, fps: out.fps, errs, console: cons });
    console.log(`${errs.length || cons.length ? '✗' : '✓'} ${c} · fps ${out.fps} · ${JSON.stringify(out.stats)}`);
    for (const e of errs.slice(0, 6)) console.log('   -', e.replace(/http:\/\/127\.0\.0\.1:\d+\//g, '').replace(/\n/g, '\n     '));
    for (const e of cons.slice(0, 4)) console.log('   console:', e.slice(0, 400));
    if (process.env.TG_WEB_OUT) fs.writeFileSync(path.join(process.env.TG_WEB_OUT, `play-${c.replace(':', '-')}.png`), (await win.webContents.capturePage()).toPNG());
  }
  const bad = report.filter((r) => r.errs.length || r.console.length);
  console.log(`\nXong ${report.length} trường hợp, ${bad.length} có lỗi.`);
  app.exit(bad.length ? 1 : 0);
});
