// Thử Đấu trường: 2 khung game cùng máy nối nhau (BroadcastChannel, giống 2 người chơi online) + đấu với máy.
// TG_RUNNER=web-shot-runner.cjs TG_SCENARIO=scripts/scenarios/arena.cjs node scripts/web-test.mjs
module.exports = async ({ win, js, shot, sleep, waitFor }) => {
  const frames = () => win.webContents.mainFrame.framesInSubtree.filter((f) => f.url.includes('play.html?arena-test'));
  const A = () => frames().find((f) => f.url.includes('who=A'));
  const B = () => frames().find((f) => f.url.includes('who=B'));
  const ok = (name, cond, detail = '') => { console.log(`${cond ? '  ✓' : '  ✕'} ${name}${!cond && detail ? ` - ${detail}` : ''}`); if (!cond) process.exitCode = 1; return cond; };
  const genre = process.env.TG_ARENA_MAP ?? 'arena-plat';
  await js(`(() => { document.body.innerHTML = ''; document.body.style.cssText = 'margin:0;background:#000'; for (const w of ['A', 'B']) { const f = document.createElement('iframe'); f.src = 'play.html?arena-test&who=' + w; f.style.cssText = 'width:640px;height:360px;border:0;display:block'; document.body.append(f); } return true; })()`);
  await waitFor(() => A() && B() && A().executeJavaScript(`!!window.TG_ARENA && TG_GAME.scene.getScene('game')?.mode === 'menu'`) && B().executeJavaScript(`!!window.TG_ARENA && TG_GAME.scene.getScene('game')?.mode === 'menu'`), 30000, 'hai khung game');
  await A().executeJavaScript(`TG_ARENA.set({ champ: 'kit:mage-fire', map: ${JSON.stringify(genre)}, slots: { U: 'kit:tank-metal:1' } }), true`);
  await B().executeJavaScript(`TG_ARENA.set({ champ: 'kit:tank-earth' }), true`);
  await A().executeJavaScript(`TG_ARENA.menu(), true`);
  await sleep(300);
  await shot('ar0-menu');
  await A().executeJavaScript(`TG_ARENA.host('TEST1', { local: true }), true`);
  await sleep(400);
  await B().executeJavaScript(`TG_ARENA.join('TEST1', { local: true }), true`);
  const ready = (f) => f.executeJavaScript(`(() => { const s = TG_GAME.scene.getScene('game'); const m = TG_ARENA.match; return !!(m && s?.mode === 'playing' && s.player && m.remoteFighter?.sprite?.active); })()`);
  await waitFor(async () => (await ready(A())) && (await ready(B())), 20000, 'trận online bắt đầu');
  await sleep(600);
  const info = (f) => f.executeJavaScript(`(() => { const s = TG_GAME.scene.getScene('game'); const r = TG_ARENA.match.remoteFighter; return JSON.stringify({ td: !!s.topdown, me: [Math.round(s.player.x), Math.round(s.player.y)], hp: s.run.hp, remote: [Math.round(r.x), Math.round(r.y)], rhp: r.hp, score: TG_ARENA.match.score, slots: TG_GAME.scene.getScene('game') && window.TG_PROJECT.hero.slots }); })()`);
  const a0 = JSON.parse(await info(A()));
  const b0 = JSON.parse(await info(B()));
  ok('Hai người chơi vào trận, mỗi bên thấy bóng của đối thủ ở phía bên kia', Math.abs(a0.remote[0] - b0.me[0]) < 24 && Math.abs(b0.remote[0] - a0.me[0]) < 24, JSON.stringify({ a0, b0 }));
  ok('Đổi chiêu tuỳ ý trước trận (ô U lấy chiêu của tướng khác)', /ar-U/.test(JSON.stringify(a0.slots)));
  // A áp sát rồi tung chiêu K (bắn lửa) vào B
  await A().executeJavaScript(`(() => { const s = TG_GAME.scene.getScene('game'); const r = TG_ARENA.match.remoteFighter; const b = s.player.body.body; b.reset(r.x - 50, s.topdown ? r.y : b.center.y); s.player.facing = 1; s.player.aim = 0; return true; })()`);
  await sleep(300);
  const hpB = JSON.parse(await info(B())).hp;
  await A().executeJavaScript(`TG_GAME.scene.getScene('game').scripts.castAbility('ar-K'), true`);
  await sleep(900);
  const b1 = JSON.parse(await info(B()));
  ok('Chiêu của A trúng bóng → B mất máu trên máy B', b1.hp < hpB, `${hpB} → ${b1.hp}`);
  await shot('ar1-online');
  // B tung chiêu: A thấy hình ảnh diễn lại (không có lỗi)
  await B().executeJavaScript(`(() => { const s = TG_GAME.scene.getScene('game'); s.player.facing = -1; s.player.aim = Math.PI; s.scripts.castAbility('ar-U'); s.scripts.castAbility('ar-K'); return true; })()`);
  await sleep(700);
  ok('A thấy chiêu của B (diễn lại hình ảnh)', await A().executeJavaScript(`TG_GAME.scene.getScene('game').children.list.some((o) => o.blendMode === 1 && o.active) || TG_GAME.scene.getScene('game').projectiles.some((p) => p.owner === 'ghost')`));
  // hạ B 3 lần → A thắng
  for (let i = 0; i < 3; i++) {
    await waitFor(() => B().executeJavaScript(`TG_GAME.scene.getScene('game')?.player?.state !== 'dead' && TG_GAME.scene.getScene('game').mode === 'playing'`), 8000, 'B hồi sinh').catch(() => null);
    await A().executeJavaScript(`(() => { const r = TG_ARENA.match?.remoteFighter; if (r) { r.ghostly = false; r.takeHit(5000, {}); } return true; })()`);
    await sleep(2600);
  }
  await sleep(500);
  const endA = await A().executeJavaScript(`document.querySelector('.tt-overlay h2')?.textContent ?? ''`);
  const endB = await B().executeJavaScript(`document.querySelector('.tt-overlay h2')?.textContent ?? ''`);
  ok('Hạ đối thủ 3 lần: A thắng, B thua, cả hai về bảng kết quả', /Chiến thắng/.test(endA) && /Thất bại/.test(endB), `${endA} / ${endB}`);
  await shot('ar2-result');
  ok('Hết trận: dự án game được trả lại như cũ', await A().executeJavaScript(`!window.TG_PROJECT.arena && !TG_ARENA.match?.ended === false || !window.TG_PROJECT.arena`));
  // đấu với máy
  await A().executeJavaScript(`TG_ARENA.set({ map: 'arena-td' }), TG_ARENA.bot(), true`);
  await waitFor(() => A().executeJavaScript(`(() => { const s = TG_GAME.scene.getScene('game'); return !!(s?.topdown && s.mode === 'playing' && s.enemies.some((e) => e.id === '__rival' && !e.dead)); })()`), 20000, 'đấu với máy');
  await A().executeJavaScript(`(() => { const s = TG_GAME.scene.getScene('game'); const e = s.enemies.find((x) => x.id === '__rival'); const b = s.player.body.body; b.reset(e.x - 40, e.y); return true; })()`);
  await sleep(5000);
  const botHurt = await A().executeJavaScript(`TG_GAME.scene.getScene('game').run.hp < TG_GAME.scene.getScene('game').run.maxHp || TG_ARENA.match.score.them > 0`);
  ok('Máy tự tung chiêu của tướng đối thủ (mình mất máu)', botHurt);
  await shot('ar3-bot');
  for (let i = 0; i < 3; i++) {
    await waitFor(() => A().executeJavaScript(`TG_GAME.scene.getScene('game')?.enemies.some((e) => e.id === '__rival' && !e.dead)`), 8000, 'máy hồi sinh').catch(() => null);
    await A().executeJavaScript(`(() => { const e = TG_GAME.scene.getScene('game').enemies.find((x) => x.id === '__rival' && !x.dead); if (e) e.takeHit(99999, { fromX: e.x - 1 }); return true; })()`);
    await sleep(1900);
  }
  await sleep(400);
  ok('Hạ máy 3 lần → thắng', /Chiến thắng/.test(await A().executeJavaScript(`document.querySelector('.tt-overlay h2')?.textContent ?? ''`)));
  const errs = async (f) => f.executeJavaScript(`JSON.stringify([(window.TG_ERRORS ?? []).map((x) => x.slice(0, 300)), window.TG_CODE_ERRORS ?? []])`);
  const ea = await errs(A());
  const eb = await errs(B());
  ok('Không có lỗi JavaScript ở cả hai máy', ea === '[[],[]]' && eb === '[[],[]]', `${ea} ${eb}`);
};
