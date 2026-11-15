// Thử các phần mới của trình làm game: Thư viện tướng, tướng tự ghép, bản quyền khi xuất, nút đăng nhập Google,
// vùng đất khác kiểu bản đồ (nhân vật giữ nguyên khi sang vùng khác kiểu), kích thước nhân vật.
module.exports = async ({ js, sleep, waitFor, frameOf, shot }) => {
  const ok = (name, cond, detail = '') => { console.log(`${cond ? '  ✓' : '  ✕'} ${name}${!cond && detail ? ` - ${detail}` : ''}`); if (!cond) process.exitCode = 1; };
  await waitFor(() => js(`!!window.TG_EDITOR && !!TG_EDITOR.store.project`), 15000, 'editor');
  await js(`(() => { localStorage.setItem('tg-web.tourDone', '1'); document.querySelector('#tour .btn')?.click(); window.confirm = () => true; window.alert = () => {}; window.prompt = () => 'Tướng Ghép'; return true; })()`);
  // ---- Thư viện tướng
  await js(`(() => { TG_EDITOR.store.create('Thử mới', 'dungeon'); TG_EDITOR.show('heroes'); return true; })()`);
  await waitFor(() => js(`document.querySelectorAll('[data-kit]').length === 126`), 8000, 'thư viện tướng');
  await js(`(document.querySelector('[data-role="assassin"]').click(), true)`);
  await sleep(200);
  ok('Thư viện tướng: 126 tướng, lọc theo vai trò', await js(`document.querySelectorAll('[data-kit]').length === 21 && [...document.querySelectorAll('[data-kit]')].every((b) => b.dataset.kit.startsWith('assassin-'))`));
  await js(`(document.querySelector('[data-kit="assassin-thunder"]').click(), true)`);
  await waitFor(() => frameOf('lab=1') && frameOf('lab=1').executeJavaScript(`!!(window.TG_GAME && TG_GAME.scene.getScene('game')?.mode === 'playing' && window.TG_PROJECT?.abilities?.__kit)`), 20000, 'xem chiêu');
  ok('Bấm tướng: khung bên phải chạy chiêu của tướng đó', await frameOf('lab=1').executeJavaScript(`!!TG_PROJECT.abilities.__kit && TG_PROJECT.meta.lab.ability === '__kit'`));
  await js(`(document.querySelector('#kit-apply').click(), true)`);
  await sleep(200);
  ok('"Dùng cả bộ": 5 chiêu vào dự án, K U I O gắn phím', await js(`(() => { const p = TG_EDITOR.store.project; return ['k', 'u', 'i', 'o', 'p'].every((k) => p.abilities['kit-assassin-thunder-' + k]) && p.hero.slots.O === 'ability:kit-assassin-thunder-o'; })()`));
  // tướng tự ghép: K của Pháp Sư Lửa + U của Hộ Vệ Thép
  await js(`(() => { document.querySelector('[data-mix-slot="0"]').click(); return true; })()`);
  await sleep(150);
  await js(`(() => { const i = document.querySelector('#mix-search'); i.value = 'Hoả Tiễn'; i.dispatchEvent(new Event('input')); return true; })()`);
  await sleep(250);
  await js(`(document.querySelector('[data-pool="kit:mage-fire:0"]').click(), true)`);
  await sleep(150);
  await js(`(document.querySelector('[data-mix-slot="1"]').click(), true)`);
  await sleep(150);
  await js(`(() => { const i = document.querySelector('#mix-search'); i.value = 'Thiết Thuẫn'; i.dispatchEvent(new Event('input')); return true; })()`);
  await sleep(250);
  await js(`(document.querySelector('[data-pool="kit:tank-metal:1"]').click(), true)`);
  await sleep(150);
  await js(`(document.querySelector('#kit-mix-roster').click(), true)`);
  await sleep(200);
  ok('Tướng tự ghép: chiêu của nhiều tướng ghép thành tướng mới (lưu vào đội hình Đấu trường)', await js(`(() => { const r = TG_EDITOR.store.project.roster?.[0]; return r && r.name === 'Tướng Ghép' && r.skills.filter(Boolean).length === 2; })()`));
  await shot('ed1-heroes');
  // ---- kích thước nhân vật
  await js(`(() => { TG_EDITOR.store.project.hero.scale = 1.8; TG_EDITOR.store.changed('hero'); TG_EDITOR.show('play'); return true; })()`);
  await waitFor(() => frameOf('play.html?embed') && frameOf('play.html?embed').executeJavaScript(`!!(window.TG_GAME && TG_GAME.scene.getScene('game')?.mode === 'playing' && TG_GAME.scene.getScene('game').player)`), 20000, 'chơi thử');
  ok('Kích thước nhân vật chỉnh được (to gấp 1.8)', await frameOf('play.html?embed').executeJavaScript(`(() => { const p = TG_GAME.scene.getScene('game').player; return p.sc === 1.8 && p.sprite.displayHeight > 36; })()`));
  // ---- bản quyền
  await js(`(() => { TG_EDITOR.show('export'); return true; })()`);
  await sleep(300);
  await js(`(() => { const i = document.querySelector('[data-copyright="owner"]'); i.value = 'Studio Nhỏ'; i.dispatchEvent(new Event('input')); i.dispatchEvent(new Event('change')); return true; })()`);
  await sleep(150);
  ok('Bản quyền: tác giả hiện ngay ở ô xem trước', await js(`document.querySelector('.cr-preview').textContent.includes('Studio Nhỏ') && TG_EDITOR.store.project.copyright.owner === 'Studio Nhỏ'`));
  const zip = await js(`(async () => { const { buildGameZip } = await import('./editor/export.js'); const { unzipSync, strFromU8 } = await import('./vendor/fflate.js'); const b = await buildGameZip(TG_EDITOR.store.project); const z = unzipSync(new Uint8Array(await b.arrayBuffer())); return { lic: strFromU8(z['LICENSE.txt'] ?? new Uint8Array()), html: strFromU8(z['index.html']).slice(0, 400), arena: !!z['runtime/arena.js'] && !!z['vendor/peerjs.min.js'] && !!z['runtime/kits.js'] }; })()`);
  ok('Game xuất ra có LICENSE.txt, dòng bản quyền trong index.html, đủ file Đấu trường', zip.lic.includes('Studio Nhỏ') && zip.html.includes('Studio Nhỏ') && zip.arena, JSON.stringify(zip).slice(0, 300));
  await js(`(() => { TG_EDITOR.show('play'); return true; })()`);
  await waitFor(() => frameOf('play.html?embed') && frameOf('play.html?embed').executeJavaScript(`!!(window.TG_GAME && TG_GAME.scene.getScene('game')?.mode === 'playing')`), 20000, 'chơi thử');
  await sleep(300);
  ok('Dấu bản quyền hiện ở góc màn hình game', await frameOf('play.html?embed').executeJavaScript(`(document.querySelector('.tt-mark')?.textContent ?? '').includes('Studio Nhỏ') && !document.querySelector('.tt-mark').hidden`));
  // ---- nút đăng nhập Google (website chưa đặt mã: hiện hướng dẫn cho chủ website)
  await js(`(document.querySelector('#btn-account').click(), true)`);
  await sleep(500);
  ok('Nút đăng nhập Google: chưa cấu hình thì hướng dẫn chủ website bật', await js(`!document.querySelector('.account-pop').hidden && document.querySelector('.account-pop').textContent.includes('GOOGLE_CLIENT_ID')`));
  await shot('ed2-account');
  await js(`(document.body.click(), true)`);
  // ---- vùng đất khác kiểu bản đồ
  await js(`(() => { TG_EDITOR.show('biomes'); return true; })()`);
  await sleep(300);
  await js(`(document.querySelector('[data-biome-genre="topdown"]').click(), true)`);
  await sleep(200);
  ok('Vùng đất: chọn kiểu bản đồ riêng (đi tự do trong game màn hình ngang)', await js(`TG_EDITOR.store.project.biomes[0].genre === 'topdown'`));
  await js(`(() => { const p = TG_EDITOR.store.project; delete p.biomes[0].genre; p.biomes[1].genre = 'topdown'; TG_EDITOR.store.changed('biomes'); TG_EDITOR.show('rooms'); return true; })()`);
  await sleep(400);
  await js(`(() => { const p = TG_EDITOR.store.project; return true; })()`);
  await js(`(() => { TG_EDITOR.show('play'); return true; })()`);
  await sleep(200);
  await js(`(() => { TG_EDITOR.show('play'); return true; })()`);
  await waitFor(() => frameOf('play.html?embed') && frameOf('play.html?embed').executeJavaScript(`!!(window.TG_GAME && TG_GAME.scene.getScene('game')?.mode === 'playing' && !TG_GAME.scene.getScene('game').topdown)`), 20000, 'vùng 1 màn hình ngang');
  const pf = () => frameOf('play.html?embed');
  await pf().executeJavaScript(`(() => { const s = TG_GAME.scene.getScene('game'); s.run.gold = 55; s.completeBiome(); return true; })()`);
  await sleep(400);
  await pf().executeJavaScript(`(() => { TG_GAME.scene.getScene('game').continueRun(null); return true; })()`);
  await waitFor(() => pf().executeJavaScript(`(() => { const s = TG_GAME.scene.getScene('game'); return !!(s?.topdown && s.mode === 'playing' && s.player); })()`), 15000, 'sang vùng đi tự do');
  const st = JSON.parse(await pf().executeJavaScript(`JSON.stringify({ biome: TG_GAME.scene.getScene('game').run.biome, gold: TG_GAME.scene.getScene('game').run.gold, slots: window.TG_PROJECT.hero.slots.O, archs: [...new Set(TG_GAME.scene.getScene('game').enemies.map((e) => e.arch))] })`));
  ok('Sang vùng đi tự do: game tự đổi cách chơi, giữ vàng + bộ kỹ năng, kẻ địch đổi hành vi', st.biome === 1 && st.gold === 55 && /kit-/.test(st.slots) && st.archs.every((a) => a.startsWith('td-')), JSON.stringify(st));
  await pf().executeJavaScript(`(() => { const s = TG_GAME.scene.getScene('game'); s.scripts.castAbility('kit-assassin-thunder-k'); s.scripts.castAbility('kit-assassin-thunder-o'); return true; })()`);
  await sleep(800);
  await shot('ed3-mixed', '.pane-play .play-frame');
  ok('Không có lỗi JavaScript', await pf().executeJavaScript(`!(window.TG_ERRORS ?? []).length && !(window.TG_CODE_ERRORS ?? []).length`), await pf().executeJavaScript(`JSON.stringify([window.TG_ERRORS, window.TG_CODE_ERRORS])`));
};
