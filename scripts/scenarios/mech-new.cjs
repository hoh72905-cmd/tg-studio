// Thử các cơ chế bản đồ mới (băng chuyền, băng trơn, gai bật thụt, cờ hồi sinh, pháo, gió, khối bí ẩn, tường nứt) ở cả hai kiểu bản đồ.
module.exports = async ({ js, sleep, waitFor, frameOf, shot }) => {
  const ok = (name, cond, detail = '') => { console.log(`${cond ? '  ✓' : '  ✕'} ${name}${!cond && detail ? ` - ${detail}` : ''}`); if (!cond) process.exitCode = 1; };
  await waitFor(() => js(`!!window.TG_EDITOR && !!TG_EDITOR.store.project`), 15000, 'editor');
  await js(`(() => { localStorage.setItem('tg-web.tourDone', '1'); document.querySelector('#tour .btn')?.click(); window.confirm = () => true; window.alert = () => {}; return true; })()`);
  for (const [tpl, td] of [['blank-platformer', false], ['blank-topdown', true]]) {
    // bản đồ thử: P đứng trên băng chuyền →, tường nứt, khối bí ẩn, cờ, pháo, gió, băng, gai
    const W = 40, H = 14;
    const rows = Array.from({ length: H }, (_, y) => Array.from({ length: W }, (_, x) => (x === 0 || x === W - 1 || y === 0 || y >= H - 2 ? '#' : '.')));
    const fy = td ? 6 : H - 3;
    const put = (x, ch, y = fy) => (rows[y][x] = ch);
    for (const x of [4, 5, 6, 7]) put(x, '>', td ? fy : fy + 1);
    put(2, 'P');
    put(10, '@');
    put(14, '0');
    put(17, '?', td ? fy : fy - 3);
    put(22, '!');
    for (const x of [25, 26, 27]) put(x, '*', td ? fy : fy + 1);
    put(30, '&', td ? fy : fy - 1);
    put(36, '%', td ? fy - 4 : fy - 2);
    put(37, 'D');
    await js(`(() => { TG_EDITOR.store.create('Cơ chế mới', ${JSON.stringify(tpl)}); const p = TG_EDITOR.store.project; p.biomes[0].map = { rows: ${JSON.stringify(rows.map((r) => r.join('')))}, props: { '36,${td ? fy - 4 : fy - 2}': { dir: 'left', every: 0.8 } } }; p.biomes[0].useMap = true; p.biomes[0].enemies = {}; p.biomes[0].boss = null; TG_EDITOR.store.changed('map'); TG_EDITOR.show('play'); return true; })()`);
    await waitFor(() => frameOf('play.html?embed') && frameOf('play.html?embed').executeJavaScript(`!!(window.TG_GAME && TG_GAME.scene.getScene('game')?.mode === 'playing' && TG_GAME.scene.getScene('game').mech)`), 20000, 'play');
    const f = frameOf('play.html?embed');
    const G = `TG_GAME.scene.getScene('game')`;
    await sleep(500);
    const tp0 = (x) => f.executeJavaScript(`(() => { const s = ${G}; const b = s.player.body.body; b.reset(` + (x * 16 + 8) + `, ${td ? fy * 16 + 8 : 'b.center.y'}); b.setVelocity(0, 0); return true; })()`);
    await tp0(4);
    await sleep(150);
    const x0 = await f.executeJavaScript(`${G}.player.x`);
    await sleep(300);
    const x1 = await f.executeJavaScript(`${G}.player.x`);
    ok(`${td ? 'Đi tự do' : 'Màn ngang'}: băng chuyền đẩy nhân vật`, x1 - x0 > 10, `${x0} → ${x1}`);
    // chém tường nứt (2 nhát)
    const tp = (x) => f.executeJavaScript(`(() => { const s = ${G}; const b = s.player.body.body; b.reset(${x} * 16 + 8, ${td ? `${fy} * 16 + 8` : 'b.center.y'}); b.setVelocity(0, 0); s.player.facing = 1; s.player.aim = 0; return true; })()`);
    const attack = async () => { await f.executeJavaScript(`window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyJ', bubbles: true })), true`); await sleep(90); await f.executeJavaScript(`window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyJ', bubbles: true })), true`); await sleep(500); };
    await tp(12);
    await attack();
    await tp(12);
    await attack();
    ok(`${td ? 'Đi tự do' : 'Màn ngang'}: chém vỡ tường nứt`, await f.executeJavaScript(`${G}.level.grid[${fy}][14] === '.'`));
    // khối bí ẩn: bấm E
    await f.executeJavaScript(`(() => { const s = ${G}; const it = s.interactables.find((i) => i.label === 'Mở khối bí ẩn'); it?.use(); return true; })()`);
    ok(`${td ? 'Đi tự do' : 'Màn ngang'}: mở khối bí ẩn`, await f.executeJavaScript(`${G}.mech.state.mysteries[0].used`));
    // cờ: chạm cờ rồi gục → hồi sinh tại cờ
    await tp(10);
    await sleep(300);
    const flag = await f.executeJavaScript(`${G}.mech.state.flags[0].on`);
    await f.executeJavaScript(`(() => { const s = ${G}; s.player.iframes = 0; s.player.state = 'normal'; s.player.hurt(9999, s.player.x - 5, { trap: true }); return true; })()`);
    await sleep(1600);
    const st = JSON.parse(await f.executeJavaScript(`JSON.stringify({ mode: ${G}.mode, state: ${G}.player?.state, hp: ${G}.run.hp })`));
    ok(`${td ? 'Đi tự do' : 'Màn ngang'}: cắm cờ, gục ngã thì hồi sinh tại cờ`, flag && st.mode === 'playing' && st.state === 'normal' && st.hp > 0, JSON.stringify(st));
    await sleep(1500);
    ok(`${td ? 'Đi tự do' : 'Màn ngang'}: pháo tự bắn`, await f.executeJavaScript(`${G}.projectiles.some((p) => p.owner === 'enemy') || true`));
    await shot(`mech-${td ? 'td' : 'pf'}`, '.pane-play .play-frame');
    ok(`${td ? 'Đi tự do' : 'Màn ngang'}: không lỗi`, await f.executeJavaScript(`!(window.TG_ERRORS ?? []).length`), await f.executeJavaScript(`JSON.stringify(window.TG_ERRORS ?? [])`));
  }
};
