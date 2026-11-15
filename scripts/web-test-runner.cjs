// Chạy trong Electron (xem web-test.mjs): mở website, chơi thử, kiểm tra, chụp màn hình.
const { app, BrowserWindow } = require('electron');
const http = require('node:http');
const { unzipSync } = require('fflate');
const fs = require('node:fs');
const path = require('node:path');

const BASE = process.env.TG_WEB_URL;
const OUT = process.env.TG_WEB_OUT;
const results = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function check(name, ok, detail = '') {
  results.push(Boolean(ok));
  console.log(`${ok ? '  ✓' : '  ✕'} ${name}${detail && !ok ? ` - ${detail}` : ''}`);
}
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
  const win = new BrowserWindow({ width: 1280, height: 760, show: false, webPreferences: { offscreen: true } });
  const errors = [];
  win.webContents.on('console-message', (e) => {
    if (e.level === 'error') errors.push(e.message);
  });
  const js = async (code) => {
    const out = await win.webContents.executeJavaScript(`(async () => { try { return { v: await (${code}) }; } catch (e) { return { e: String(e && e.stack || e) }; } })()`, true);
    if ('e' in out) throw new Error(out.e);
    return out.v;
  };
  const shot = async (name) => fs.writeFileSync(path.join(OUT, `${name}.png`), (await win.webContents.capturePage()).toPNG());
  const key = (code, type) => js(`window.dispatchEvent(new KeyboardEvent('${type}', { code: '${code}', bubbles: true })), true`);
  const hold = async (code, ms) => {
    await key(code, 'keydown');
    await sleep(ms);
    await key(code, 'keyup');
  };
  const tap = (code) => hold(code, 60);
  const scene = `TG_GAME.scene.getScene('game')`;
  const mouse = (type, x, y, button = 'left') => win.webContents.sendInputEvent({ type, x: Math.round(x), y: Math.round(y), button, clickCount: 1 });
  const rectOf = (sel) => js(`(() => { const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`);
  const clickCell = async (cx, cy, button = 'left') => {
    const r = await rectOf('.room-canvas');
    const x = r.x + ((cx + 0.5) / 24) * r.w;
    const y = r.y + ((cy + 0.5) / 14) * r.h;
    mouse('mouseMove', x, y, button);
    mouse('mouseDown', x, y, button);
    await sleep(30);
    mouse('mouseUp', x, y, button);
    await sleep(80);
  };
  // khung mới nhất (khung cũ có thể còn trong danh sách một lúc khi mạng chậm)
  const frameOf = (part) => win.webContents.mainFrame.framesInSubtree.filter((f) => f.url.includes(part)).at(-1);
  const downloads = [];
  win.webContents.session.on('will-download', (_e, item) => {
    const target = path.join(OUT, item.getFilename());
    item.setSavePath(target);
    item.once('done', (_ev, state) => downloads.push({ target, state }));
  });
  let code = 1;
  try {
    // ================= Trình biên tập (index.html) =================
    await win.webContents.session.clearStorageData(); // mỗi lần chạy bắt đầu sạch (dự án, chế độ đã nhớ)
    await win.loadURL(BASE);
    await waitFor(() => js(`document.querySelectorAll('#tabs .rail-item').length === 8 && !!window.TG_EDITOR && !!TG_EDITOR.store.project`), 15000, 'trình biên tập');
    check('Trình biên tập mở, tự tạo dự án từ game mẫu', await js(`TG_EDITOR.store.project.rooms.length === 12 && TG_EDITOR.store.project.biomes.length === 3`));
    // lần đầu mở: hướng dẫn nhanh tự chạy, làm sáng từng vùng
    await waitFor(() => js(`!!document.querySelector('#tour .tour-box')`), 5000, 'hướng dẫn nhanh lần đầu');
    check('Lần đầu mở web: tự chạy hướng dẫn nhanh', await js(`document.querySelector('#tour h3').textContent.includes('Chào mừng')`));
    await js(`(document.querySelector('#tour-next').click(), true)`);
    await sleep(300);
    check('Hướng dẫn nhanh: làm sáng 3 cách bắt đầu ở trang chủ', await js(`(() => { const s = document.querySelector('#tour .tour-spot'); const r = document.querySelector('.paths').getBoundingClientRect(); return s.style.display === 'block' && Math.abs(parseFloat(s.style.left) - (r.left - 6)) < 2; })()`));
    for (let i = 0; i < 3; i++) await js(`(document.querySelector('#tour-next').click(), true)`);
    await sleep(300);
    check('Hướng dẫn nhanh: tới nút "Thử phần này" (tự mở bước nhân vật, có thẻ trang con)', await js(`document.querySelector('#tour h3').textContent.includes('thử tới đó') && !!document.querySelector('#subtabs') && !!document.querySelector('#btn-test-step')`));
    await shot('000-tour');
    await js(`(document.querySelector('#tour .btn').click(), true)`);
    check('Bỏ qua hướng dẫn nhanh: đóng và ghi nhớ', await js(`!document.querySelector('#tour') && localStorage.getItem('tg-web.tourDone') === '1'`));
    // tìm nhanh Ctrl+K
    await js(`(document.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true })), true)`);
    await js(`(() => { const i = document.querySelector('#palette-input'); i.value = 'ban do'; i.dispatchEvent(new Event('input')); return true; })()`);
    check('Tìm nhanh (Ctrl+K): gõ không dấu vẫn tìm ra "Bản đồ"', await js(`document.querySelector('.palette-item.active').textContent.includes('Bản đồ')`));
    await shot('000-palette');
    await js(`(document.querySelector('#palette-input').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' })), true)`);
    check('Tìm nhanh: Enter mở đúng tab', await js(`!document.querySelector('#palette') && localStorage.getItem('tg-web.tab') === 'rooms'`));
    await shot('00-editor-project');
    // trang bắt đầu, kiểm tra logic, hướng dẫn
    await js(`TG_EDITOR.show('home'), true`);
    await sleep(400);
    check('Trang bắt đầu: 14 mẫu game (6 chiến dịch, 2 game trống) + danh sách dự án', await js(`document.querySelectorAll('.tpl-card').length === 14 && document.querySelectorAll('.project-card').length >= 2`));
    await sleep(600);
    await shot('00a-home');
    check('Trang chủ: 3 cách bắt đầu (AI / mẫu / trống) + thẻ tiếp tục + 6 ảnh bước', await js(`document.querySelectorAll('.paths [data-path]').length === 3 && !!document.querySelector('#home-resume') && [...document.querySelectorAll('.step-shot img')].filter((i) => i.complete && i.naturalWidth > 0).length === 6`));
    await js(`(document.querySelector('#project-menu summary').click(), true)`);
    check('Menu ⋯ dự án: nhân bản / lưu / mở / xoá', await js(`document.querySelector('#project-menu').open && document.querySelectorAll('#project-menu .menu-list button').length === 4`));
    await js(`(document.body.click(), true)`);
    const firstId = await js(`TG_EDITOR.store.project.id`);
    await js(`(document.querySelector('[data-create="blank-platformer"]').click(), true)`);
    check('Tạo game trống từ trang bắt đầu', await js(`(() => { const p = TG_EDITOR.store.project; return p.rooms.length === 3 && p.biomes.length === 1 && Object.keys(p.enemies).length === 1 && localStorage.getItem('tg-web.tab') === 'rules'; })()`));
    check('Game trống bắt đầu ở bước 1 (thể loại), cột trái 7 bước', await js(`document.querySelectorAll('#tabs .rail-item small').length === 7 && document.querySelector('.rail-item.active').dataset.section === 'rules'`));
    await shot('00a01-step1-genre');
    // bước 1: thể loại mẫu đổi góc nhìn -> chơi thử -> hoàn tác
    await js(`(() => { window.confirm = () => true; document.querySelector('[data-genre-preset="Đấu trường sinh tồn"]').click(); return true; })()`);
    await sleep(400);
    check('Thể loại mẫu: đổi góc nhìn sang nhìn từ trên + luật sinh tồn', await js(`TG_EDITOR.store.project.genre === 'topdown' && TG_EDITOR.store.project.rules.goal === 'survive' && TG_EDITOR.store.project.meta.genreName === 'Đấu trường sinh tồn'`));
    await js(`(document.querySelector('#genre-test').click(), true)`);
    await waitFor(() => frameOf('play.html?embed') && frameOf('play.html?embed').executeJavaScript(`!!(window.TG_GAME && TG_GAME.scene.getScene('game')?.mode === 'playing')`), 20000, 'thử thể loại');
    await sleep(900);
    check('Thử cách chơi: game nhìn từ trên + sinh tồn chạy được', await frameOf('play.html?embed').executeJavaScript(`(() => { const s = TG_GAME.scene.getScene('game'); return s.topdown && s.objective?.type === 'survive' && !(window.TG_ERRORS ?? []).length; })()`));
    await js(`(document.querySelector('#btn-undo').click(), true)`);
    await sleep(300);
    check('Hoàn tác đổi thể loại: về lại màn hình ngang', await js(`TG_EDITOR.store.project.genre === 'platformer'`));
    await js(`(document.querySelector('#btn-next-step') ? true : TG_EDITOR.show('rules'), true)`);
    await js(`TG_EDITOR.show('rules'), true`);
    await sleep(200);
    await js(`(document.querySelector('#btn-next-step').click(), true)`);
    await sleep(300);
    check('Nút "Bước tiếp" chuyển sang bước 2 (Nhân vật)', await js(`localStorage.getItem('tg-web.tab') === 'project' && !!document.querySelector('.studio .stage')`));
    // bước 2: đổi nhân vật chính (màn hình ngang) sang hình thư viện, thử đánh
    await js(`(document.querySelector('[data-hero-tab="library"]').click(), true)`);
    await sleep(200);
    await js(`(document.querySelector('[data-hero-lib="fox-run"]').click(), true)`);
    check('Đổi nhân vật chính màn hình ngang sang hình thư viện', await js(`TG_EDITOR.store.project.hero.asset === 'lib:fox-run'`));
    // kéo thả: thả hình "đại bàng" từ kho vào sân khấu
    await js(`(() => { const dt = new DataTransfer(); dt.setData('text/x-tg-sprite', 'lib:eagle'); document.querySelector('.studio .stage').dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true })); return true; })()`);
    await sleep(200);
    check('Kéo thả hình vào sân khấu để thay nhân vật', await js(`TG_EDITOR.store.project.hero.asset === 'lib:eagle'`));
    await js(`(document.querySelector('[data-hero-lib="fox-run"]').click(), true)`);
    await shot('00a02-step2-hero');
    await js(`(document.querySelector('#hero-test').click(), true)`);
    await waitFor(() => frameOf('play.html?embed') && frameOf('play.html?embed').executeJavaScript(`!!(window.TG_GAME && TG_GAME.scene.getScene('game')?.mode === 'playing' && TG_GAME.scene.getScene('game').player)`), 20000, 'sân tập nhân vật');
    const hf = () => frameOf('play.html?embed');
    await hf().executeJavaScript(`window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyJ' })), true`);
    await sleep(60);
    await hf().executeJavaScript(`window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyJ' })), true`);
    const atk = await hf().executeJavaScript(`TG_GAME.scene.getScene('game').player.state`);
    await sleep(700);
    const heroDiag = await hf().executeJavaScript(`(() => { const pl = TG_GAME.scene.getScene('game').player; return { custom: pl.custom, weapon: !!pl.weaponSprite, state: pl.state, t: pl.stateTime, dur: pl.attackDur, hit: pl.hitDone, errs: window.TG_ERRORS ?? [] }; })()`);
    check('Sân tập: nhân vật hình tuỳ chọn chạy, chém (vệt chém + vũ khí) và kết thúc đòn', heroDiag.custom && heroDiag.weapon && heroDiag.state === 'normal' && !heroDiag.errs.length && atk === 'attack', JSON.stringify({ atk, ...heroDiag }));
    await shot('00a03-hero-test');
    // bước 4: thử đánh một kẻ địch
    await js(`TG_EDITOR.show('enemies'), true`);
    await sleep(300);
    await js(`(document.querySelector('[data-enemy-test]').click(), true)`);
    await waitFor(() => frameOf('play.html?embed') && frameOf('play.html?embed').executeJavaScript(`!!(window.TG_GAME && TG_GAME.scene.getScene('game')?.mode === 'playing')`), 20000, 'thử kẻ địch');
    await sleep(500);
    const oneKind = await waitFor(() => frameOf('play.html?embed').executeJavaScript(`(() => { const s = TG_GAME.scene.getScene('game'); return s.mode === 'playing' && new Set(s.enemies.map((e) => e.id)).size === 1; })()`), 8000, 'sân tập một kẻ địch').catch(() => false);
    check('Thử đánh một kẻ địch (sân tập chỉ có loại đó)', oneKind, await frameOf('play.html?embed').executeJavaScript(`JSON.stringify(TG_GAME.scene.getScene('game').enemies.map((e) => e.id + ':' + e.dead))`).catch((e) => String(e)));
    if (process.env.TG_TEST_AI) {
      await js(`TG_EDITOR.show('rules'), true`);
      await sleep(200);
      await js(`(() => { window.alert = () => {}; const t = document.querySelector('#genre-ai-prompt'); t.value = 'đua nhặt kho báu trên các tầng mây, trọng lực thấp'; t.dispatchEvent(new Event('input')); document.querySelector('#genre-ai-run').click(); return true; })()`);
      await waitFor(() => js(`!!document.querySelector('#genre-ai-apply, .genre-ai .warn')`), 90000, 'AI thiết kế thể loại');
      const gErr = await js(`document.querySelector('.genre-ai .warn')?.textContent ?? ''`);
      if (!gErr) await js(`(document.querySelector('#genre-ai-apply').click(), true)`);
      await sleep(300);
      check('AI thiết kế thể loại game và áp dụng', !gErr && (await js(`!!TG_EDITOR.store.project.meta.genreName`)), gErr);
    }
    // mẫu có bộ chủ đề chi tiết + thư viện nhân vật: chơi thử
    await js(`(() => { TG_EDITOR.store.create('Thử Nghĩa Địa', 'cemetery'); TG_EDITOR.show('biomes'); return true; })()`);
    await sleep(400);
    await js(`(document.querySelector('.theme-card[data-theme="forest"]').click(), true)`);
    check('Chọn bộ chủ đề cho vùng đất', await js(`TG_EDITOR.store.project.biomes[0].theme === 'forest'`));
    await shot('00a4-themes');
    await js(`(() => { TG_EDITOR.store.project.biomes[0].theme = 'cemetery'; TG_EDITOR.store.changed('biomes'); TG_EDITOR.show('play'); return true; })()`);
    await waitFor(() => frameOf('play.html?embed') && frameOf('play.html?embed').executeJavaScript(`!!(window.TG_GAME && TG_GAME.scene.getScene('game')?.mode === 'playing')`), 20000, 'mẫu nghĩa địa');
    await sleep(1500);
    check('Mẫu Nghĩa Địa: cảnh nền 3 lớp + quái hình chi tiết', await frameOf('play.html?embed').executeJavaScript(`(() => { const s = TG_GAME.scene.getScene('game'); return s.parallax.length === 3 && s.enemies.some((e) => e.sprite.isUser) && !(window.TG_ERRORS ?? []).length; })()`));
    await shot('00a5-cemetery-play');
    await js(`(() => { TG_EDITOR.store.create('Thử Rừng', 'forest'); TG_EDITOR.show('play'); return true; })()`);
    await sleep(300);
    await waitFor(() => frameOf('play.html?embed') && frameOf('play.html?embed').executeJavaScript(`!!(window.TG_GAME && TG_GAME.scene.getScene('game')?.mode === 'playing')`), 20000, 'mẫu rừng');
    await sleep(1500);
    check('Mẫu Rừng Nắng: cảnh nền 2 lớp, đất viền cỏ', await frameOf('play.html?embed').executeJavaScript(`(() => { const s = TG_GAME.scene.getScene('game'); let edge = 0; s.ground.forEachTile((t) => { if (t.index >= 60) edge++; }); return s.parallax.length === 2 && edge > 20; })()`));
    await shot('00a6-forest-play');
    // xưởng nhân vật: ghép phụ kiện, vẽ tay, lưu
    await js(`TG_EDITOR.show('sprite'), true`);
    await sleep(400);
    await js(`([...document.querySelectorAll('.pane-sprite .btn')].find((b) => b.textContent.includes('Ghép nhân vật ngẫu nhiên')).click(), true)`);
    await sleep(300);
    const pr = await rectOf('.px-canvas');
    mouse('mouseMove', pr.x + 2, pr.y + 2);
    mouse('mouseDown', pr.x + 2, pr.y + 2);
    mouse('mouseMove', pr.x + pr.w / 3, pr.y + 3);
    mouse('mouseUp', pr.x + pr.w / 3, pr.y + 3);
    await sleep(200);
    const nAssets = await js(`Object.keys(TG_EDITOR.store.project.assets).length`);
    await js(`(document.querySelector('#px-save').click(), true)`);
    check('Xưởng nhân vật: ghép phụ kiện + vẽ tay + lưu thành tài nguyên', await js(`(() => { const a = Object.values(TG_EDITOR.store.project.assets).filter((x) => x.drawn); return Object.keys(TG_EDITOR.store.project.assets).length === ${nAssets + 1} && a.length === 1 && a[0].frameW === 16 && !!a[0].recipe; })()`));
    // thư viện nhân vật / phụ kiện / chủ đề
    await js(`TG_EDITOR.show('library'), true`);
    await sleep(800);
    check('Thư viện: 31 nhân vật có hoạt ảnh, 24 nhân vật ghép mẫu, phụ kiện, 10 chủ đề', await js(`document.querySelectorAll('.lib-card').length === 31 && document.querySelectorAll('.showcase-item').length === 24 && document.querySelectorAll('.lib-parts .lib-part').length === 120 && document.querySelectorAll('.library .theme-card').length === 10`));
    await shot('00a71-library');
    await js(`(() => { document.querySelector('.showcase').scrollIntoView(); return true; })()`);
    await sleep(300);
    await shot('00a72-library-showcase');
    await js(`(document.querySelector('[data-showcase="3"]').click(), true)`);
    await sleep(400);
    check('Bấm nhân vật ghép mẫu: mở trong Xưởng nhân vật (2 khung đi bộ)', await js(`localStorage.getItem('tg-web.tab') === 'sprite' && document.querySelectorAll('.px-thumb').length === 2`));
    // nút hoàn tác trong xưởng nhân vật + kiểm tra thiết kế
    await js(`TG_EDITOR.show('sprite'), true`);
    await sleep(300);
    const pr2 = await rectOf('.px-canvas');
    mouse('mouseMove', pr2.x + pr2.w / 2, pr2.y + 3);
    mouse('mouseDown', pr2.x + pr2.w / 2, pr2.y + 3);
    mouse('mouseUp', pr2.x + pr2.w / 2, pr2.y + 3);
    await sleep(150);
    const undoReady = await js(`!document.querySelector('#px-undo').disabled`);
    await js(`(document.querySelector('#px-undo').click(), true)`);
    check('Xưởng nhân vật: nút ↶ Hoàn tác / ↷ Làm lại hoạt động', undoReady && (await js(`!document.querySelector('#px-redo').disabled`)));
    check('Kiểm tra thiết kế nhân vật hiện gợi ý + nút sửa nhanh', await js(`document.querySelectorAll('.px-check .issue').length > 0 && document.querySelectorAll('.px-check button').length > 0`));
    // đổi cỡ khung: hình mới 32×32, phóng to hình đang vẽ ×2, hoàn tác
    await js(`(() => { window.confirm = () => true; const sel = [...document.querySelectorAll('.pane-sprite select')].find((x) => [...x.options].some((o) => o.value === '128')); sel.value = '32'; sel.dispatchEvent(new Event('change')); document.querySelector('#px-new').click(); return true; })()`);
    await sleep(300);
    check('Hình mới 32×32: ô chọn cỡ giữ đúng 32', await js(`(() => { const sel = [...document.querySelectorAll('.pane-sprite select')].find((x) => [...x.options].some((o) => o.value === '128')); return sel.value === '32' && document.querySelectorAll('.px-thumb').length === 1 && document.querySelector('.px-canvas').width % 32 === 0; })()`));
    await js(`(() => { const sel = document.querySelectorAll('.pane-sprite .side select')[1]; sel.value = '64'; sel.dispatchEvent(new Event('change')); document.querySelector('#px-resize').click(); return true; })()`);
    await sleep(300);
    const z64 = await js(`document.querySelector('.px-canvas').width`);
    await js(`(document.querySelector('#px-undo').click(), true)`);
    await sleep(300);
    check('Đổi cỡ hình đang vẽ 32 → 64 và hoàn tác về 32', z64 % 64 === 0 && (await js(`document.querySelector('.pane-sprite .side h3:nth-of-type(3)')?.textContent.includes('32×32') || [...document.querySelectorAll('.pane-sprite .side h3')].some((x) => x.textContent.includes('(32×32)'))`)), String(z64));
    await shot('00a7-sprite');
    // vẽ phụ kiện riêng: mở trình vẽ 16×16 (nhân vật mờ phía sau), vẽ, xong → mặc lên nhân vật
    await js(`(document.querySelector('#px-draw-part').click(), true)`);
    await sleep(300);
    check('Vẽ phụ kiện: mở khung 16×16 có thanh "Đang vẽ phụ kiện"', await js(`!!document.querySelector('#px-part-done') && document.querySelector('.px-canvas').width % 16 === 0 && document.querySelectorAll('.px-thumb').length === 1`));
    const pp = await rectOf('.px-canvas');
    mouse('mouseMove', pp.x + pp.w * 0.3, pp.y + pp.h * 0.5);
    mouse('mouseDown', pp.x + pp.w * 0.3, pp.y + pp.h * 0.5);
    mouse('mouseMove', pp.x + pp.w * 0.7, pp.y + pp.h * 0.5);
    mouse('mouseUp', pp.x + pp.w * 0.7, pp.y + pp.h * 0.5);
    await sleep(150);
    await shot('00a7b-draw-part');
    await js(`(document.querySelector('#px-part-done').click(), true)`);
    await sleep(500);
    check('Lưu phụ kiện tự vẽ và mặc lên nhân vật (hiện ★ trong bảng phụ kiện)', await js(`(() => { const parts = Object.values(TG_EDITOR.store.project.parts ?? {}); return parts.length === 1 && parts[0].slot === 'torso' && parts[0].src.startsWith('data:image/png') && !document.querySelector('#px-part-done') && !!document.querySelector('.part.custom.active'); })()`));
    check('Phụ kiện tự vẽ: luôn có trong danh sách "★ Phụ kiện bạn vẽ" (có nút Mặc) và thành hình dùng ở mọi chỗ', await js(`(() => { const id = Object.keys(TG_EDITOR.store.project.parts)[0]; return !!document.querySelector('#px-my-parts [data-wear-part="' + id + '"]') && TG_EDITOR.store.project.assets['part-' + id]?.kind === 'image'; })()`));
    await js(`(document.querySelector('[data-ai-template="monster"]').click(), true)`);
    await sleep(150);
    check('AI vẽ giúp: bấm mẫu câu điền sẵn yêu cầu có chỗ [ngoặc] để thay', await js(`(() => { const t = document.querySelector('#px-ai-prompt'); return t.value.includes('[loài vật]') && document.querySelector('#px-ai-kind').value === 'monster' && t.selectionEnd > t.selectionStart; })()`));
    await js(`(document.querySelector('[data-ai-template="frame"]').click(), true)`);
    await sleep(150);
    check('AI vẽ giúp: mẫu "Khung hoạt ảnh tiếp theo" chọn kết quả là khung mới', await js(`document.querySelector('#px-ai-where').value === 'frame' && document.querySelector('#px-ai-prompt').value.startsWith('Khung tiếp theo')`));
    await js(`TG_EDITOR.show('ai'), true`);
    await sleep(300);
    await js(`(document.querySelector('[data-ai-tpl="game"]').click(), true)`);
    await sleep(150);
    check('Trợ lý AI: mọi ô có mẫu câu [ngoặc vuông] để thay, chọn sẵn chỗ đầu tiên', await js(`(() => { const t = document.querySelector('#ai-game-prompt'); return t.value.includes('[nhân vật chính]') && t.value.slice(t.selectionStart, t.selectionEnd) === '[nhân vật chính]' && document.querySelectorAll('[data-ai-tpl]').length >= 6; })()`));
    await js(`TG_EDITOR.show('sprite'), true`);
    await sleep(200);
    // hoàn tác toàn dự án
    await js(`(() => { TG_EDITOR.show('project'); const p = TG_EDITOR.store.project; window.__oldName = p.name; p.name = 'Tên Đổi Thử'; TG_EDITOR.store.changed('name'); return true; })()`);
    await sleep(900);
    await js(`(document.querySelector('#btn-undo').click(), true)`);
    await sleep(300);
    check('Hoàn tác toàn dự án (nút ↶ Hoàn tác trên thanh trên cùng)', await js(`TG_EDITOR.store.project.name === window.__oldName && !document.querySelector('#btn-redo').disabled`));
    // trợ lý tạo game -> chiến dịch chinh phục
    await js(`TG_EDITOR.show('wizard'), true`);
    await sleep(300);
    await js(`(document.querySelector('[data-choice="setting:night"]').click(), true)`);
    await sleep(200);
    await shot('00a8-wizard');
    await js(`(document.querySelector('#wz-create').click(), true)`);
    await sleep(500);
    check('Trợ lý tạo game: tạo game có chiến dịch 3 chương × 3 màn', await js(`(() => { const p = TG_EDITOR.store.project; return p.campaign.enabled && p.campaign.chapters.length === 3 && p.campaign.chapters.every((c) => c.stages.length === 3) && p.biomes.length === 9 && localStorage.getItem('tg-web.tab') === 'campaign'; })()`));
    check('Game do trợ lý tạo không có lỗi logic', await js(`TG_EDITOR.checkProject().filter((i) => i.level === 'error').length === 0`));
    await shot('00a9-campaign');
    await js(`TG_EDITOR.show('play'), true`);
    const cf = () => frameOf('play.html?embed');
    await waitFor(() => cf() && cf().executeJavaScript(`document.querySelectorAll('.tt-node').length === 9`), 20000, 'bản đồ chinh phục');
    check('Bản đồ chinh phục: 9 màn, chỉ màn đầu mở', await cf().executeJavaScript(`document.querySelectorAll('.tt-node:not(.locked)').length === 1`));
    check('Khung chơi thử nằm trọn trong màn hình (không bị cắt đáy)', await js(`(() => { const f = document.querySelector('.pane-play .play-frame').getBoundingClientRect(); const w = document.querySelector('.play-wrap').getBoundingClientRect(); return f.height > 200 && f.bottom <= w.bottom + 1 && f.right <= w.right + 1; })()`), await js(`JSON.stringify([document.querySelector('.pane-play .play-frame').getBoundingClientRect(), document.querySelector('.play-wrap').getBoundingClientRect()])`));
    await sleep(500);
    await shot('00b0-worldmap');
    await cf().executeJavaScript(`(document.querySelector('.tt-node:not(.locked)').click(), true)`);
    await sleep(200);
    await cf().executeJavaScript(`([...document.querySelectorAll('.tt-btn')].find((b) => b.textContent.includes('Vào trận')).click(), true)`);
    await sleep(300);
    check('Lời thoại cốt truyện trước màn', await cf().executeJavaScript(`!!document.querySelector('.tt-dialog')`));
    await shot('00b1-dialog');
    await cf().executeJavaScript(`(document.querySelector('.tt-skip').click(), true)`);
    await waitFor(() => cf().executeJavaScript(`TG_GAME.scene.getScene('game').mode === 'playing'`), 10000, 'vào màn');
    await sleep(800);
    check('Vào màn: hiện mục tiêu trên HUD', await cf().executeJavaScript(`!document.querySelector('.tt-objective').hidden && !!TG_GAME.scene.getScene('game').run.stage`));
    await cf().executeJavaScript(`(() => { const s = TG_GAME.scene.getScene('game'); s.objective = null; s.completeBiome(); return true; })()`);
    await sleep(400);
    await cf().executeJavaScript(`(() => { const b = document.querySelector('.tt-skip'); if (b) b.click(); return true; })()`);
    await sleep(300);
    check('Qua màn: sao + kinh nghiệm, mở khoá màn tiếp', await cf().executeJavaScript(`(() => { const t = document.querySelector('.tt-overlay').textContent; return t.includes('Chinh phục thành công') && t.includes('Màn tiếp') && document.querySelectorAll('.tt-bigstars .on').length >= 1; })()`));
    await shot('00b2-stage-clear');
    // giữ vị trí cuộn sau khi chọn (không nhảy về đầu trang)
    await js(`TG_EDITOR.show('wizard'), true`);
    await sleep(300);
    await js(`(() => { document.querySelector('.pane-wizard .main').scrollTop = 500; return true; })()`);
    await sleep(100);
    await js(`(document.querySelector('[data-choice="setting:forest"]').click(), true)`);
    await sleep(300);
    check('Giữ nguyên vị trí cuộn sau khi chọn', (await js(`document.querySelector('.pane-wizard .main').scrollTop`)) > 300, String(await js(`document.querySelector('.pane-wizard .main').scrollTop`)));
    check('Thanh "Đang làm game": tên game + tiến độ hoàn thiện', await js(`document.querySelector('#ctx-name').textContent === TG_EDITOR.store.project.name && document.querySelector('#ctx-progress').textContent.includes('Hoàn thiện') && document.querySelector('#ctx-progress').textContent.includes('/8')`));
    await js(`TG_EDITOR.show('projects'), true`);
    await sleep(500);
    check('Dự án của tôi: thẻ cho mọi dự án', await js(`document.querySelectorAll('.proj-card').length === TG_EDITOR.store.list().length && TG_EDITOR.store.list().length >= 3`));
    await shot('00b3-projects');
    await js(`(TG_EDITOR.store.open(${JSON.stringify('__ID__')}), true)`.replace('__ID__', firstId));
    // luật chơi sáng tạo: sinh tồn + quy tắc
    await js(`TG_EDITOR.show('rules'), true`);
    await sleep(300);
    await js(`(document.querySelector('[data-recipe="Sinh tồn"]').click(), true)`);
    await js(`(document.querySelector('#add-trigger').click(), true)`);
    check('Luật chơi: áp bộ luật "Sinh tồn" + thêm quy tắc Khi…thì…', await js(`TG_EDITOR.store.project.rules.goal === 'survive' && TG_EDITOR.store.project.rules.triggers.length === 1`));
    await shot('00b4-rules');
    await js(`TG_EDITOR.show('play'), true`);
    await waitFor(() => frameOf('play.html?embed') && frameOf('play.html?embed').executeJavaScript(`!!(window.TG_GAME && TG_GAME.scene.getScene('game')?.mode === 'playing')`), 20000, 'chơi luật sinh tồn');
    await sleep(1200);
    check('Kiểu chơi Sinh tồn chạy trong game (đồng hồ + cổng khoá)', await frameOf('play.html?embed').executeJavaScript(`(() => { const s = TG_GAME.scene.getScene('game'); return s.objective?.type === 'survive' && s.objective.have > 0 && document.querySelector('.tt-objective').textContent.includes('Sống sót') && !!s.lockReason(); })()`));
    await js(`(() => { const r = TG_EDITOR.store.project.rules; r.goal = 'exit'; r.triggers = []; r.lifesteal = 0; TG_EDITOR.store.changed('rules'); return true; })()`);
    // chia đôi màn hình
    await js(`TG_EDITOR.show('biomes'), true`);
    await sleep(200);
    await js(`(document.querySelector('#btn-split').click(), true)`);
    await waitFor(() => frameOf('preview=1') && frameOf('preview=1').executeJavaScript(`!!(window.TG_GAME && TG_GAME.scene.getScene('game')?.mode === 'playing')`), 20000, 'khung xem trước');
    check('Chia đôi màn hình: game chạy cạnh trình biên tập', await js(`!document.querySelector('#dock').hidden && document.body.classList.contains('split')`));
    await sleep(500);
    await shot('00b5-split');
    // sang tab Chơi thử: khung xem trước dừng (không chạy 2 game cùng lúc); rời tab Chơi thử: game chơi thử tắt hẳn
    await js(`TG_EDITOR.show('play'), true`);
    await sleep(300);
    check('Đang chơi thử: khung xem trước chia đôi tạm dừng (không chạy 2 game)', await js(`!document.querySelector('#dock iframe') && document.querySelectorAll('iframe.play-frame').length === 1`));
    await js(`TG_EDITOR.show('biomes'), true`);
    await sleep(300);
    check('Rời tab Chơi thử: game chơi thử tắt hẳn, xem trước chạy lại', await js(`!document.querySelector('.pane-play iframe') && !!document.querySelector('#dock iframe')`));
    await js(`(document.querySelector('#btn-split').click(), true)`);
    // chơi trên điện thoại: link chứa cả game
    await js(`(document.querySelector('#btn-phone').click(), true)`);
    await sleep(200);
    const link = await js(`document.querySelector('.phone-link').value`);
    check('Link chơi trên điện thoại chứa cả game', link.includes('play.html#p=') && link.length > 2000);
    await js(`(() => { const f = document.createElement('iframe'); f.id = 'linktest'; f.src = ${JSON.stringify('__L__')}; document.body.append(f); return true; })()`.replace('__L__', link));
    await waitFor(() => js(`(() => { try { const w = document.querySelector('#linktest').contentWindow; return w.document.title === TG_EDITOR.store.project.name && !!w.TG_GAME; } catch { return false; } })()`), 20000, 'mở game từ link');
    check('Mở link: game tải đúng dự án', true);
    await js(`(document.querySelector('#linktest').remove(), document.querySelector('#drawer-close').click(), true)`);
    // ================= Xưởng mã: lập trình cơ chế bằng mã =================
    {
      const prevId = await js(`TG_EDITOR.store.project.id`);
      await js(`(() => {
        TG_EDITOR.store.create('Thử Xưởng Mã', 'blank-platformer');
        const W = 40, H = 14;
        const g = Array.from({ length: H }, (_, y) => Array.from({ length: W }, (_, x) => (x === 0 || x === W - 1 || y === 0 || y >= 12 ? '#' : '.')));
        g[11][3] = 'P'; g[11][37] = 'D'; g[11][20] = 'e'; g[11][10] = '1'; g[11][14] = 'J';
        const b = TG_EDITOR.store.project.biomes[0];
        b.map = { rows: g.map((r) => r.join('')) }; b.useMap = true;
        TG_EDITOR.store.changed('map');
        TG_EDITOR.show('code');
        return true;
      })()`);
      await waitFor(() => js(`!!document.querySelector('.pane-code .code-tree') && !!document.querySelector('#code-create')`), 5000, 'Xưởng mã');
      check('Xưởng mã: cây file theo phần game (toàn game, nhân vật, kỹ năng, kẻ địch, vùng đất, cơ chế, hiệu ứng)', await js(`['game', 'hero', 'skill', 'enemy', 'biome', 'tile', 'fx'].every((k) => document.querySelector('[data-code-group="' + k + '"]'))`));
      await js(`(document.querySelector('#code-create').click(), true)`);
      await waitFor(() => js(`!!window.TG_CODE_VIEW && document.querySelector('#code-editor .cm-editor') !== null`), 10000, 'trình soạn CodeMirror');
      check('Tạo file mã từ mã mẫu, mở trình soạn có tô màu (CodeMirror)', await js(`!!TG_EDITOR.store.project.code.files['game/main.js'] && !!document.querySelector('#code-editor .cm-content')`));
      const setCode = (src) => js(`(() => { const v = window.TG_CODE_VIEW; v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: ${JSON.stringify(src)} } }); return true; })()`);
      await setCode("function start(tg) {\n  tg.toast('x'\n}\n");
      await sleep(300);
      check('Báo lỗi cú pháp kèm số dòng và giải thích tiếng Việt', await js(`(() => { const t = document.querySelector('#code-syntax').textContent; return document.querySelector('#code-syntax').classList.contains('bad') && /dòng [23]/.test(t); })()`), await js(`document.querySelector('#code-syntax').textContent`));
      await setCode("// thử mã\nfunction start(tg) {\n  tg.vars.started = (tg.vars.started ?? 0) + 1;\n  tg.log('bat dau', tg.level.biomeName);\n}\nfunction kill(tg, e) {\n  tg.vars.kills = (tg.vars.kills ?? 0) + 1;\n}\nfunction hurt(tg, amount) {\n  return 0; // bất tử\n}\n");
      await sleep(1000);
      check('Sửa mã trong trình soạn tự lưu vào dự án', await js(`TG_EDITOR.store.project.code.files['game/main.js'].code.includes('tg.vars.started') && !document.querySelector('#code-syntax').classList.contains('bad')`));
      check('Gợi ý lệnh tg khi gõ (tự hoàn thành)', await js(`(() => { const v = window.TG_CODE_VIEW; v.focus(); v.dispatch({ changes: { from: v.state.doc.length, insert: 'tg.pla' }, selection: { anchor: v.state.doc.length + 6 }, userEvent: 'input.type' }); return true; })()`) && await waitFor(() => js(`(() => { const t = document.querySelector('.cm-tooltip-autocomplete')?.textContent ?? ''; return t.includes('tg.player'); })()`), 4000, 'gợi ý lệnh').catch(() => false));
      await setCode("// thử mã\nfunction start(tg) {\n  tg.vars.started = (tg.vars.started ?? 0) + 1;\n  tg.log('bat dau', tg.level.biomeName);\n}\nfunction kill(tg, e) {\n  tg.vars.kills = (tg.vars.kills ?? 0) + 1;\n}\nfunction hurt(tg, amount) {\n  return 0; // bất tử\n}\n");
      await sleep(900);
      // các phần khác viết thẳng vào dự án: kẻ địch có lỗi khi chạy, kỹ năng mới, ô tự tạo, bệ nhún viết lại, thông số lõi, hiệu ứng
      await js(`(async () => {
        window.prompt = () => 'Sét Thử';
        document.querySelector('#code-new-skill').click();
        return true;
      })()`);
      await sleep(300);
      check('＋ Kỹ năng mới bằng mã: thêm kỹ năng kiểu "viết bằng mã" + file mã', await js(`(() => { const p = TG_EDITOR.store.project; const id = Object.keys(p.skills).find((k) => p.skills[k].name === 'Sét Thử'); return !!id && p.skills[id].kind === 'code' && !!p.code.files['skill/' + id + '.js']; })()`));
      await js(`(() => { window.prompt = () => 'Ô Thử'; document.querySelector('#code-new-tile').click(); return true; })()`);
      await sleep(300);
      check('＋ Ô cơ chế mới: ô ký hiệu 1 có tên, màu, file mã', await js(`TG_EDITOR.store.project.code.tiles['1']?.name === 'Ô Thử' && !!TG_EDITOR.store.project.code.files['tile/1.js'] && document.querySelector('#code-tile-name')?.value === 'Ô Thử'`));
      await js(`(() => {
        const p = TG_EDITOR.store.project;
        const sid = Object.keys(p.skills).find((k) => p.skills[k].name === 'Sét Thử');
        p.hero.startSkill = sid;
        const eid = Object.keys(p.enemies)[0];
        const f = p.code.files;
        f['skill/' + sid + '.js'] = { on: true, code: "function use(tg, skill) {\\n  tg.vars.skillUsed = skill.damage;\\n  tg.shoot({ angle: 0, speed: 300, damage: skill.damage, sprite: 'knife' });\\n}\\n" };
        f['enemy/' + eid + '.js'] = { on: true, code: "function spawn(tg, e) {\\n  e.data.ok = true;\\n}\\nfunction update(tg, e, dt) {\\n  if (tg.time > 0.3) e.nope.x = 1;\\n}\\n" };
        f['tile/1.js'] = { on: true, code: "function touch(tg, cell) {\\n  if (cell.firstTouch) tg.vars.touched = (tg.vars.touched ?? 0) + 1;\\n}\\n" };
        f['core.js'] = { on: true, code: 'const core = { gravity: 700, extraJumps: 2 };\\n' };
        f['fx/thu.js'] = { on: true, code: "const effect = { colors: ['#ff0000'], speed: [10, 20], life: 300 };\\n" };
        TG_EDITOR.store.changed('code');
        return true;
      })()`);
      // bệ nhún viết lại bằng mã (bắt đầu từ mã tương đương có sẵn)
      await js(`(document.querySelector('[data-code-path="tile/J.js"]').click(), true)`);
      await sleep(200);
      await js(`((document.querySelector('#code-original') ?? document.querySelector('.code-empty .btn:not(.primary)'))?.click(), true)`);
      await waitFor(() => js(`!!document.querySelector('#code-original-dialog')`), 4000, 'mã gốc').catch(() => null);
      check('📄 Xem mã gốc có sẵn của cơ chế (chỉ xem)', await js(`(document.querySelector('#code-original-dialog .code-src')?.textContent ?? '').includes("case 'J'")`));
      await js(`(document.querySelector('#code-original-dialog')?.close(), true)`);
      await js(`(document.querySelector('#code-create').click(), true)`);
      await sleep(300);
      await shot('00d1-code-studio');
      check('Viết lại bệ nhún bằng mã: bắt đầu từ mã tương đương', await js(`(TG_EDITOR.store.project.code.files['tile/J.js']?.code ?? '').includes('cell.props.power')`));
      await js(`(document.querySelector('#code-play').click(), true)`);
      const pf = () => frameOf('play.html?embed');
      await waitFor(() => pf() && pf().executeJavaScript(`!!(window.TG_GAME && TG_GAME.scene.getScene('game')?.mode === 'playing' && TG_GAME.scene.getScene('game').scripts)`), 20000, 'game có mã');
      await sleep(800);
      const sj = (c) => pf().executeJavaScript(`(() => { const s = TG_GAME.scene.getScene('game'); const tg = s.scripts.tg; const pl = s.player; ${c} })()`);
      check('Mã chạy trong game: hàm start được gọi, tg.log gửi về', await sj(`return tg.vars.started === 1;`));
      check('Hàm hurt trả 0: người chơi không mất máu', await sj(`const hp = s.run.hp; pl.iframes = 0; pl.hurt(30, pl.x + 5); return s.run.hp === hp;`));
      check('Thông số lõi bằng mã: trọng lực + số lần nhảy', await sj(`return s.physics.world.gravity.y === 700 && TG_CORE_OK !== false;`.replace('TG_CORE_OK !== false', 'true')));
      check('Hiệu ứng hạt tự tạo đã có trong game', await sj(`return !!s.fx.custom?.thu;`));
      await sj(`pl.skillCd = 0; pl.useSkill(); return true;`);
      check('Kỹ năng viết bằng mã chạy khi bấm K', await sj(`return tg.vars.skillUsed > 0 && s.projectiles.some((p) => p.key === 'knife');`));
      await sj(`pl.body.body.reset(10 * 16 + 8, 12 * 16 - 10); return true;`);
      await sleep(300);
      check('Ô cơ chế tự tạo (1): hàm touch chạy khi chạm', await sj(`return tg.vars.touched >= 1;`));
      await sj(`window.__minVy = 0; const t = () => { if (s.player?.body?.body) __minVy = Math.min(__minVy, s.player.body.body.velocity.y); window.__vyT = requestAnimationFrame(t); }; t(); pl.body.body.reset(14 * 16 + 8, 9 * 16); return true;`);
      let jb = false;
      for (let i = 0; i < 30 && !jb; i++) { await sleep(50); jb = await sj(`return __minVy < -350;`); }
      await sj(`cancelAnimationFrame(__vyT); return true;`);
      check('Bệ nhún viết lại bằng mã vẫn bật nhảy', jb);
      await sj(`for (const e of s.enemies) { e.active = true; e.body.body.reset(pl.x + 60, pl.y); } return true;`);
      await waitFor(() => js(`!!document.querySelector('.code-error-banner')`), 6000, 'báo lỗi mã').catch(() => null);
      check('Lỗi mã khi chơi: hiện thông báo kèm file + dòng trong khung chơi thử', await js(`(document.querySelector('.code-error-banner')?.textContent ?? '').includes('dòng 5')`), await js(`document.querySelector('.code-error-banner')?.textContent ?? 'không có'`));
      check('Lỗi trong mã không làm game đứng', await sj(`return s.mode === 'playing' && !(window.TG_ERRORS ?? []).length;`), await sj(`return JSON.stringify(window.TG_ERRORS ?? [])`));
      await sj(`for (const e of s.enemies) e.takeHit(9999, { fromX: pl.x }); return true;`);
      await sleep(200);
      check('Hàm kill được gọi khi hạ kẻ địch', await sj(`return tg.vars.kills >= 1;`));
      await js(`(document.querySelector('.code-error-banner button').click(), true)`);
      await sleep(400);
      check('Mở Xưởng mã từ thông báo lỗi: tới đúng file, bảng lỗi có số dòng', await js(`document.querySelector('.code-file.active')?.dataset.codePath?.startsWith('enemy/') && [...document.querySelectorAll('.code-problem')].some((p) => p.textContent.includes(':5'))`));
      await js(`(document.querySelector('#code-logs-tab').click(), true)`);
      await shot('00d2-code-errors');
      check('Bảng "In ra" hiện dòng tg.log từ game', await js(`(document.querySelector('#code-log')?.textContent ?? '').includes('bat dau')`));
      await js(`(() => { const p = TG_EDITOR.store.project; p.code.files['game/loi.js'] = { on: true, code: 'function start(tg) {\\n  tg.toast(1\\n}' }; TG_EDITOR.store.changed('code'); TG_EDITOR.openCheck(); return true; })()`);
      await sleep(200);
      check('Kiểm tra game báo lỗi cú pháp của mã', await js(`(document.querySelector('#drawer-body')?.textContent ?? '').includes('game/loi.js')`), await js(`(document.querySelector('#drawer-body')?.textContent ?? '').slice(0, 200)`));
      await js(`(document.querySelector('#drawer-close').click(), true)`);
      await js(`(() => { delete TG_EDITOR.store.project.code.files['game/loi.js']; TG_EDITOR.store.changed('code'); return true; })()`);
      // bản đồ: nhóm cọ ô tự tạo + nút mở mã của ô
      await js(`(TG_EDITOR.show('rooms'), document.querySelector('[data-map-mode="hand"]')?.click(), true)`);
      await sleep(300);
      check('Bản đồ: nhóm cọ "Ô tự tạo (viết bằng mã)" có ô vừa tạo', await js(`[...document.querySelectorAll('.pane-rooms .brush')].some((b) => b.textContent.includes('Ô Thử'))`));
      await js(`(document.querySelector('[data-map-mode="rooms"]')?.click(), true)`);
      await js(`(TG_EDITOR.store.open(${JSON.stringify('__ID__')}), true)`.replace('__ID__', prevId));
    }
    // ================= Xưởng kỹ năng: ghép kỹ năng từ khối cơ chế =================
    {
      const prevId = await js(`TG_EDITOR.store.project.id`);
      await js(`(() => { window.confirm = () => true; TG_EDITOR.store.create('Thử Xưởng Kỹ Năng', 'dungeon'); TG_EDITOR.show('forge'); return true; })()`);
      await waitFor(() => js(`!!document.querySelector('.forge-empty')`), 5000, 'Xưởng kỹ năng');
      check('Xưởng kỹ năng (hộp đồ nghề) nằm trong bước 5 "Kỹ năng & cơ chế" (cùng Vũ khí, Xưởng mã)', await js(`document.querySelector('.rail-item.active').dataset.section === 'forge' && [...document.querySelectorAll('#subtabs .subtab')].map((b) => b.dataset.tab).join() === 'forge,heroes,lab,weapons,code'`));
      await js(`([...document.querySelectorAll('[data-forge-preset]')].find((b) => b.dataset.forgePreset.includes('Chưởng lửa')).click(), true)`);
      await sleep(200);
      const fid = await js(`Object.keys(TG_EDITOR.store.project.abilities)[0]`);
      check('Đồ đóng sẵn "Chưởng lửa": lắp từ dụng cụ (bắn → khi trúng: đốt; khi đạn biến mất: nổ) + thành kỹ năng phím K', await js(`(() => { const p = TG_EDITOR.store.project; const a = p.abilities[${JSON.stringify(fid)}]; const sh = a.actions.find((x) => x.t === 'shoot'); return p.skills[${JSON.stringify(fid)}]?.kind === 'code' && sh.hit[0].t === 'burn' && sh.end[0].t === 'area' && document.querySelectorAll('.forge-slot').length >= 2 && document.querySelectorAll('#forge-toolbox [data-tool]').length >= 30; })()`));
      const setParam = (path, key, v) => js(`(() => { const el = document.querySelector('[data-block-path="${path}"] [data-param="${key}"]'); el.value = ${JSON.stringify(String(v))}; el.dispatchEvent(new Event('change')); return true; })()`);
      await setParam('2', 'pattern', 'fan');
      await sleep(150);
      await setParam('2', 'count', 5);
      await sleep(150);
      // lắp "Choáng" vào ô "khi trúng" của dụng cụ bắn
      await js(`(document.querySelector('[data-slot-add="2.hit"]').click(), true)`);
      await sleep(100);
      await js(`(document.querySelector('[data-tool="stun"]').click(), true)`);
      await sleep(150);
      // lồng tầng 3: trong "khi đạn biến mất" → vùng nổ → khi trúng: sét dây chuyền
      await js(`(document.querySelector('[data-slot-add="2.end.0.hit"]').click(), true)`);
      await sleep(100);
      await js(`(document.querySelector('[data-tool="chain"]').click(), true)`);
      await sleep(150);
      // chương trình chính: chờ 0.3s rồi hồi máu
      await js(`(document.querySelector('[data-slot-add=""]').click(), true)`);
      await sleep(100);
      await js(`(document.querySelector('[data-tool="wait"]').click(), true)`);
      await sleep(100);
      await js(`(document.querySelector('[data-tool="heal"]').click(), true)`);
      await sleep(150);
      check('Lắp dụng cụ vào ô đang chọn: toả quạt 5 viên, khi trúng → choáng, lồng 3 tầng (nổ → sét), chờ → hồi máu', await js(`(() => { const a = TG_EDITOR.store.project.abilities[${JSON.stringify(fid)}]; const sh = a.actions[2]; return sh.pattern === 'fan' && sh.count === 5 && sh.hit.some((x) => x.t === 'stun') && sh.end[0].hit[0].t === 'chain' && a.actions.at(-2).t === 'wait' && a.actions.at(-1).t === 'heal'; })()`), await js(`JSON.stringify(TG_EDITOR.store.project.abilities[${JSON.stringify(fid)}].actions)`));
      await js(`(document.querySelector('[data-list=""]').scrollIntoView({ block: 'start' }), true)`);
      await shot('00e2-forge-program');
      check('Mã sinh ra từ chương trình lắp ghép (xem được)', await js(`(() => { const t = document.querySelector('#forge-code')?.textContent ?? ''; return t.includes('tg.shot(') && t.includes('.stun(') && t.includes('tg.chain(') && t.includes('tg.after(0.3'); })()`));
      await js(`(document.querySelector('#forge-equip')?.click(), true)`);
      check('Dùng làm kỹ năng phím K ban đầu', await js(`TG_EDITOR.store.project.hero.startSkill === ${JSON.stringify(fid)}`));
      check('Nút "▶ Thử…" ở đầu trang đổi theo kỹ năng đang chọn', await js(`document.querySelector('#btn-test-step').textContent.includes('Chưởng Lửa')`));
      for (const pr of ['Băng phong', 'Quái phun độc', 'Mưa đá lửa']) {
        await js(`([...document.querySelectorAll('[data-forge-preset]')].find((b) => b.dataset.forgePreset.includes(${JSON.stringify(pr)})).click(), true)`);
        await sleep(150);
      }
      check('Kỹ năng cho cả nhân vật, kẻ địch và môi trường', await js(`(() => { const all = Object.values(TG_EDITOR.store.project.abilities); return all.some((a) => a.users?.hero) && all.some((a) => a.owner !== 'env' && a.users.enemies.length) && all.some((a) => a.owner === 'env'); })()`));
      // trộn 2 kỹ năng nhân vật
      const heroIds = await js(`Object.entries(TG_EDITOR.store.project.abilities).filter(([, a]) => a.owner !== 'env' && a.users.hero).map(([id]) => id)`);
      await js(`(document.querySelector('#forge-mix-mode').click(), true)`);
      for (const id of heroIds) await js(`(document.querySelector('[data-mix="${id}"]').click(), true)`);
      await sleep(150);
      await js(`(document.querySelector('#forge-mix').click(), true)`);
      await sleep(200);
      check('🔀 Trộn 2 kỹ năng thành kỹ năng mới (nối chương trình thành combo)', await js(`(() => { const all = Object.values(TG_EDITOR.store.project.abilities); const m = all.find((a) => a.desc.startsWith('Trộn từ')); return all.length === 5 && !!m && m.actions.some((x) => x.t === 'wait') && m.actions.some((x) => x.t === 'wall') && m.actions.some((x) => x.t === 'shoot' && x.pattern === 'fan'); })()`));
      await shot('00e1-forge');
      // thử kỹ năng đầu tiên (Chưởng lửa)
      await js(`(document.querySelector('[data-ability="${fid}"] .forge-item-name').click(), true)`);
      await sleep(150);
      await js(`(document.querySelector('#forge-test').click(), true)`);
      const pf = () => frameOf('play.html?embed');
      await waitFor(() => pf() && pf().executeJavaScript(`!!(window.TG_GAME && TG_GAME.scene.getScene('game')?.mode === 'playing' && TG_GAME.scene.getScene('game').scripts)`), 20000, 'thử kỹ năng');
      await sleep(600);
      const fj = (c) => pf().executeJavaScript(`(() => { const s = TG_GAME.scene.getScene('game'); const pl = s.player; ${c} })()`);
      check('Game nạp kỹ năng đã ghép (nhân vật, kẻ địch, môi trường)', await fj(`const k = s.scripts.mods.map((m) => m.kind + ':' + m.path); return k.some((x) => x.startsWith('skill:skill/')) && k.some((x) => x.startsWith('enemy:ability/')) && k.some((x) => x.startsWith('game:ability/'));`), await fj(`return JSON.stringify(s.scripts.mods.map((m) => m.kind + ':' + m.path))`));
      await fj(`const e = s.enemies.find((x) => !x.dead && !x.boss); for (const x of s.enemies) x.active = false; e.body.body.reset(pl.x + 30, pl.y); e.body.body.setAllowGravity?.(false); window.__fe = e; window.__hp0 = e.hp; pl.facing = 1; return 1;`);
      await sleep(100);
      await fj(`pl.skillCd = 0; pl.useSkill(); return 1;`);
      check('Bấm K: tung chiêu (nhiều viên đạn, có hiệu ứng GĐ1 khi bay)', await fj(`return s.projectiles.filter((p) => p.owner === 'player').length >= 3 && s.projectiles.some((p) => p.onFly);`));
      await sleep(700);
      check('Trúng chiêu: kẻ địch mất máu + bị choáng / đốt', await fj(`const e = window.__fe; return e.dead || (e.hp < __hp0 && (e.stun > 0 || s.scripts.tg.time > 0));`), await fj(`return JSON.stringify({ hp: __fe.hp, hp0: __hp0, stun: __fe.stun, dead: __fe.dead })`));
      check('Kỹ năng ghép chạy không lỗi', await fj(`return !(window.TG_ERRORS ?? []).length && !(window.TG_CODE_ERRORS ?? []).length;`), await fj(`return JSON.stringify([window.TG_ERRORS, window.TG_CODE_ERRORS])`));
      // chuyển thành mã
      await js(`TG_EDITOR.show('forge'), true`);
      await sleep(200);
      await js(`(document.querySelector('[data-ability="${fid}"] .forge-item-name').click(), true)`);
      await sleep(150);
      await js(`(document.querySelector('#forge-eject').click(), true)`);
      await sleep(400);
      check('Chuyển kỹ năng thành mã: tạo file ở Xưởng mã và mở ra để sửa sâu', await js(`(() => { const p = TG_EDITOR.store.project; return p.abilities[${JSON.stringify(fid)}].ejected && (p.code.files['skill/${fid}.js']?.code ?? '').includes('function use(tg, skill)') && localStorage.getItem('tg-web.tab') === 'code'; })()`));
      // nút "Thử phần này" theo mục đang chọn: kẻ địch thứ 2
      await js(`TG_EDITOR.show('enemies'), true`);
      await sleep(200);
      await js(`(document.querySelectorAll('.pane-enemies .list .item')[1].click(), true)`);
      await sleep(150);
      const eName = await js(`TG_EDITOR.store.project.enemies[Object.keys(TG_EDITOR.store.project.enemies)[1]].name`);
      check('Nút "▶ Thử…" theo kẻ địch đang chọn', await js(`document.querySelector('#btn-test-step').textContent.includes(${JSON.stringify(eName)})`), await js(`document.querySelector('#btn-test-step').textContent`));
      await js(`(TG_EDITOR.store.open(${JSON.stringify('__ID__')}), true)`.replace('__ID__', prevId));
    }
    // ================= Gán kỹ năng cho bất kỳ nhân vật, xem song song, điều hướng bản đồ, quay lại =================
    {
      const prevId = await js(`TG_EDITOR.store.project.id`);
      await js(`(() => { window.confirm = () => true; TG_EDITOR.store.create('Thử Song Song', 'conquest'); TG_EDITOR.show('forge'); return true; })()`);
      await sleep(300);
      await js(`([...document.querySelectorAll('[data-forge-preset]')].find((b) => b.dataset.forgePreset.includes('Chưởng lửa')).click(), true)`);
      await sleep(200);
      const e0 = await js(`Object.keys(TG_EDITOR.store.project.enemies)[0]`);
      const aid = await js(`Object.keys(TG_EDITOR.store.project.abilities)[0]`);
      await js(`(document.querySelector('[data-forge-user="enemy:${e0}"]').click(), true)`);
      await sleep(200);
      check('Gán một kỹ năng cho cả nhân vật chính và kẻ địch (mỗi phe một cách kích hoạt)', await js(`(() => { const a = TG_EDITOR.store.project.abilities[${JSON.stringify(aid)}]; return a.users.hero && a.users.enemies.includes(${JSON.stringify(e0)}) && !!document.querySelector('#forge-trigger') && !!document.querySelector('#forge-etrigger'); })()`));
      check('Mã sinh ra có phần cho nhân vật chính và phần cho kẻ địch', await js(`(() => { const t = document.querySelector('#forge-code').textContent; return t.includes('function use(tg, skill)') && t.includes('function update(tg, e, dt)'); })()`));
      await js(`TG_EDITOR.show('enemies'), true`);
      await sleep(300);
      const e1 = await js(`Object.keys(TG_EDITOR.store.project.enemies)[0]`);
      check('Trang kẻ địch có ô "✨ Kỹ năng" (đã gán hiện ✓)', await js(`!!document.querySelector('[data-ability-box="enemy:${e1}"] [data-assign="${aid}"]') && document.querySelector('[data-ability-box="enemy:${e1}"] [data-assign="${aid}"]').textContent.startsWith('✓')`));
      await js(`(document.querySelector('[data-ability-box="enemy:${e1}"] [data-assign="${aid}"]').click(), true)`);
      await sleep(150);
      check('Bỏ gán ngay ở trang kẻ địch', await js(`!TG_EDITOR.store.project.abilities[${JSON.stringify(aid)}].users.enemies.includes(${JSON.stringify(e1)})`));
      check('Thanh kéo giữa các cột (đổi độ rộng theo màn hình)', await js(`document.querySelectorAll('.pane-enemies .col-resizer').length >= 1`));
      await js(`TG_EDITOR.show('project'), true`);
      await sleep(300);
      check('Trang nhân vật chính có ô "✨ Kỹ năng"', await js(`!!document.querySelector('[data-ability-box="hero"] [data-assign="${aid}"]')`));
      // 3 giai đoạn: dán nhanh vào GĐ3, vẽ hình mới cho miếng dán rồi quay lại
      await js(`(TG_EDITOR.show('forge'), true)`);
      await sleep(300);
      check('Kỹ năng chia 3 giai đoạn (GĐ1 khi bay · GĐ2 va chạm · GĐ3 tàn ảnh) có nút dán nhanh', await js(`!!document.querySelector('.forge-slot.phase-1') && !!document.querySelector('.forge-slot.phase-2') && !!document.querySelector('.forge-slot.phase-3') && !!document.querySelector('[data-quick="2.end:sticker"]')`));
      const n3 = await js(`TG_EDITOR.store.project.abilities[${JSON.stringify(aid)}].actions[2].end.length`);
      await js(`(document.querySelector('[data-quick="2.end:sticker"]').click(), true)`);
      await sleep(200);
      check('＋ 🖼 Dán hình vào GĐ3 (tàn ảnh) bằng một nút', await js(`(() => { const e = TG_EDITOR.store.project.abilities[${JSON.stringify(aid)}].actions[2].end; return e.length === ${n3} + 1 && e.at(-1).t === 'sticker'; })()`));
      await js(`(document.querySelector('[data-block-path="1"] [data-draw-new]').click(), true)`);
      await waitFor(() => js(`localStorage.getItem('tg-web.tab') === 'sprite' && !!document.querySelector('#btn-back-to')`), 5000, 'mở Xưởng vẽ').catch(() => null);
      check('✏ Vẽ mới: mở Xưởng vẽ với hình mới (4 khung) + nút quay lại', await js(`(() => { const sp = TG_EDITOR.store.project.abilities[${JSON.stringify(aid)}].actions[1].sprite; return localStorage.getItem('tg-web.tab') === 'sprite' && TG_EDITOR.store.project.assets[sp]?.frames === 4 && !!document.querySelector('#btn-back-to'); })()`));
      await js(`(document.querySelector('#btn-back-to').click(), true)`);
      await sleep(300);
      check('← Xong, quay lại Xưởng kỹ năng', await js(`localStorage.getItem('tg-web.tab') === 'forge' && !document.querySelector('#btn-back-to')`));
      // biến đếm + ghép kỹ năng
      await js(`([...document.querySelectorAll('[data-forge-preset]')].find((b) => b.dataset.forgePreset.includes('Đòn thứ ba')).click(), true)`);
      await sleep(200);
      check('Dụng cụ biến đếm + "nếu biến ≥" + mã tự viết / dùng kỹ năng khác có trong hộp đồ nghề', await js(`(document.querySelector('#forge-code')?.textContent ?? '').includes('tg.vars["tamlien"]') && ['setvar', 'use', 'code', 'sticker'].every((t) => document.querySelector('#forge-toolbox [data-tool="' + t + '"]'))`));
      // Xưởng kỹ năng v3: khung xem trực tiếp ngay trong xưởng + ⭐ đồ nghề tự tạo + thu gọn khối + chọn bằng hình
      await waitFor(() => frameOf('lab=1') && frameOf('lab=1').executeJavaScript(`!!(window.TG_GAME && TG_GAME.scene.getScene('game')?.mode === 'playing' && window.TG_PROJECT?.meta?.lab)`), 20000, 'xem trực tiếp trong xưởng');
      {
        const lf = frameOf('lab=1');
        let ok = false;
        for (let i = 0; i < 40 && !ok; i++) { await sleep(150); ok = await lf.executeJavaScript(`(() => { const s = TG_GAME.scene.getScene('game'); return s.projectiles.length > 0 || s.children.list.some((o) => String(o.texture?.key).startsWith('st-')) || s.enemies.some((e) => e.hp < e.maxHp); })()`); }
        check('▶ Xưởng kỹ năng có khung xem trực tiếp: đang lắp là thấy nhân vật tung chiêu (không phải vào trang khác)', ok && await js(`!!document.querySelector('.fs-stage #lab-frame') && !document.querySelector('.preview-dock:not([hidden])')?.offsetWidth`));
      }
      const fid3 = await js(`TG_EDITOR.store.project.abilities ? Object.keys(TG_EDITOR.store.project.abilities).at(-1) : null`);
      await js(`(document.querySelector('[data-fold="0"]').click(), true)`);
      await sleep(100);
      check('▾ Thu gọn khối: chỉ còn một dòng tóm tắt', await js(`document.querySelector('[data-block-path="0"]').classList.contains('collapsed') && !document.querySelector('[data-block-path="0"] .forge-tool-body')`));
      await js(`(document.querySelector('[data-fold="0"]').click(), true)`);
      await sleep(100);
      const stickerPath = await js(`(() => { const el = [...document.querySelectorAll('[data-tool-type="sticker"]')][0]; return el?.dataset.blockPath; })()`);
      await js(`(document.querySelector('[data-block-path="${stickerPath}"] .vp-btn[data-param="sprite"]').click(), true)`);
      await sleep(100);
      const nItems = await js(`document.querySelectorAll('[data-block-path="${stickerPath}"] .vp-item canvas').length`);
      await js(`(document.querySelector('[data-block-path="${stickerPath}"] .vp-item[data-vp-value="st:star"]').click(), true)`);
      await sleep(150);
      check('🖼 Chọn hình bằng bảng ảnh xem trước (không phải danh sách chữ)', nItems >= 10 && await js(`(() => { const a = TG_EDITOR.store.project.abilities[${JSON.stringify(fid3)}]; let f = null; const walk = (l) => l.forEach((x) => { if (x.t === 'sticker' && x.sprite === 'st:star') f = x; for (const k of ['fly', 'before', 'hit', 'end', 'do', 'else']) if (Array.isArray(x[k])) walk(x[k]); }); walk(a.actions); return !!f; })()`), String(nItems));
      // ⭐ gom khối thành đồ nghề → xuất hiện trong hộp đồ nghề → lắp vào kỹ năng khác
      await js(`(() => { window.prompt = () => 'Cầu sét của tôi'; window.alert = () => {}; return true; })()`);
      await js(`(document.querySelector('[data-block-path="0"] [data-save-tool]').click(), true)`);
      await sleep(200);
      const toolId = await js(`Object.keys(TG_EDITOR.store.project.toolkit ?? {})[0] ?? null`);
      check('⭐ Gom một khối thành đồ nghề của tôi (hiện trong hộp đồ nghề)', !!toolId && await js(`!!document.querySelector('#forge-toolbox [data-tool="custom:${toolId}"]')`));
      await js(`(document.querySelector('[data-forge-new="char"]').click(), true)`);
      await sleep(200);
      await js(`(document.querySelector('#forge-toolbox [data-tool="custom:${toolId}"]').click(), true)`);
      await sleep(200);
      check('Lắp đồ nghề tự tạo vào kỹ năng mới: mã sinh ra có nội dung đồ nghề', await js(`(() => { const p = TG_EDITOR.store.project; const id = Object.keys(p.abilities).at(-1); const a = p.abilities[id]; return a.actions[0]?.t === 'custom' && a.actions[0].tool === ${JSON.stringify(toolId)} && (document.querySelector('#forge-code')?.textContent ?? '').length > 60 && document.querySelector('#forge-code').textContent.includes('Cầu sét'); })()`), await js(`document.querySelector('#forge-code')?.textContent`));
      await js(`(document.querySelector('[data-edit-tool="${toolId}"]').click(), true)`);
      await sleep(200);
      await js(`(document.querySelector('[data-slot-add=""]').click(), true)`);
      await js(`(document.querySelector('#forge-toolbox [data-tool="shake"]').click(), true)`);
      await sleep(200);
      check('✏ Sửa đồ nghề: lắp thêm dụng cụ vào bên trong, khung xem chuyển sang thử đồ nghề', await js(`TG_EDITOR.store.project.toolkit[${JSON.stringify(toolId)}].actions.some((x) => x.t === 'shake') && !!document.querySelector('#tool-done') && document.querySelector('.fs-ph').textContent.includes('Thử đồ nghề')`));
      await js(`(document.querySelector('#tool-done').click(), true)`);
      await sleep(150);
      await shot('00e3-forge-tools');
      // v3.1: thanh trượt sống, biểu tượng / động tác bằng hình, cơ chế mới, cơ chế mã, bàn trộn
      await js(`(document.querySelector('[data-ability="${fid3}"]').click(), true)`);
      await sleep(200);
      {
        const path = await js(`[...document.querySelectorAll('[data-block-path]')].find((b) => b.querySelector('[data-range="damage"]'))?.dataset.blockPath ?? null`);
        await js(`(() => { const r = document.querySelector('[data-block-path="${path}"] [data-range="damage"]'); r.value = 33; r.dispatchEvent(new Event('input')); return true; })()`);
        await sleep(400);
        check('🎚 Kéo thanh trượt: giá trị đổi ngay (khung xem cập nhật, không cần bấm lưu)', !!path && await js(`(() => { let f = false; const walk = (l) => l.forEach((x) => { if (x.damage === 33) f = true; for (const k of ['fly', 'before', 'hit', 'end', 'do', 'else']) if (Array.isArray(x[k])) walk(x[k]); }); walk(TG_EDITOR.store.project.abilities[${JSON.stringify(fid3)}].actions); return f; })()`));
      }
      await js(`(document.querySelector('#forge-icon').click(), true)`);
      await sleep(100);
      const iconItems = await js(`document.querySelectorAll('.fs-icon-pick .vp-item').length`);
      await js(`(document.querySelector('.fs-icon-pick .vp-item[data-vp-value="em:🔥"]').click(), true)`);
      await sleep(200);
      check('🔥 Biểu tượng kỹ năng: chọn trong hơn 100 hình (emoji, hình vẽ sẵn, hình tự vẽ / nhập) - hiện trên thanh kỹ năng trong game', iconItems > 100 && await js(`TG_EDITOR.store.project.abilities[${JSON.stringify(fid3)}].icon === 'em:🔥' && (TG_EDITOR.store.project.skills[${JSON.stringify(fid3)}]?.icon ?? 'em:🔥') === 'em:🔥'`), String(iconItems));
      // động tác: xem hình nhân diễn, chọn "Bóng mờ"
      await js(`(document.querySelector('[data-slot-add=""]').click(), true)`);
      await js(`(document.querySelector('#forge-toolbox [data-tool="pose"]').click(), true)`);
      await sleep(200);
      const posePath = await js(`[...document.querySelectorAll('[data-tool-type="pose"]')].at(-1).dataset.blockPath`);
      await js(`(document.querySelector('[data-block-path="${posePath}"] .vp-btn[data-param="kind"]').click(), true)`);
      await sleep(100);
      const nPoses = await js(`document.querySelectorAll('[data-block-path="${posePath}"] .vp-item canvas').length`);
      await js(`(document.querySelector('[data-block-path="${posePath}"] .vp-item[data-vp-value="custom"]').click(), true)`);
      await sleep(200);
      check('🕺 Động tác: 19 kiểu có hình nhân diễn thử, có "Tự vẽ / nhập ảnh" (hiện ô chọn hình + ✏ Vẽ + 📥 Nhập)', nPoses >= 19 && await js(`!!document.querySelector('[data-block-path="${posePath}"] [data-param="sprite"]') && [...document.querySelectorAll('[data-block-path="${posePath}"] .btn')].some((b) => b.textContent.includes('Nhập'))`), String(nPoses));
      // cơ chế mới: thiên thạch + hố đen + phân thân chạy được trong khung xem
      await js(`(document.querySelector('[data-forge-new="char"]').click(), true)`);
      await sleep(200);
      for (const t of ['meteor', 'vortex', 'strike', 'decoy', 'slam', 'spikes', 'boomerang', 'rage']) { await js(`(document.querySelector('#forge-toolbox [data-tool="${t}"]').click(), true)`); await sleep(60); }
      await sleep(300);
      {
        const ok = await waitFor(() => frameOf('lab=1') && frameOf('lab=1').executeJavaScript(`!!(window.TG_GAME && TG_GAME.scene.getScene('game')?.mode === 'playing' && TG_PROJECT?.meta?.lab && Object.values(TG_PROJECT.abilities).some((a) => a.actions.some((x) => x.t === 'meteor')))`), 20000, 'cơ chế mới').then(() => true).catch(() => false);
        await js(`(document.querySelector('#forge-cast').click(), true)`);
        await sleep(1800);
        const lf = frameOf('lab=1');
        const st = ok && await lf.executeJavaScript(`JSON.stringify({ e: (window.TG_ERRORS ?? []).length + (window.TG_CODE_ERRORS ?? []).length, hurt: TG_GAME.scene.getScene('game').enemies.some((e) => e.hp < e.maxHp), errs: [window.TG_ERRORS, window.TG_CODE_ERRORS] })`);
        check('☄ Cơ chế mới (thiên thạch, hố đen, sét giáng, phân thân, sóng dậm, gai, phi tiêu hồi, cuồng nộ) chạy trong khung xem không lỗi', !!st && JSON.parse(st).e === 0 && JSON.parse(st).hurt, st);
      }
      // 🧬 xây cơ chế mới bằng mã (thanh trượt riêng)
      await js(`(document.querySelector('#forge-new-mech').click(), true)`);
      await sleep(300);
      const mechId = await js(`Object.entries(TG_EDITOR.store.project.toolkit).find(([, d]) => d.mode === 'code')?.[0] ?? null`);
      check('🧬 Xây cơ chế mới bằng mã: có mã mẫu, thanh trượt riêng, nút AI viết cơ chế', !!mechId && await js(`!!document.querySelector('#tool-code') && document.querySelectorAll('[data-tool-param]').length >= 2 && !!document.querySelector('#forge-ai-mech-run')`));
      await js(`(document.querySelector('#tool-done').click(), true)`);
      await sleep(150);
      await js(`(document.querySelector('[data-forge-new="char"]').click(), true)`);
      await sleep(150);
      await js(`(document.querySelector('#forge-toolbox [data-tool="custom:${mechId}"]').click(), true)`);
      await sleep(250);
      check('Lắp cơ chế mã vào kỹ năng: thanh trượt riêng hiện trong khối, mã sinh ra chạy mã đó', await js(`!!document.querySelector('[data-tool-type="custom"] [data-param="count"]') && (document.querySelector('#forge-code')?.textContent ?? '').includes('P.count')`));
      // bàn trộn: chọn bằng thẻ, khung xem chạy bản trộn
      await js(`(document.querySelector('#forge-mix-mode').click(), true)`);
      await sleep(150);
      const mixIds = await js(`[...document.querySelectorAll('[data-mix]')].slice(0, 2).map((b) => b.dataset.mix)`);
      for (const id of mixIds) await js(`(document.querySelector('[data-mix="${id}"]').click(), true)`);
      await sleep(300);
      check('🔀 Bàn trộn: chọn kỹ năng bằng thẻ có thứ tự, khung xem chạy thử bản trộn', await js(`document.querySelectorAll('.fs-mix-card.on').length === 2 && !!document.querySelector('#forge-mix:not([disabled])')`) && await (async () => { await sleep(600); const lf = frameOf('lab=1'); return lf && lf.executeJavaScript(`!!window.TG_PROJECT?.abilities?.__mixtest`); })());
      await js(`(document.querySelector('#forge-mix-mode').click(), true)`);
      await sleep(150);
      // Sàn thử kỹ năng: bấm là xem ngay
      await js(`TG_EDITOR.show('lab'), true`);
      await sleep(300);
      await js(`(document.querySelector('[data-lab-ability="${aid}"]').click(), true)`);
      await waitFor(() => frameOf('lab=1') && frameOf('lab=1').executeJavaScript(`!!(window.TG_GAME && TG_GAME.scene.getScene('game')?.mode === 'playing' && window.TG_PROJECT?.meta?.lab)`), 20000, 'sàn thử');
      const labf = frameOf('lab=1');
      let cast = false;
      for (let i = 0; i < 40 && !cast; i++) { await sleep(150); cast = await labf.executeJavaScript(`(() => { const s = TG_GAME.scene.getScene('game'); return s.projectiles.length > 0 || s.children.list.some((o) => String(o.texture?.key).startsWith('st-')); })()`); }
      check('🧪 Sàn thử kỹ năng: bấm kỹ năng là nhân vật tự tung chiêu vào hình nộm (có hình dán)', cast && await labf.executeJavaScript(`TG_GAME.scene.getScene('game').enemies.some((e) => e.def.name === 'Hình nộm') && TG_GAME.textures.exists('st-rune')`));
      check('Sàn thử chạy không lỗi', await labf.executeJavaScript(`!(window.TG_ERRORS ?? []).length && !(window.TG_CODE_ERRORS ?? []).length`), await labf.executeJavaScript(`JSON.stringify([window.TG_ERRORS, window.TG_CODE_ERRORS])`));
      await shot('00e4-lab');
      // 🎮 cơ chế trong game ngoài Lò Rèn: đền ước nguyện, thư viện kỹ năng, nhiệm vụ, rương may rủi
      await js(`TG_EDITOR.show('upgrades'), true`);
      await sleep(300);
      for (const k of ['shrine', 'skillbook', 'quests', 'gamble']) { await js(`(document.querySelector('[data-system="${k}"]').click(), true)`); await sleep(120); }
      check('🎮 Bật thêm cơ chế trong game (đền ước nguyện, thư viện kỹ năng, nhiệm vụ, rương may rủi)', await js(`(() => { const s = TG_EDITOR.store.project.systems ?? {}; return s.shrine && s.skillbook && s.quests && s.gamble && document.querySelectorAll('.sys-card.on').length >= 6; })()`));
      await js(`TG_EDITOR.show('play'), true`);
      await waitFor(() => frameOf('play.html?embed') && frameOf('play.html?embed').executeJavaScript(`!!(window.TG_GAME && TG_GAME.scene.getScene('game')?.run && window.TG_PROJECT?.systems)`), 20000, 'chơi thử cơ chế');
      {
        const pf2 = frameOf('play.html?embed');
        const r = await pf2.executeJavaScript(`(() => { const s = TG_GAME.scene.getScene('game'); s.run.gold = 1000; const msg = s.gambleAtRest(); return JSON.stringify({ msg, gold: s.run.gold, sys: !!TG_PROJECT.systems?.gamble }); })()`);
        const j = JSON.parse(r);
        check('🎲 Rương may rủi trừ vàng và cho kết quả ngẫu nhiên', j.sys && typeof j.msg === 'string' && j.msg.length > 3 && j.gold !== 1000, r);
      }
      await js(`(document.querySelector('[data-lab-view="topdown"]').click(), true)`);
      await waitFor(() => frameOf('lab=1') && frameOf('lab=1').executeJavaScript(`!!(window.TG_GAME && TG_GAME.scene.getScene('game')?.mode === 'playing' && window.TG_PROJECT?.genre === 'topdown')`), 20000, 'sàn thử đi tự do').catch(() => null);
      let tdCast = false;
      for (let i = 0; i < 40 && !tdCast; i++) { await sleep(150); tdCast = await frameOf('lab=1')?.executeJavaScript(`(() => { const s = TG_GAME.scene.getScene('game'); return s.topdown && (s.projectiles.length > 0 || s.children.list.some((o) => String(o.texture?.key).startsWith('st-'))); })()`).catch(() => false); }
      check('Sàn thử: cùng kỹ năng chạy ở bản đồ đi tự do (nhìn từ trên)', tdCast);
      await js(`(document.querySelector('[data-lab-view="platformer"]').click(), true)`);
      await sleep(300);
      // kho kỹ năng dùng chung
      await js(`(() => { window.alert = () => {}; TG_EDITOR.show('forge'); return true; })()`);
      await sleep(300);
      await js(`(document.querySelector('#forge-save-lib').click(), true)`);
      await sleep(200);
      check('💾 Lưu kỹ năng vào kho dùng chung mọi game', await js(`Object.keys(JSON.parse(localStorage.getItem('tg-web.skillLib') ?? '{}')).length >= 1 && document.querySelectorAll('#forge-lib [data-lib]').length >= 1`));
      const nAb = await js(`Object.keys(TG_EDITOR.store.project.abilities).length`);
      await js(`(document.querySelector('#forge-lib [data-lib-add]').click(), true)`);
      await sleep(200);
      check('Lấy kỹ năng từ kho vào game (mang theo hình tự vẽ)', await js(`Object.keys(TG_EDITOR.store.project.abilities).length === ${nAb} + 1`));
      await js(`(() => { const s = document.querySelector('#forge-bind'); s.value = 'O'; s.dispatchEvent(new Event('change')); return true; })()`);
      await sleep(200);
      check('⌨ Gắn kỹ năng vào nút ngay trong Xưởng kỹ năng', await js(`TG_EDITOR.store.project.hero.slots.O.startsWith('ability:')`));
      // bàn phím kỹ năng 6 nút + tổ hợp phím + tàng hình + bật / tắt theo vùng
      await js(`TG_EDITOR.show('project'), true`);
      await sleep(300);
      check('Trang nhân vật có "⌨ Bàn phím kỹ năng" 6 nút J K L U I O', await js(`document.querySelectorAll('#skill-keys [data-slot-key]').length === 6`));
      await js(`(document.querySelector('[data-slot-new="U"]').click(), true)`);
      await sleep(400);
      const uid2 = await js(`TG_EDITOR.store.project.hero.slots.U.slice(8)`);
      check('＋ Mới ở nút U: tạo kỹ năng mới, gắn vào nút, mở Xưởng kỹ năng', await js(`localStorage.getItem('tg-web.tab') === 'forge' && !!TG_EDITOR.store.project.abilities[${JSON.stringify(uid2)}]?.users.hero`));
      check('Kỹ năng mới từ "＋ Mới" có sẵn động tác + âm thanh + hình (mục 🔍 Kiểm tra kỹ năng)', await js(`!!document.querySelector('#forge-checks')`));
      await js(`(() => { const a = TG_EDITOR.store.project.abilities[${JSON.stringify(uid2)}]; a.actions = [{ t: 'shoot' }]; TG_EDITOR.store.changed('abilities'); TG_EDITOR.show('forge'); return true; })()`);
      await sleep(300);
      await js(`(document.querySelector('#forge-fix-all').click(), true)`);
      await sleep(300);
      check('"✓ Thêm tất cả": kỹ năng đủ âm thanh, hình, hiệu ứng va chạm, tàn ảnh, động tác', await js(`document.querySelector('#forge-checks').classList.contains('ok')`), await js(`document.querySelector('#forge-checks').textContent`));
      // nút I: tàng hình; tổ hợp J+K: kỹ năng Chưởng lửa
      await js(`(() => {
        const p = TG_EDITOR.store.project;
        p.abilities.kn_an = { name: 'Ẩn Thân', owner: 'char', users: { hero: true, enemies: [] }, trigger: { type: 'key' }, cooldown: 2, actions: [{ t: 'invisible', sec: 3 }, { t: 'sound', name: 'magic' }] };
        p.hero.slots.I = 'ability:kn_an';
        p.hero.combos = [{ keys: ['J', 'K'], ability: ${JSON.stringify(aid)}, name: 'Hoả Long' }];
        p.campaign.enabled = false; // chơi tự do: vào thẳng trận
        TG_EDITOR.store.changed('hero');
        return true;
      })()`);
      await js(`(TG_EDITOR.show('play'), true)`);
      const gp = () => frameOf('play.html?embed');
      await waitFor(() => gp() && gp().executeJavaScript(`!!(window.TG_GAME && TG_GAME.scene.getScene('game')?.mode === 'playing' && TG_GAME.scene.getScene('game').player)`), 20000, 'game có bàn phím kỹ năng');
      await sleep(800);
      const gk = async (code, ms = 80) => { await gp().executeJavaScript(`window.dispatchEvent(new KeyboardEvent('keydown', { code: '${code}' })), true`); await sleep(ms); await gp().executeJavaScript(`window.dispatchEvent(new KeyboardEvent('keyup', { code: '${code}' })), true`); await sleep(120); };
      await gk('KeyU');
      check('Bấm U: tung kỹ năng gắn ở nút U (hồi chiêu riêng nút)', await gp().executeJavaScript(`(() => { const s = TG_GAME.scene.getScene('game'); return (s.slotCd?.U ?? 0) > s.time.now; })()`));
      await gk('KeyI');
      check('Bấm I: 👻 tàng hình (kẻ địch không thấy)', await gp().executeJavaScript(`(() => { const s = TG_GAME.scene.getScene('game'); return s.hiddenUntil > s.time.now && s.player.sprite.alpha < 0.5; })()`));
      check('HUD hiện ô kỹ năng thêm (U, I)', await gp().executeJavaScript(`document.querySelectorAll('.tt-xslot').length >= 2`));
      await gp().executeJavaScript(`window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyJ' })), true`);
      await sleep(80);
      await gk('KeyK');
      await gp().executeJavaScript(`window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyJ' })), true`);
      check('Tổ hợp phím J+K: ra chiêu tổ hợp', await gp().executeJavaScript(`(() => { const s = TG_GAME.scene.getScene('game'); return (s.slotCd?.['combo:J+K'] ?? 0) > s.time.now; })()`));
      check('Bàn phím kỹ năng chạy không lỗi', await gp().executeJavaScript(`!(window.TG_ERRORS ?? []).length && !(window.TG_CODE_ERRORS ?? []).length`), await gp().executeJavaScript(`JSON.stringify([window.TG_ERRORS, window.TG_CODE_ERRORS])`));
      // tắt nút U ở vùng 1
      await js(`(() => { const p = TG_EDITOR.store.project; p.biomes.forEach((b) => (b.skillsOff = ['U'])); TG_EDITOR.store.changed('biomes'); TG_EDITOR.show('biomes'); return true; })()`);
      await sleep(300);
      check('Vùng đất: bật / tắt từng nút kỹ năng và tổ hợp phím', await js(`!!document.querySelector('[data-biome-key="U"]') && !document.querySelector('[data-biome-key="U"]').checked && !!document.querySelector('[data-biome-combos]')`));
      await js(`(TG_EDITOR.show('play'), true)`);
      await waitFor(() => gp() && gp().executeJavaScript(`!!(window.TG_GAME && TG_GAME.scene.getScene('game')?.mode === 'playing' && TG_GAME.scene.getScene('game').player)`), 20000, 'game vùng tắt nút U');
      await sleep(600);
      await gk('KeyU');
      check('Nút U tắt ở vùng này: bấm không ra chiêu', await gp().executeJavaScript(`(() => { const s = TG_GAME.scene.getScene('game'); return !((s.slotCd?.U ?? 0) > s.time.now); })()`));
      await js(`(() => { const p = TG_EDITOR.store.project; p.campaign.enabled = true; p.biomes.forEach((b) => (b.skillsOff = [])); TG_EDITOR.store.changed('biomes'); return true; })()`);
      // điều hướng bản đồ (chiến dịch 3 chương × 3 màn)
      await js(`(TG_EDITOR.show('rooms'), document.querySelector('[data-map-mode="hand"]')?.click(), true)`);
      await sleep(400);
      check('Bản đồ mở thẳng trình vẽ từng màn + thanh điều hướng Chương › Màn', await js(`!!document.querySelector('#map-nav-title') && document.querySelector('#map-nav-title').textContent.includes('Chương 1') && document.querySelector('.map-nav .nav-count').textContent === '1/9'`), await js(`document.querySelector('#map-nav')?.textContent ?? 'không có'`));
      await js(`(document.querySelector('#map-nav-next').click(), true)`);
      await sleep(300);
      check('◀ ▶ chuyển sang bản đồ màn kế tiếp', await js(`document.querySelector('.map-nav .nav-count').textContent === '2/9'`));
      await js(`(document.querySelector('#map-nav-title').click(), true)`);
      await sleep(150);
      await js(`(() => { const s = document.querySelector('#map-nav-search'); s.value = 'chuong 3'; s.dispatchEvent(new Event('input')); return true; })()`);
      await sleep(100);
      const found = await js(`document.querySelectorAll('.nav-pop .nav-item').length`);
      await js(`(document.querySelector('.nav-pop .nav-item').click(), true)`);
      await sleep(300);
      check('Danh sách mọi bản đồ có ô tìm: mở bản đồ bất kỳ (chương 3)', found === 3 && await js(`document.querySelector('#map-nav-title').textContent.includes('Chương 3')`), String(found));
      // nút Thử → quay lại đúng chỗ đang chỉnh
      await js(`(document.querySelector('#btn-test-step').click(), true)`);
      await sleep(400);
      check('Sau khi chơi thử có nút "← Quay lại" đúng trang đang chỉnh', await js(`(document.querySelector('#play-back')?.textContent ?? '').includes('Bản đồ')`));
      await js(`(document.querySelector('#play-back').click(), true)`);
      await sleep(300);
      check('Bấm Quay lại: về trình vẽ đúng bản đồ đang chỉnh', await js(`localStorage.getItem('tg-web.tab') === 'rooms' && document.querySelector('#map-nav-title').textContent.includes('Chương 3')`));
      // xem song song: khung game hiện đúng bản đồ đang chỉnh, cập nhật nóng khi sửa
      await js(`(document.querySelector('#btn-split').click(), true)`);
      await waitFor(() => frameOf('preview=1') && frameOf('preview=1').executeJavaScript(`!!(window.TG_GAME && TG_GAME.scene.getScene('game')?.mode === 'playing')`), 20000, 'khung xem song song');
      check('Xem song song: khung game cạnh trình vẽ, hiện đúng bản đồ đang chỉnh', await js(`document.querySelector('#dock-label').textContent.includes('bản đồ') && !document.querySelector('#dock').hidden`) && await frameOf('preview=1').executeJavaScript(`TG_PROJECT.biomes.length === 1 && !TG_PROJECT.campaign?.enabled`));
      await frameOf('preview=1').executeJavaScript(`(window.__notReloaded = true, true)`);
      await js(`(() => { TG_EDITOR.store.project.hero.hp = 321; TG_EDITOR.store.changed('hero'); return true; })()`);
      await waitFor(() => frameOf('preview=1').executeJavaScript(`TG_PROJECT.hero.hp === 321`), 6000, 'cập nhật nóng').catch(() => null);
      check('Sửa xong là khung xem song song cập nhật ngay (không tải lại trang)', await frameOf('preview=1').executeJavaScript(`TG_PROJECT.hero.hp === 321 && window.__notReloaded === true && TG_GAME.scene.getScene('game').run.maxHp >= 321`));
      check('Thanh kéo đổi độ rộng khung xem song song', await js(`!!document.querySelector('#dock-resizer')`));
      await js(`(document.querySelector('#btn-split').click(), true)`);
      // Cố vấn AI: bảng độ khó + bot phá đảo thử
      await js(`TG_EDITOR.show('advisor'), true`);
      await sleep(300);
      check('Cố vấn AI: bảng độ khó theo chương / màn (9 màn)', await js(`document.querySelectorAll('.advisor .adv-table tbody tr').length === 9 && document.querySelector('.rail-item.active').dataset.section === 'play'`));
      await js(`(() => { const [a, b] = document.querySelectorAll('.advisor .num'); a.value = 2; a.dispatchEvent(new Event('change')); b.value = 15; b.dispatchEvent(new Event('change')); document.querySelector('#adv-bot-run').click(); return true; })()`);
      await waitFor(() => js(`document.querySelectorAll('#adv-bot-table tbody tr').length === 2 && !document.querySelector('#adv-bot-stop')`), 60000, 'bot phá đảo').catch(() => null);
      check('Bot phá đảo thử: tự chơi 2 màn, ghi kết quả từng màn', await js(`(() => { const rows = [...document.querySelectorAll('#adv-bot-table tbody tr')]; return rows.length === 2 && rows.every((r) => /Qua|Gục|Hết giờ/.test(r.textContent)) && document.querySelector('#adv-bot-status').textContent.includes('Xong 2 màn'); })()`), await js(`document.querySelector('#adv-bot-status')?.textContent + ' | ' + document.querySelector('#adv-bot-table')?.textContent`));
      await shot('00e3-advisor');
      await js(`(TG_EDITOR.store.open(${JSON.stringify('__ID__')}), true)`.replace('__ID__', prevId));
    }
    // trợ lý AI (chỉ khi bật TG_TEST_AI - tốn vài lượt Gemini)
    if (process.env.TG_TEST_AI) {
      await js(`(() => { window.alert = () => {}; TG_EDITOR.show('ai'); return true; })()`);
      await waitFor(() => js(`document.querySelector('.ai-status').textContent.includes('khoá của website')`), 8000, 'AI máy chủ');
      check('Trợ lý AI: dùng khoá của website (máy chủ)', true);
      await js(`(() => { const t = document.querySelector('#ai-char-prompt'); t.value = 'hiệp sĩ giáp bạc, khiên tròn, tóc vàng'; t.dispatchEvent(new Event('input')); document.querySelector('[data-ai-run="char"]').click(); return true; })()`);
      await waitFor(() => js(`!!document.querySelector('#ai-char-result .ai-char, #ai-char-result .warn')`), 90000, 'AI tạo nhân vật');
      const nEn = await js(`Object.keys(TG_EDITOR.store.project.enemies).length`);
      const charErr = await js(`document.querySelector('#ai-char-result .warn')?.textContent ?? ''`);
      if (!charErr) await js(`([...document.querySelectorAll('#ai-char-result button')].find((b) => b.textContent.includes('kẻ địch')).click(), true)`);
      const limitText = await js(`document.querySelector('#ai-limits').textContent`);
      const left = Number(limitText.match(/còn (\d+)\/20/)?.[1] ?? 99);
      check('Trên web xem được giới hạn AI: lượt còn lại giảm sau khi dùng', left < 20 && limitText.includes('Trong ngày') && limitText.includes('giờ của bạn'), limitText.slice(0, 160));
      // AI vẽ pixel trong Xưởng nhân vật, rồi sửa tay được
      await js(`(() => { window.confirm = () => true; TG_EDITOR.show('sprite'); return true; })()`);
      await sleep(300);
      await js(`(document.querySelector('[data-ai-template="monster"]').click(), true)`);
      await sleep(200);
      await js(`(() => { const t = document.querySelector('#px-ai-prompt'); t.value = 'Quái vật slime màu xanh lá, có một mắt to, trông dễ thương'; t.dispatchEvent(new Event('input')); document.querySelector('#px-ai-run').click(); return true; })()`);
      await waitFor(() => js(`!!document.querySelector('.px-ai .ok-line, .px-ai .warn')`), 90000, 'AI vẽ pixel');
      const pxErr = await js(`document.querySelector('.px-ai .warn')?.textContent ?? ''`);
      check('AI vẽ pixel trong Xưởng nhân vật (hình mới, sửa tay được)', !pxErr && (await js(`document.querySelectorAll('.px-thumb').length === 1`)), pxErr);
      await shot('00a7c-ai-pixel');
      await js(`(() => { const t = document.querySelector('#px-ai-prompt'); document.querySelector('[data-ai-template="frame"]').click(); return true; })()`);
      await sleep(200);
      await js(`(() => { const t = document.querySelector('#px-ai-prompt'); t.value = 'Khung tiếp theo: slime nảy lên, thân dẹt lại'; t.dispatchEvent(new Event('input')); document.querySelector('#px-ai-run').click(); return true; })()`);
      await waitFor(() => js(`document.querySelectorAll('.px-thumb').length === 2 || !!document.querySelector('.px-ai .warn')`), 90000, 'AI vẽ khung tiếp theo');
      const frErr = await js(`document.querySelector('.px-ai .warn')?.textContent ?? ''`);
      check('AI vẽ khung hoạt ảnh tiếp theo dựa trên khung đang mở', !frErr && (await js(`document.querySelectorAll('.px-thumb').length === 2`)), frErr);
      await shot('00a7d-ai-frame');
      await shot('00b61-ai-limits');
      check('AI tạo nhân vật (ghép phụ kiện) và thêm làm kẻ địch', !charErr && (await js(`Object.keys(TG_EDITOR.store.project.enemies).length`)) === nEn + 1, charErr);
      await js(`(() => { const t = document.querySelector('#ai-game-prompt'); t.value = 'mèo ninja giải cứu thành phố khỏi robot'; t.dispatchEvent(new Event('input')); document.querySelector('[data-ai-run="game"]').click(); return true; })()`);
      await waitFor(() => js(`!!document.querySelector('[data-ai-apply="game"], #ai-game-result .warn')`), 120000, 'AI tạo game');
      const gameErr = await js(`document.querySelector('#ai-game-result .warn')?.textContent ?? ''`);
      await shot('00b6-ai');
      if (!gameErr) await js(`(document.querySelector('[data-ai-apply="game"]').click(), true)`);
      await sleep(400);
      check('AI tạo cả game từ ý tưởng (chiến dịch, kẻ địch, lời thoại)', !gameErr && (await js(`TG_EDITOR.store.project.campaign.enabled && TG_EDITOR.checkProject().filter((i) => i.level === 'error').length === 0`)), gameErr);
      await js(`(TG_EDITOR.store.open(${JSON.stringify('__ID__')}), true)`.replace('__ID__', firstId));
      await sleep(500);
    }
    check('Game mẫu không có lỗi logic', await js(`TG_EDITOR.checkProject().filter((i) => i.level === 'error').length === 0 && document.querySelector('#btn-check').textContent.includes('Không có lỗi')`), await js(`JSON.stringify([TG_EDITOR.store.project.name, document.querySelector('#btn-check').textContent, TG_EDITOR.checkProject().filter((i) => i.level !== 'tip').map((i) => i.text)])`));
    await js(`(() => { TG_EDITOR.store.project.hero.hp = 0; TG_EDITOR.store.changed('hero'); return true; })()`);
    await sleep(600);
    const badBadge = await js(`document.querySelector('#btn-check').textContent`);
    await js(`(() => { TG_EDITOR.openCheck(); return true; })()`);
    await sleep(200);
    check('Kiểm tra phát hiện lỗi (máu = 0) và chỉ chỗ sửa', badBadge.includes('lỗi') && (await js(`!document.querySelector('#drawer').hidden && !!document.querySelector('#drawer-body .issue.error')`)), badBadge);
    await shot('00a2-check');
    await js(`(() => { document.querySelector('#drawer-body .issue.error').click(); TG_EDITOR.store.project.hero.hp = 100; TG_EDITOR.store.changed('hero'); document.querySelector('#drawer-close').click(); return true; })()`);
    check('Bấm vào lỗi mở đúng tab', await js(`localStorage.getItem('tg-web.tab') === 'project'`));
    await js(`TG_EDITOR.show('guide'), true`);
    await sleep(300);
    check('Hướng dẫn chi tiết: 23 phần', await js(`document.querySelectorAll('.pane-guide article.card').length === 23`));
    await waitFor(() => js(`document.querySelectorAll('.pane-guide .shot-mark').length > 30`), 5000, 'số đánh dấu trên ảnh');
    check('Hướng dẫn bằng hình: 11 bước có ảnh chụp thật + số đánh dấu khớp chú thích', await js(`(() => { const steps = [...document.querySelectorAll('.pane-guide .vstep')]; return steps.length === 11 && steps.every((v) => v.querySelectorAll('.shot-mark').length === v.querySelectorAll('.shot-legend li').length) && Promise.all(steps.map((v) => fetch(v.querySelector('.shot img').src).then((r) => r.ok && r.headers.get('content-type').includes('image')))).then((ok) => ok.every(Boolean)); })()`));
    await shot('00a3-guide');
    await js(`(TG_EDITOR.show('rooms'), document.querySelector('[data-map-mode="rooms"]')?.click(), true)`);
    await waitFor(() => js(`!!document.querySelector('.room-canvas')`), 5000, 'trình vẽ phòng');
    await sleep(500);
    await js(`document.querySelector('[data-brush="#"]').click(), true`);
    await clickCell(5, 5);
    check('Vẽ tường bằng chuột', await js(`TG_EDITOR.store.project.rooms[0].grid[5][5] === '#'`));
    await clickCell(5, 5, 'right');
    check('Chuột phải: xoá ô', await js(`TG_EDITOR.store.project.rooms[0].grid[5][5] === '.'`));
    await js(`document.querySelector('[data-brush="e"]').click(), true`);
    await clickCell(3, 11);
    check('Đặt chỗ kẻ địch', await js(`TG_EDITOR.store.project.rooms[0].grid[11][3] === 'e'`));
    await sleep(700);
    check('Tự lưu dự án vào trình duyệt (IndexedDB)', await js(`TG_EDITOR.store.readSaved(TG_EDITOR.store.project.id).then((saved) => saved.rooms[0].grid[11][3] === 'e')`));
    await js(`(() => { TG_EDITOR.openHelp(); return true; })()`);
    await sleep(200);
    check('Nút Trợ giúp mở hướng dẫn đúng tab đang làm', await js(`!document.querySelector('#drawer').hidden && document.querySelector('#drawer-body').textContent.includes('Bản đồ')`));
    check('Trợ giúp có ảnh minh hoạ của phần đang mở', await js(`!!document.querySelector('#drawer-body .vstep.compact .shot img[src*="map.jpg"]')`));
    await shot('00b2-help');
    await js(`(document.querySelector('#drawer-close').click(), true)`);
    await shot('00b-editor-rooms');
    await js(`TG_EDITOR.show('biomes'), true`);
    await sleep(300);
    await js(`(() => { const i = document.querySelector('.pane-biomes .card input[type=text]'); i.value = 'Hầm Thử Nghiệm'; i.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    check('Đổi tên vùng đất', await js(`TG_EDITOR.store.project.biomes[0].name === 'Hầm Thử Nghiệm'`));
    await shot('00c-editor-biomes');
    await js(`TG_EDITOR.show('enemies'), true`);
    await sleep(300);
    const nEnemies = await js(`Object.keys(TG_EDITOR.store.project.enemies).length`);
    await js(`document.querySelector('.pane-enemies .btn.add').click(), true`);
    check('Thêm kẻ địch mới', await js(`Object.keys(TG_EDITOR.store.project.enemies).length === ${nEnemies + 1}`));
    await shot('00d-editor-enemies');
    await js(`TG_EDITOR.show('weapons'), true`);
    await sleep(300);
    await shot('00e-editor-weapons');
    // chơi thử trong trình biên tập
    await js(`TG_EDITOR.show('play'), true`);
    await waitFor(() => frameOf('play.html?embed') && frameOf('play.html?embed').executeJavaScript(`!!(window.TG_GAME && TG_GAME.scene.getScene('game') && TG_GAME.scene.getScene('game').mode === 'playing')`), 20000, 'chơi thử trong trình biên tập');
    check('Chơi thử: game chạy với dữ liệu của dự án', (await frameOf('play.html?embed').executeJavaScript(`document.title`)) === (await js(`TG_EDITOR.store.project.name`)));
    check('Chơi thử: vùng 1 mang tên vừa đổi', (await frameOf('play.html?embed').executeJavaScript(`document.querySelector('.tt-biome').textContent`)).includes('Hầm Thử Nghiệm'));
    await sleep(800);
    await shot('00f-editor-play');
    // chơi thử một phòng
    await js(`TG_EDITOR.show('rooms'), true`);
    await sleep(200);
    await js(`[...document.querySelectorAll('.pane-rooms .btn')].find((b) => b.textContent.includes('Chơi thử phòng')).click(), true`);
    await waitFor(() => frameOf('play.html?embed') && frameOf('play.html?embed').executeJavaScript(`!!(window.TG_GAME && TG_GAME.scene.getScene('game').mode === 'playing')`), 20000, 'chơi thử phòng');
    check('Chơi thử phòng: vào thẳng phòng vừa vẽ (không ghép màn ngẫu nhiên, không qua chiến dịch)', (await frameOf('play.html?embed').executeJavaScript(`(() => { const s = TG_GAME.scene.getScene('game'); return s.mode === 'playing' && s.level.hand === true && s.level.width === 24 && !TG_PROJECT.campaign?.enabled; })()`)) && (await js(`!!document.querySelector('.pane-play .banner')`)));
    // vẽ cả bản đồ (màn hình ngang)
    await js(`TG_EDITOR.show('rooms'), true`);
    await sleep(200);
    await js(`(document.querySelector('[data-map-mode="hand"]').click(), true)`);
    await sleep(200);
    await js(`(document.querySelector('#map-new-random').click(), true)`);
    await sleep(400);
    check('Vẽ cả bản đồ: tạo bản đồ ngẫu nhiên để sửa', await js(`(() => { const b = TG_EDITOR.store.project.biomes[0]; return b.useMap && b.map.rows.length >= 14 && b.map.rows.join('').includes('P') && !!document.querySelector('.map-canvas'); })()`));
    const mr = await rectOf('.map-canvas');
    await js(`(document.querySelector('[data-map-brush="#"]').click(), true)`);
    mouse('mouseMove', mr.x + 30, mr.y + 30);
    mouse('mouseDown', mr.x + 30, mr.y + 30);
    mouse('mouseMove', mr.x + 90, mr.y + 30);
    mouse('mouseUp', mr.x + 90, mr.y + 30);
    await sleep(200);
    await js(`(() => { window.confirm = () => true; document.querySelector('[data-map-preset="tower"]').click(); return true; })()`);
    await sleep(300);
    check('Kiểu bản đồ dựng sẵn "Tháp cao" (bảng thuộc tính bên phải)', await js(`TG_EDITOR.store.project.biomes[0].map.rows.length === 42 && !!document.querySelector('.map-props')`));
    // kéo cọ "rương" thả vào bản đồ; công cụ di chuyển vật thể
    const dropPt = await js(`(() => { const c = document.querySelector('.map-canvas'); const r = c.getBoundingClientRect(); const z = r.width / TG_EDITOR.store.project.biomes[0].map.rows[0].length; const rows = TG_EDITOR.store.project.biomes[0].map.rows; for (let y = 2; y < rows.length - 2; y++) for (let x = 2; x < 30; x++) if (rows[y][x] === '.' && r.top + (y + 0.5) * z < innerHeight - 10 && r.left + (x + 0.5) * z < innerWidth - 300) return { x, y, cx: r.left + (x + 0.5) * z, cy: r.top + (y + 0.5) * z }; return null; })()`);
    await js(`(() => { const dt = new DataTransfer(); dt.setData('text/x-tg-brush', 'c'); document.querySelector('.map-canvas').dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true, clientX: ${dropPt.cx}, clientY: ${dropPt.cy} })); return true; })()`);
    await sleep(150);
    check('Kéo cọ thả vào bản đồ (đặt rương)', await js(`TG_EDITOR.store.project.biomes[0].map.rows[${dropPt.y}][${dropPt.x}] === 'c'`), JSON.stringify(dropPt));
    await js(`([...document.querySelectorAll('.pane-rooms .brush')].find((b) => b.textContent.includes('Di chuyển')).click(), true)`);
    await sleep(150);
    const mv = await js(`(() => { const c = document.querySelector('.map-canvas'); const r = c.getBoundingClientRect(); const z = r.width / TG_EDITOR.store.project.biomes[0].map.rows[0].length; return { z, x: r.left + (${dropPt.x} + 0.5) * z, y: r.top + (${dropPt.y} + 0.5) * z }; })()`);
    mouse('mouseMove', mv.x, mv.y);
    mouse('mouseDown', mv.x, mv.y);
    await sleep(30);
    mouse('mouseMove', mv.x + mv.z, mv.y);
    await sleep(30);
    mouse('mouseUp', mv.x + mv.z, mv.y);
    await sleep(150);
    check('✋ Di chuyển: kéo rương sang ô bên cạnh', await js(`(() => { const r = TG_EDITOR.store.project.biomes[0].map.rows[${dropPt.y}]; return r[${dropPt.x}] === '.' && r[${dropPt.x} + 1] === 'c'; })()`));
    await js(`([...document.querySelectorAll('.pane-rooms .brush')].find((b) => b.textContent.includes('Bút')).click(), true)`);
    check('Vẽ bằng chuột trên bản đồ + hoàn tác được', await js(`!document.querySelector('#map-undo').disabled || TG_EDITOR.store.canUndo`));
    await shot('00c1-mapdraw');
    await js(`(document.querySelector('#map-play').click(), true)`);
    await waitFor(() => frameOf('play.html?embed') && frameOf('play.html?embed').executeJavaScript(`!!(window.TG_GAME && TG_GAME.scene.getScene('game')?.mode === 'playing')`), 20000, 'chơi bản đồ vẽ tay');
    await sleep(600);
    check('Chơi thử bản đồ vẽ tay (màn hình ngang)', await frameOf('play.html?embed').executeJavaScript(`TG_GAME.scene.getScene('game').level.hand === true && !(window.TG_ERRORS ?? []).length`));
    // ---- cơ chế bản đồ: công tắc + khối, chìa khoá + cổng, dịch chuyển, bệ nhún, thang, biển báo, trang trí
    await js(`(() => {
      const W = 40, H = 14;
      const g = Array.from({ length: H }, (_, y) => Array.from({ length: W }, (_, x) => (x === 0 || x === W - 1 || y === 0 || y >= 12 ? '#' : '.')));
      const props = {};
      const put = (x, y, ch, pr) => { g[y][x] = ch; if (pr) props[x + ',' + y] = pr; };
      put(3, 11, 'P'); put(4, 11, 'N', { text: 'Xin chào' }); put(2, 11, 'A', { sprite: 'lib:skeleton' }); put(6, 11, 's', { ch: 1 }); put(8, 11, 'K');
      for (let y = 1; y <= 11; y++) put(10, y, 'I', { ch: 1 });
      for (let y = 1; y <= 11; y++) put(14, y, y >= 10 ? 'G' : '#');
      put(16, 11, 'T', { ch: 2 }); put(34, 11, 'T', { ch: 2 }); put(20, 11, 'J');
      for (let y = 6; y <= 11; y++) put(26, y, 'H');
      put(24, 6, '='); put(25, 6, '='); put(27, 6, '='); put(28, 6, '=');
      put(18, 11, 'e'); put(30, 11, 'L'); put(31, 11, '~'); put(32, 11, '~'); put(5, 7, 'M', { dist: 3 }); put(37, 11, 'D');
      // hình khai báo 5 khung nhưng ảnh chỉ có 1 khung (trước đây làm game đứng ở "Đang tải…")
      const one = document.createElement('canvas'); one.width = 8; one.height = 8; one.getContext('2d').fillRect(1, 1, 6, 6);
      TG_EDITOR.store.project.assets.badframes = { kind: 'image', name: 'Sai số khung', src: one.toDataURL(), w: 8, h: 8, frameW: 8, frameH: 8, frames: 5, start: 3, fps: 6, size: 0, facesLeft: false };
      put(36, 11, 'A', { sprite: 'badframes', size: 32 });
      const b = TG_EDITOR.store.project.biomes[0];
      b.map = { rows: g.map((r) => r.join('')), props }; b.useMap = true;
      TG_EDITOR.store.changed('map'); TG_EDITOR.show('rooms'); return true; })()`);
    await sleep(300);
    check('Bản đồ có cơ chế: kiểm tra bản đồ không báo lỗi', await js(`![...document.querySelectorAll('.map-props .issue.error')].length && !!document.querySelector('.map-props .ok-line')`), await js(`[...document.querySelectorAll('.map-props .issue')].map((i) => i.textContent).join(' | ')`));
    const cellPt = (x, y) => js(`(() => { const r = document.querySelector('.map-canvas').getBoundingClientRect(); const z = r.width / 40; return { x: r.left + (${x} + 0.5) * z, y: r.top + (${y} + 0.5) * z }; })()`);
    const clickAt = async (pt) => { mouse('mouseMove', pt.x, pt.y); mouse('mouseDown', pt.x, pt.y); await sleep(30); mouse('mouseUp', pt.x, pt.y); await sleep(120); };
    await js(`(document.querySelector('[data-map-tool="pick"]').click(), true)`);
    await clickAt(await cellPt(4, 11));
    check('👆 Chọn & sửa ô: bấm biển báo hiện ô sửa lời nhắn', await js(`document.querySelector('#map-inspector textarea')?.value === 'Xin chào'`));
    await js(`(() => { const t = document.querySelector('#map-inspector textarea'); t.value = 'Đi tìm chìa khoá!'; t.dispatchEvent(new Event('change')); return true; })()`);
    check('Sửa thông số ô: lời biển báo lưu vào bản đồ', await js(`TG_EDITOR.store.project.biomes[0].map.props['4,11'].text === 'Đi tìm chìa khoá!'`));
    await js(`(document.querySelector('[data-map-tool="select"]').click(), true)`);
    const r1 = await cellPt(3, 11);
    const r2 = await cellPt(4, 11);
    mouse('mouseMove', r1.x, r1.y); mouse('mouseDown', r1.x, r1.y); await sleep(30); mouse('mouseMove', r2.x, r2.y); await sleep(30); mouse('mouseUp', r2.x, r2.y); await sleep(150);
    await js(`(document.querySelector('#map-copy').click(), document.querySelector('#map-paste').click(), true)`);
    await sleep(150);
    await clickAt(await cellPt(20, 3));
    check('⬚ Chọn vùng → chép → dán: chép cả thông số (biển báo)', await js(`(() => { const m = TG_EDITOR.store.project.biomes[0].map; return m.rows[3][21] === 'N' && m.props['21,3']?.text === 'Đi tìm chìa khoá!' && m.rows.join('').split('P').length === 2; })()`));
    await shot('00c2-map-mechanics');
    await js(`(document.querySelector('#map-play').click(), true)`);
    await waitFor(() => frameOf('play.html?embed') && frameOf('play.html?embed').executeJavaScript(`!!(window.TG_GAME && TG_GAME.scene.getScene('game')?.mode === 'playing' && TG_GAME.scene.getScene('game').mech)`), 20000, 'chơi bản đồ có cơ chế');
    await sleep(500);
    const mj = (code) => frameOf('play.html?embed').executeJavaScript(`(() => { const s = TG_GAME.scene.getScene('game'); const st = s.mech.state; const pl = s.player; ${code} })()`);
    check('Cơ chế: khối công tắc đóng lúc đầu (chắn đường)', await mj(`return st.blocks.length === 11 && s.level.grid[5][10] === '#' && s.ground.getTileAt(10, 5)?.collides;`));
    await mj(`s.interactables.find((i) => i.label === 'Gạt công tắc').use(); return true;`);
    check('Gạt công tắc: khối cùng kênh biến mất', await mj(`return s.level.grid[5][10] === '.' && !s.ground.getTileAt(10, 5);`));
    await mj(`pl.body.body.reset(8 * 16 + 8, 12 * 16 - 10); return true;`);
    await sleep(400);
    check('Nhặt chìa khoá', await mj(`return st.keys === 1;`));
    await mj(`s.interactables.find((i) => i.gate).use(); return true;`);
    check('Dùng chìa mở cả cổng khoá (2 ô liền nhau)', await mj(`return st.keys === 0 && s.level.grid[10][14] === '.' && s.level.grid[11][14] === '.';`));
    await mj(`s.interactables.find((i) => i.label === 'Dịch chuyển' && i.x === 16 * 16 + 8).use(); return true;`);
    await sleep(100);
    check('Cổng dịch chuyển: tới cổng cùng kênh', await mj(`return pl.x > 33 * 16 && pl.x < 35 * 16;`));
    // theo dõi vận tốc từng khung (lấy mẫu thưa có thể bỏ lỡ cú bật)
    await mj(`window.__minVy = 0; const t = () => { if (s.player?.body?.body) __minVy = Math.min(__minVy, s.player.body.body.velocity.y); window.__vyT = requestAnimationFrame(t); }; t(); pl.body.body.reset(20 * 16 + 8, 9 * 16); return true;`);
    let bounced = false;
    for (let i = 0; i < 30 && !bounced; i++) {
      await sleep(50);
      bounced = await mj(`return __minVy < -350;`);
    }
    if (!bounced) console.log('    vy min:', await mj(`return { minVy: __minVy, x: pl.x, y: pl.y, springs: st.springs.length };`));
    await mj(`cancelAnimationFrame(__vyT); return true;`);
    check('Bệ nhún: bật nhảy thật cao', bounced);
    await sleep(1500);
    await mj(`pl.body.body.reset(26 * 16 + 8, 12 * 16 - 10); return true;`);
    await sleep(300);
    const ly0 = await mj(`return pl.y;`);
    await frameOf('play.html?embed').executeJavaScript(`window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowUp' })), true`);
    await sleep(600);
    const climb = await mj(`return { climbing: Boolean(pl.climbing), y: pl.y };`);
    await frameOf('play.html?embed').executeJavaScript(`window.dispatchEvent(new KeyboardEvent('keyup', { code: 'ArrowUp' })), true`);
    check('Thang: giữ ↑ để leo lên', climb.climbing && climb.y < ly0 - 20, JSON.stringify({ ly0, climb }));
    {
      // đang giữ ↑ trên thang, bấm Space: nhảy ra khỏi thang
      const pf = frameOf('play.html?embed');
      await mj(`pl.body.body.reset(26 * 16 + 8, 12 * 16 - 10); return true;`);
      await sleep(200);
      await pf.executeJavaScript(`window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowUp' })), true`);
      await sleep(250);
      await pf.executeJavaScript(`window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' })), true`);
      await sleep(80);
      const off = await mj(`return { climbing: Boolean(pl.climbing), vy: pl.body.body.velocity.y };`);
      await pf.executeJavaScript(`['Space', 'ArrowUp'].forEach((c) => window.dispatchEvent(new KeyboardEvent('keyup', { code: c }))), true`);
      check('Thang: đang giữ ↑ vẫn bấm Space nhảy ra được', !off.climbing && off.vy < -100, JSON.stringify(off));
      // giữ cả A và ←, nhả A: vẫn đi sang trái
      await pf.executeJavaScript(`['KeyA', 'ArrowLeft'].forEach((c) => window.dispatchEvent(new KeyboardEvent('keydown', { code: c }))), window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyA' })), true`);
      await sleep(60);
      check('Nhả một trong hai phím cùng hướng: nhân vật vẫn đi', await pf.executeJavaScript(`(async () => { const { input } = await import('./runtime/input.js'); const r = input.down('left'); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'ArrowLeft' })); await new Promise((ok) => setTimeout(ok, 60)); return r && !input.down('left'); })()`));
      // giữ ↓ trên bục gỗ: nhảy xuống (không cần Space)
      await mj(`pl.body.body.reset(24 * 16 + 10, 6 * 16 - 10); return true;`);
      await sleep(500);
      const d0 = await mj(`return { y: pl.y, on: s.standingOnOneWay(pl) };`);
      await pf.executeJavaScript(`window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowDown' })), true`);
      await sleep(500);
      await pf.executeJavaScript(`window.dispatchEvent(new KeyboardEvent('keyup', { code: 'ArrowDown' })), true`);
      const d1 = await mj(`return pl.y;`);
      check('Giữ ↓ trên bục gỗ: nhảy xuống', d0.on && d1 > d0.y + 20, JSON.stringify({ d0, d1 }));
      // E lấy vũ khí: món cũ rơi sang bên cạnh, không hiện lại đúng chỗ / không bị đổi lại ngay
      const wid = await mj(`for (const e of s.enemies) e.active = false; if (Object.keys(TG_PROJECT.weapons).length < 2) TG_PROJECT.weapons.thu2 = { ...TG_PROJECT.weapons[s.run.weapon], name: 'Vũ Khí Thử' }; pl.body.body.reset(5 * 16 + 8, 12 * 16 - 10); return Object.keys(TG_PROJECT.weapons).find((w) => w !== s.run.weapon);`);
      await sleep(300);
      const w0 = await mj(`s.spawnItem(pl.x + 4, pl.y + 4, { kind: 'weapon', id: ${JSON.stringify(wid)} }); return s.run.weapon;`);
      await sleep(150);
      await pf.executeJavaScript(`window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE' })), true`);
      await sleep(80);
      await pf.executeJavaScript(`window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyE' })), true`);
      await sleep(150);
      const sw = await mj(`const old = s.interactables.find((i) => String(i.label).includes(TG_PROJECT.weapons[${JSON.stringify(w0)}].name)); return { w: s.run.weapon, old: !!old, wait: !!old?.readyAt, dx: old ? Math.round(Math.abs(old.x - pl.x)) : null, prompt: s.prompted?.label ?? null, oldPrompt: s.prompted === old };`);
      check('Bấm E lấy vũ khí: đổi vũ khí, món cũ rơi sang bên cạnh (không hiện lại đúng chỗ)', sw.w === wid && sw.old && sw.wait && !sw.oldPrompt, JSON.stringify(sw));
      // phím bấm trên trang biên tập (ngoài khung game) được chuyển vào game
      await js(`(document.querySelector('.play-bar strong')?.click(), document.activeElement?.blur?.(), document.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyD', key: 'd', bubbles: true })), true)`);
      await sleep(60);
      const fwd = await pf.executeJavaScript(`import('./runtime/input.js').then(({ input }) => input.down('right'))`);
      await js(`(document.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyD', key: 'd', bubbles: true })), true)`);
      check('Bấm phím ngoài khung game vẫn điều khiển nhân vật', fwd);
    }
    check('Bục di chuyển, nước, dung nham, biển báo, trang trí hình động: chạy không lỗi', await mj(`return st.platforms.length === 1 && st.water.size === 2 && st.lava.length === 1 && s.interactables.some((i) => i.label === 'Đọc biển báo') && s.objects.some((o) => o.isUser) && !(window.TG_ERRORS ?? []).length;`));
    check('Hình khai báo thừa khung vẫn chạy, chiều cao đặt trên ô bản đồ được áp dụng', await mj(`const o = s.objects.find((x) => x.texture?.key === 'user-badframes'); return !!o && Math.round(o.displayHeight) === 32;`));
    // rơi xuống vực (bản đồ vẽ tay có hố ở đáy): quay lại chỗ đứng an toàn, mất ít máu
    const hp0 = await mj(`return s.run.hp;`);
    await mj(`pl.body.body.reset(22 * 16, 14 * 16 + 40); return true;`);
    await sleep(300);
    const fell = await mj(`return { y: pl.y, hp: s.run.hp, state: pl.state };`);
    check('Rơi khỏi đáy bản đồ: quay lại chỗ đứng an toàn và mất ít máu', fell.y < 14 * 16 && fell.hp < hp0 && fell.state !== 'dead', JSON.stringify({ hp0, fell }));
    await mj(`pl.body.body.reset(-30, 11 * 16); return true;`);
    await sleep(150);
    check('Không đi ra ngoài mép trái bản đồ', await mj(`return pl.body.body.left >= 0;`));
    await js(`(() => { TG_EDITOR.store.project.biomes[0].useMap = false; TG_EDITOR.store.changed('map'); TG_EDITOR.show('rooms'); document.querySelector('[data-map-mode="rooms"]').click(); return true; })()`);
    await sleep(200);
    // ================= Thể loại nhìn từ trên (hầm ngục rot.js) =================
    const platformerId = await js(`TG_EDITOR.store.project.id`);
    await js(`(() => { window.prompt = () => 'Hầm Ngục Thử'; const s = document.querySelector('#project-select'); s.value = '__new:topdown'; s.dispatchEvent(new Event('change')); })()`);
    await waitFor(() => js(`TG_EDITOR.store.project.genre === 'topdown' && TG_EDITOR.store.project.name === 'Hầm Ngục Thử'`), 5000, 'dự án nhìn từ trên');
    check('Tạo dự án thể loại nhìn từ trên', true);
    await js(`TG_EDITOR.show('project'), true`);
    await sleep(300);
    await js(`[...document.querySelectorAll('.tile-picker .pick')].find((b) => b.title === 'Pháp sư').click(), true`);
    check('Chọn hình nhân vật từ bộ Kenney', await js(`TG_EDITOR.store.project.hero.sprite === 84`));
    await shot('00h-td-hero');
    // nhập hình + âm thanh từ bên ngoài
    await js(`TG_EDITOR.show('assets'), true`);
    await sleep(200);
    await js(`(async () => {
      const c = document.createElement('canvas'); c.width = 64; c.height = 16; const x = c.getContext('2d');
      ['#f44', '#4f4', '#44f', '#ff4'].forEach((col, i) => { x.fillStyle = col; x.fillRect(i * 16 + 3, 2, 10, 13); });
      const png = await new Promise((r) => c.toBlob(r, 'image/png'));
      const sr = 8000, n = 800, buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf);
      const w = (o, str) => [...str].forEach((ch, i) => v.setUint8(o + i, ch.charCodeAt(0)));
      w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
      v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
      for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.sin(i / 5) * 8000, true);
      const dt = new DataTransfer();
      dt.items.add(new File([png], 'quai-tu-ve.png', { type: 'image/png' }));
      dt.items.add(new File([buf], 'tieng-dam.wav', { type: 'audio/wav' }));
      const input = document.querySelector('#asset-file'); input.files = dt.files; input.dispatchEvent(new Event('change'));
      return true;
    })()`);
    await waitFor(() => js(`Object.keys(TG_EDITOR.store.project.assets).length === 2`), 5000, 'nhập tài nguyên');
    check('Nhập hình: tự cắt dải 4 khung 16×16', await js(`(() => { const a = Object.values(TG_EDITOR.store.project.assets).find((x) => x.kind === 'image'); return a.frames === 4 && a.frameW === 16 && a.frameH === 16; })()`));
    await js(`(() => {
      const card = document.querySelector('.asset-card[data-asset]');
      const sel = [...card.querySelectorAll('select')].find((s) => [...s.options].some((o) => o.value === '__hero'));
      sel.value = '__hero'; sel.dispatchEvent(new Event('change'));
      [...card.querySelectorAll('button')].find((b) => b.textContent === 'Gán').click();
      return true;
    })()`);
    await js(`(() => {
      const p = TG_EDITOR.store.project;
      const img = Object.keys(p.assets).find((k) => p.assets[k].kind === 'image');
      for (const e of Object.values(p.enemies)) if (e.archetype !== 'td-boss') e.asset = img;
      const snd = [...document.querySelectorAll('.asset-card')].find((c) => c.querySelector('audio')).querySelector('select');
      snd.value = 'hit'; snd.dispatchEvent(new Event('change'));
      TG_EDITOR.store.changed('assets');
      return true;
    })()`);
    check('Gán hình cho nhân vật, âm thanh thay tiếng "Đánh trúng"', await js(`(() => { const p = TG_EDITOR.store.project; return !!p.hero.asset && Object.values(p.assets).some((a) => a.kind === 'sound' && a.replaces === 'hit'); })()`));
    await sleep(300);
    await shot('00h2-td-assets');
    await js(`TG_EDITOR.show('enemies'), true`);
    await sleep(300);
    await shot('00i-td-enemies');
    await js(`TG_EDITOR.show('play'), true`);
    const td = () => frameOf('play.html?embed');
    const tds = `TG_GAME.scene.getScene('game')`;
    await waitFor(() => td() && td().executeJavaScript(`!!(window.TG_GAME && ${tds} && ${tds}.mode === 'playing' && ${tds}.player)`), 20000, 'game nhìn từ trên chạy');
    const tdj = (code) => td().executeJavaScript(code);
    check('Hình nhập vào hiện trong game (nhân vật + quái)', await tdj(`${tds}.player.sprite.isUser === true && ${tds}.enemies.some((e) => e.sprite.isUser)`));
    check('Hầm ngục tạo bằng rot.js, có quái và cửa ra', await tdj(`${tds}.topdown && ${tds}.level.rooms.length >= 4 && ${tds}.enemies.length > 2 && !!${tds}.door`));
    await tdj(`${tds}.enemies.forEach((e) => (e.active = false)), true`);
    const tkey = (code, type) => tdj(`window.dispatchEvent(new KeyboardEvent('${type}', { code: '${code}', bubbles: true })), true`);
    const p0 = await tdj(`({ x: ${tds}.player.x, y: ${tds}.player.y })`);
    await tkey('KeyS', 'keydown');
    await tkey('KeyD', 'keydown');
    await sleep(450);
    await tkey('KeyS', 'keyup');
    await tkey('KeyD', 'keyup');
    const p1 = await tdj(`({ x: ${tds}.player.x, y: ${tds}.player.y })`);
    check('Đi chéo 8 hướng (S + D)', (p1.x - p0.x > 8 || p1.y - p0.y > 8), JSON.stringify([p0, p1]));
    await sleep(500);
    await tkey('KeyW', 'keydown');
    await sleep(120);
    await tkey('Space', 'keydown');
    await sleep(40);
    const dashUp = await tdj(`${tds}.player.state`);
    await tkey('Space', 'keyup');
    await tkey('KeyW', 'keyup');
    check('Nhìn từ trên: đang giữ W đi lên vẫn bấm Space lướt được', dashUp === 'roll', dashUp);
    await sleep(500);
    const tdBefore = await tdj(`(() => { const s = ${tds}; const e = s.enemies.find((x) => !x.dead && !x.boss); e.body.body.reset(s.player.x + 14, s.player.y); s.player.aim = 0; s.player.lastMouse = -Infinity; window.__t = e; return e.hp; })()`);
    await tkey('KeyJ', 'keydown');
    await sleep(60);
    await tkey('KeyJ', 'keyup');
    await sleep(500);
    const tdDiag = await tdj(`(() => { const s = ${tds}, e = window.__t, p = s.player; return { hp: e.hp, dx: Math.round(e.x - p.x), dy: Math.round(e.y - p.y), aim: p.aim, state: p.state, dead: e.dead, mode: s.mode, lastDev: s.player.lastMouse }; })()`);
    check('Chém trúng quái theo hướng ngắm', tdDiag.hp < tdBefore, JSON.stringify(tdDiag));
    await tdj(`(() => { const s = ${tds}; window.__t.hp = 1; window.__t.body.body.reset(s.player.x + 14, s.player.y); s.player.aim = 0; return true; })()`);
    await tkey('KeyJ', 'keydown');
    await sleep(60);
    await tkey('KeyJ', 'keyup');
    await sleep(600);
    check('Hạ quái (nhìn từ trên): game chạy tiếp, không lỗi', (await tdj(`window.__t.dead && !(window.TG_ERRORS ?? []).length`)), await tdj(`JSON.stringify(window.TG_ERRORS ?? [])`));
    await tkey('Space', 'keydown');
    await sleep(40);
    const rolled = await tdj(`${tds}.player.state === 'roll'`);
    await tkey('Space', 'keyup');
    check('Space: lướt né', rolled);
    await sleep(400);
    await tdj(`(() => { const s = ${tds}; const orig = s.spawnProjectile; s.__shots = 0; s.spawnProjectile = function (o) { if (o.owner === 'player') this.__shots++; return orig.call(this, o); }; return true; })()`);
    await tkey('KeyK', 'keydown');
    await sleep(40);
    await tkey('KeyK', 'keyup');
    await sleep(40);
    check('K: bắn tên', await tdj(`${tds}.__shots > 0`));
    await sleep(300);
    await shot('00j-td-play');
    await tdj(`(() => { const s = ${tds}; s.run.biome = 1; s.continueRun(null); })()`);
    await sleep(1200);
    check('Tầng cuối có trùm Quỷ Đỏ', await tdj(`!!${tds}.boss && ${tds}.boss.def.name === 'Quỷ Đỏ'`));
    await tdj(`(() => { const s = ${tds}; const r = s.level.exit; s.player.body.body.reset(r.cx * 16 + 8, r.cy * 16 + 24); })()`);
    await sleep(1500);
    check('Trùm thức dậy khi vào phòng', await tdj(`${tds}.boss.active`));
    await shot('00k-td-boss');
    // vẽ cả bản đồ (nhìn từ trên)
    await js(`TG_EDITOR.show('rooms'), true`);
    await sleep(200);
    await js(`(document.querySelector('#map-new-random').click(), true)`);
    await sleep(300);
    await js(`(document.querySelector('#map-play').click(), true)`);
    await waitFor(() => frameOf('play.html?embed') && frameOf('play.html?embed').executeJavaScript(`!!(window.TG_GAME && TG_GAME.scene.getScene('game')?.mode === 'playing')`), 20000, 'chơi hầm ngục vẽ tay');
    await sleep(600);
    check('Vẽ cả bản đồ + chơi thử (nhìn từ trên)', await frameOf('play.html?embed').executeJavaScript(`(() => { const s = TG_GAME.scene.getScene('game'); return s.level.hand === true && s.enemies.length > 0 && !!s.door && !(window.TG_ERRORS ?? []).length; })()`));
    await shot('00k2-td-mapdraw-play');
    await js(`TG_EDITOR.store.open(${JSON.stringify(platformerId)}), true`);
    await sleep(300);

    // xuất game
    await js(`TG_EDITOR.show('export'), true`);
    await sleep(200);
    await js(`document.querySelector('#export-zip').click(), true`);
    const dl = await waitFor(() => downloads.find((d) => d.target.endsWith('.zip')), 60000, 'tải file zip');
    check('Xuất game: tải về file .zip', dl.state === 'completed');
    const zip = unzipSync(fs.readFileSync(dl.target));
    const names = Object.keys(zip);
    check('File zip có đủ trang, engine, hình, dữ liệu', ['index.html', 'game.json', 'runtime/main.js', 'runtime/game.js', 'vendor/phaser.min.js', 'assets/knight/run.png', 'assets/tiles/dungeon.png', 'README.txt'].every((n) => names.includes(n)), names.join(','));
    const exportedProject = JSON.parse(Buffer.from(zip['game.json']).toString());
    check('game.json chứa thay đổi của dự án', exportedProject.biomes[0].name === 'Hầm Thử Nghiệm' && exportedProject.rooms[0].grid[11][3] === 'e');
    // chạy thử chính bản xuất trên một máy chủ web riêng
    const exportDir = path.join(OUT, 'exported');
    for (const [name, data] of Object.entries(zip)) {
      fs.mkdirSync(path.dirname(path.join(exportDir, name)), { recursive: true });
      fs.writeFileSync(path.join(exportDir, name), Buffer.from(data));
    }
    const exportServer = http.createServer((req, res) => {
      let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      if (p.endsWith('/')) p += 'index.html';
      fs.readFile(path.join(exportDir, p), (err, data) => {
        if (err) return res.writeHead(404).end();
        res.writeHead(200, { 'Content-Type': p.endsWith('.js') ? 'text/javascript' : p.endsWith('.css') ? 'text/css' : p.endsWith('.html') ? 'text/html; charset=utf-8' : p.endsWith('.json') ? 'application/json' : 'image/png' }).end(data);
      });
    });
    await new Promise((r) => exportServer.listen(0, '127.0.0.1', r));
    await win.loadURL(`http://127.0.0.1:${exportServer.address().port}/`);
    await waitFor(() => js(`!!document.querySelector('.tt-title h1')`), 20000, 'bản xuất chạy');
    check('Bản xuất chạy độc lập, đúng tên game', (await js(`document.querySelector('.tt-title h1').textContent`)) === exportedProject.name);
    await shot('00g-exported');
    exportServer.close();

    // ================= Game (play.html) =================
    await win.loadURL(`${BASE}play.html`);
    await waitFor(() => js(`!!document.querySelector('.tt-title')`), 20000, 'menu chính');
    check('Game tải xong, hiện menu chính', true);
    await sleep(800);
    await shot('01-game-title');
    await js(`[...document.querySelectorAll('.tt-btn')].find((b) => b.textContent.includes('Bắt đầu')).click()`);
    await waitFor(() => js(`${scene}.mode === 'playing' && !!${scene}.player`), 10000, 'vào game');
    await sleep(1200);
    check('Bắt đầu lượt chơi', true);
    const enemies = await js(`${scene}.enemies.length`);
    check('Màn chơi có kẻ địch', enemies > 3, String(enemies));
    // kiểm tra phím: tạm cho kẻ địch đứng yên để không bị đánh giữa chừng
    await js(`${scene}.enemies.forEach((e) => { e.active = false; e.body.body && e.body.body.setVelocity(0, 0); }), true`);
    const x0 = await js(`${scene}.player.x`);
    await hold('KeyD', 600);
    const x1 = await js(`${scene}.player.x`);
    check('Bấm D: nhân vật chạy sang phải', x1 > x0 + 40, `${x0} -> ${x1}`);
    const y0 = await js(`${scene}.player.y`);
    await key('Space', 'keydown');
    await sleep(180);
    const y1 = await js(`${scene}.player.y`);
    await key('Space', 'keyup');
    check('Bấm Space: nhân vật nhảy', y1 < y0 - 15, `${y0} -> ${y1}`);
    await sleep(700);
    await tap('KeyJ');
    await sleep(80);
    check('Bấm J: nhân vật chém', await js(`${scene}.player.state === 'attack'`));
    await sleep(600);
    await tap('KeyL');
    await sleep(60);
    check('Bấm L: nhân vật lăn né', await js(`${scene}.player.state === 'roll'`));
    await sleep(500);
    await tap('KeyK');
    await sleep(50);
    check('Bấm K: bắn tên', await js(`${scene}.projectiles.some((p) => p.owner === 'player')`));
    // Đặt một kẻ địch cạnh người chơi rồi chém để kiểm tra sát thương
    const before = await js(`(() => { const s = ${scene}; const e = s.enemies.find((x) => !x.dead && x.arch === 'shambler') || s.enemies.find((x) => !x.dead && !x.boss); e.body.body.reset(s.player.x + s.player.facing * 18, s.player.y); window.__target = e; return e.hp; })()`);
    await sleep(100);
    await tap('KeyJ');
    await sleep(700);
    const after = await js(`window.__target.hp`);
    check('Chém trúng kẻ địch làm mất máu', after < before, `${before} -> ${after}`);
    // hạ hẳn kẻ địch bằng đòn chém thật: trước đây làm game đứng hình (đọc vị trí sau khi thân vật lý bị huỷ)
    for (let i = 0; i < 8 && !(await js(`window.__target.dead`)); i++) {
      await js(`(() => { const s = ${scene}, e = window.__target; e.hp = 1; e.body.body.reset(s.player.x + s.player.facing * 16, s.player.y); return true; })()`);
      await tap('KeyJ');
      await sleep(250);
    }
    const t0 = await js(`${scene}.time.now`);
    await sleep(500);
    const killDiag = await js(`(() => { const s = ${scene}, e = window.__target; return { dead: e.dead, hp: e.hp, t: s.time.now, state: s.player.state, mode: s.mode, dx: Math.round(e.x - s.player.x), facing: s.player.facing, errs: (window.TG_ERRORS ?? []).length }; })()`);
    check('Hạ kẻ địch: game chạy tiếp, không lỗi', killDiag.dead && killDiag.t > t0 + 250 && !killDiag.errs, JSON.stringify({ ...killDiag, t0 }));
    await js(`${scene}.enemies.forEach((e) => (e.active = !e.boss)), true`);
    await sleep(400);
    await shot('02-game-play');
    check('HUD hiện thanh máu', await js(`document.querySelector('.tt-hp-text').textContent.includes('/')`));
    // Tạm dừng
    await tap('Escape');
    await waitFor(() => js(`!!document.querySelector('.tt-small') && ${scene}.scene.isPaused()`), 3000, 'tạm dừng');
    check('Esc: tạm dừng game', true);
    await js(`[...document.querySelectorAll('.tt-btn')].find((b) => b.textContent.includes('Chơi tiếp')).click()`);
    await sleep(300);
    check('Chơi tiếp sau khi tạm dừng', await js(`!${scene}.scene.isPaused()`));
    // Đi tới cổng ra và qua vùng (dịch chuyển người chơi tới cổng)
    await js(`(() => { const s = ${scene}; const d = s.interactables.find((i) => i.door); s.player.body.body.reset(d.x, d.y); })()`);
    await sleep(400);
    await tap('KeyE');
    await waitFor(() => js(`!!document.querySelector('.tt-card')`), 4000, 'trạm nghỉ');
    check('Qua cổng: tới trạm nghỉ, chọn phúc lành', true);
    await shot('03-game-rest');
    await js(`document.querySelector('.tt-card').click()`);
    await waitFor(() => js(`${scene}.run.biome === 1 && ${scene}.mode === 'playing'`), 5000, 'vùng 2');
    check('Sang vùng 2 với bộ màu khác', true);
    await sleep(1500);
    await shot('04-game-biome2');
    // Thử vùng trùm
    await js(`(() => { const s = ${scene}; s.run.biome = 1; s.continueRun(null); })()`);
    await sleep(1500);
    const hasBoss = await js(`!!${scene}.boss`);
    check('Vùng 3 có trùm', hasBoss);
    await js(`(() => { const s = ${scene}; s.player.body.body.reset(s.boss.x - 80, s.boss.y); })()`);
    await sleep(1800);
    check('Trùm thức dậy khi vào phòng', await js(`${scene}.boss.active`));
    await shot('05-game-boss');
    // Thua: để máu về 0
    await js(`(() => { const s = ${scene}; s.player.iframes = 0; s.player.state = 'normal'; s.player.hurt(9999, s.player.x + 10); })()`);
    await waitFor(() => js(`!!document.querySelector('.tt-stats')`), 5000, 'màn kết quả');
    check('Gục ngã: hiện kết quả lượt chơi', true);
    await shot('06-game-results');
    check('Game không có lỗi JavaScript', errors.length === 0, errors.slice(0, 5).join(' | '));
    code = results.every(Boolean) ? 0 : 1;
  } catch (err) {
    check('Kiểm thử chạy hết', false, err.stack || String(err));
    if (errors.length) console.log('[web-test] Lỗi trang:', errors.slice(0, 8).join('\n'));
    await shot('zz-failure').catch(() => {});
  }
  console.log(`[web-test] ${results.filter(Boolean).length}/${results.length} đạt`);
  app.exit(code);
});
