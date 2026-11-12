// Chạy BÊN TRONG tiến trình chính của TG Studio khi kiểm thử (xem scripts/selftest.mjs).
// Điều khiển giao diện như người dùng thật (chuột, bàn phím) và kiểm tra kết quả trên đĩa.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { dialog, nativeImage } from 'electron';
import { unzipSync } from 'fflate';

/** Tạo ảnh PNG thử: lưới khung, mỗi khung một màu (khung i tô kín, có viền đen). */
function makePng(file, cols, rows, fw, fh) {
  const width = cols * fw;
  const height = rows * fh;
  const buf = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const index = Math.floor(y / fh) * cols + Math.floor(x / fw);
      const edge = x % fw === 0 || y % fh === 0;
      const i = (y * width + x) * 4; // BGRA
      buf[i] = edge ? 0 : (index * 60) % 256;
      buf[i + 1] = edge ? 0 : 120;
      buf[i + 2] = edge ? 0 : 255 - ((index * 40) % 256);
      buf[i + 3] = 255;
    }
  }
  fs.writeFileSync(file, nativeImage.createFromBitmap(buf, { width, height }).toPNG());
}

const results = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function check(name, ok, detail = '') {
  results.push({ name, ok: Boolean(ok), detail });
  console.log(`${ok ? '  ✓' : '  ✕'} ${name}${detail && !ok ? ` - ${detail}` : ''}`);
}

async function waitFor(fn, ms = 20_000, label = 'điều kiện') {
  const end = Date.now() + ms;
  let last;
  while (Date.now() < end) {
    try {
      last = await fn();
      if (last) return last;
    } catch (err) {
      last = err;
    }
    await sleep(150);
  }
  throw new Error(`Hết thời gian chờ ${label} (${last})`);
}

export default async function runSelftest({ app, win, preview }) {
  const outDir = process.env.TG_STUDIO_DATA;
  const uiErrors = [];
  win.webContents.on('console-message', (event) => {
    if (event.level === 'error') uiErrors.push(event.message);
  });
  const js = async (code) => {
    const out = await win.webContents.executeJavaScript(
      `(async () => { try { return { v: await (${code}) }; } catch (e) { return { e: String((e && e.stack) || e) }; } })()`,
      true,
    );
    if ('e' in out) throw new Error(`Lỗi trong giao diện: ${out.e}`);
    return out.v;
  };
  const shot = async (name) => {
    const image = await win.webContents.capturePage();
    fs.writeFileSync(path.join(outDir, `${name}.png`), image.toPNG());
  };
  const gameFrame = () => win.webContents.mainFrame.framesInSubtree.find((f) => f.url.startsWith(preview.origin));
  const mockLog = async () => (await fetch(process.env.TG_MOCK_LOG)).json();
  const consoleErrors = () => js(`[...document.querySelectorAll('#console-log .line.error')].map((e) => e.textContent)`);
  const rectOf = (selector) => js(`(() => { const r = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, cx: r.x + r.width / 2, cy: r.y + r.height / 2 }; })()`);
  const readGame = (dir) => JSON.parse(fs.readFileSync(path.join(dir, 'game.json'), 'utf8'));
  const inGame = (expr) => gameFrame().executeJavaScript(expr);

  // Chuột / phím thật (đi qua Chromium như người dùng thao tác).
  const mouse = (type, x, y, extra = {}) => win.webContents.sendInputEvent({ type, x: Math.round(x), y: Math.round(y), button: 'left', clickCount: 1, ...extra });
  async function dragMouse(from, to, steps = 8) {
    mouse('mouseMove', from.x, from.y);
    await sleep(30);
    mouse('mouseDown', from.x, from.y);
    await sleep(50);
    for (let i = 1; i <= steps; i++) {
      mouse('mouseMove', from.x + ((to.x - from.x) * i) / steps, from.y + ((to.y - from.y) * i) / steps, { modifiers: ['leftButtonDown'] });
      await sleep(25);
    }
    await sleep(30);
    mouse('mouseUp', to.x, to.y);
    await sleep(150);
  }
  async function click(x, y) {
    mouse('mouseMove', x, y);
    mouse('mouseDown', x, y);
    mouse('mouseUp', x, y);
    await sleep(100);
  }
  const key = (keyCode, modifiers = []) => {
    win.webContents.sendInputEvent({ type: 'keyDown', keyCode, modifiers });
    win.webContents.sendInputEvent({ type: 'keyUp', keyCode, modifiers });
  };

  /** Số màu khác nhau trong một vùng của ảnh chụp - để biết có thật sự vẽ hình. */
  async function colorCount(selector) {
    const r = await rectOf(selector);
    const image = await win.webContents.capturePage({ x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.w), height: Math.round(r.h) });
    const { width, height } = image.getSize();
    const bitmap = image.toBitmap();
    const colors = new Set();
    for (let y = 0; y < height; y += 4) {
      for (let x = 0; x < width; x += 4) {
        const i = (y * width + x) * 4;
        colors.add((bitmap[i] << 16) | (bitmap[i + 1] << 8) | bitmap[i + 2]);
      }
    }
    return colors.size;
  }

  async function setTab(name) {
    await js(`document.querySelector('.tab[data-tab="${name}"]').click()`);
    await waitFor(() => js(`!document.querySelector('#tab-${name}').hidden`), 5000, `tab ${name}`);
    await sleep(400);
  }

  async function sendChat(text, doneMarker) {
    await js(`(() => { const i = document.querySelector('#chat-input'); i.value = ${JSON.stringify(text)}; document.querySelector('#chat-send').click(); })()`);
    await waitFor(
      () => js(`document.querySelector('#chat-send').textContent === 'Gửi' && (document.querySelector('#chat-log').textContent.includes(${JSON.stringify(doneMarker)}) || !!document.querySelector('.msg.error'))`),
      40_000,
      `AI trả lời (${doneMarker})`,
    );
    await sleep(700);
    return js(`({ errors: [...document.querySelectorAll('.msg.error')].map((e) => e.textContent) })`);
  }

  let code = 1;
  try {
    console.log('[selftest] Bắt đầu');
    await waitFor(() => js(`document.body.dataset.ready === 'true'`), 20_000, 'giao diện sẵn sàng');
    check('Giao diện khởi động', true);
    await shot('01-home');

    // ================= Tạo game 2D và mở trình thiết kế =================
    await js(`(() => {
      document.querySelector('#new-type [data-type="2d"]').click();
      document.querySelector('#new-name').value = 'Thử nghiệm 2D';
      document.querySelector('#new-form').requestSubmit();
    })()`);
    await waitFor(() => js(`!document.querySelector('#editor').hidden && !document.querySelector('#tab-design').hidden && !!document.querySelector('.design-canvas')`), 15_000, 'mở trình thiết kế');
    await sleep(800);
    const projectId = (await js(`window.tg.projects.list()`))[0].id;
    const projectDir = path.join(outDir, 'projects', projectId);
    check('Game mới mở thẳng vào tab Thiết kế', true);
    check('Trợ lý AI ẩn theo mặc định', await js(`document.querySelector('#chat-panel').hidden`));
    check('Kho vật thể có đủ mẫu 2D', (await js(`document.querySelectorAll('#design-palette .tile[data-preset]').length`)) >= 15);
    check('Khung màn chơi vẽ màn mẫu', (await colorCount('#design-viewport')) > 8);
    check('Bảng thuộc tính hiện cài đặt màn khi chưa chọn gì', await js(`document.querySelector('#design-inspector').textContent.includes('Trọng lực')`));
    await shot('02-designer');

    const entitiesOnDisk = () => readGame(projectDir).scenes[0].entities;
    const findOnDisk = (pred) => entitiesOnDisk().find(pred);
    const start = entitiesOnDisk().length;

    // Kéo "Ngôi sao" từ kho vào giữa khung màn chơi.
    const tile = await rectOf('#design-palette .tile[data-preset="star"]');
    const vp = await rectOf('#design-viewport');
    await dragMouse({ x: tile.cx, y: tile.cy }, { x: vp.cx, y: vp.cy }, 12);
    await waitFor(() => js(`document.querySelector('#design-inspector .insp-title').textContent.includes('Sao')`), 5000, 'chọn vật thể vừa thả');
    await sleep(600);
    check('Kéo thả vật thể từ kho vào màn chơi', entitiesOnDisk().length === start + 1, `${start} -> ${entitiesOnDisk().length}`);
    let star = findOnDisk((e) => e.name === 'Sao');
    check('Vật thể thả vào mang sẵn hành vi của mẫu', star?.behaviors.some((b) => b.type === 'collectible') && star?.body === 'sensor');

    // Kéo vật thể vừa thả sang phải trên màn hình.
    const before = star.x;
    await dragMouse({ x: vp.cx, y: vp.cy }, { x: vp.cx + 120, y: vp.cy }, 10);
    await sleep(600);
    star = findOnDisk((e) => e.name === 'Sao');
    check('Kéo để di chuyển vật thể', star.x > before + 20, `${before} -> ${star.x}`);
    check('Bảng thuộc tính cập nhật toạ độ khi kéo', Number(await js(`document.querySelectorAll('#design-inspector input[type=number]')[0].value`)) === star.x);

    // Hoàn tác / làm lại.
    await js(`document.querySelector('#btn-undo').click()`);
    await sleep(600);
    check('Hoàn tác đưa vật thể về chỗ cũ', findOnDisk((e) => e.name === 'Sao').x === before);
    await js(`document.querySelector('#btn-redo').click()`);
    await sleep(600);
    check('Làm lại', findOnDisk((e) => e.name === 'Sao').x === star.x);

    // Sửa màu và thêm hành vi trong bảng thuộc tính.
    await js(`(() => { const c = document.querySelector('#design-inspector input[type=color]'); c.value = '#ff00aa'; c.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    await js(`(() => { const s = document.querySelector('#design-inspector .add-behavior'); s.value = 'patrol'; s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
    await sleep(600);
    star = findOnDisk((e) => e.name === 'Sao');
    check('Đổi màu trong bảng thuộc tính', star.look.color === '#ff00aa');
    check('Thêm hành vi "Tuần tra" kèm tham số mặc định', star.behaviors.some((b) => b.type === 'patrol' && b.speed === 100 && b.distance === 240));
    check('Bảng thuộc tính hiện thẻ hành vi mới', await js(`document.querySelector('#design-inspector').textContent.includes('Tuần tra qua lại')`));

    // Phím tắt: Ctrl+D nhân bản, Delete xoá.
    await js(`document.querySelector('.design-canvas').focus()`);
    key('D', ['control']);
    await sleep(600);
    check('Ctrl+D nhân bản vật thể', entitiesOnDisk().length === start + 2, String(entitiesOnDisk().length));
    key('Delete');
    await sleep(600);
    check('Phím Delete xoá vật thể', entitiesOnDisk().length === start + 1, String(entitiesOnDisk().length));
    await shot('03-designer-edit');

    // ================= Vẽ nhân vật =================
    await js(`[...document.querySelectorAll('#design-palette button')].find((b) => b.textContent.includes('Vẽ nhân vật')).click()`);
    await waitFor(() => js(`!!document.querySelector('#sprite-dialog[open] .pixel-canvas')`), 5000, 'mở trình vẽ');
    await sleep(500);
    await js(`[...document.querySelectorAll('#sprite-dialog button')].find((b) => b.textContent === 'Dùng mẫu').click()`);
    await sleep(200);
    const px = await rectOf('#sprite-dialog .pixel-canvas');
    await dragMouse({ x: px.x + px.w * 0.1, y: px.y + px.h * 0.97 }, { x: px.x + px.w * 0.9, y: px.y + px.h * 0.97 }, 10);
    await js(`[...document.querySelectorAll('#sprite-dialog button')].find((b) => b.textContent.includes('Thêm khung')).click()`);
    await js(`(() => { const n = document.querySelector('#sprite-dialog input[type=text]'); n.value = 'Hiệp sĩ'; })()`);
    await shot('04-sprite-editor');
    await js(`document.querySelector('#sprite-save').click()`);
    await waitFor(() => js(`!document.querySelector('#sprite-dialog').open`), 5000, 'lưu nhân vật');
    await sleep(900);
    const spritePng = path.join(projectDir, 'assets', 'sprites', 'hiep-si.png');
    check('Lưu nhân vật thành ảnh PNG', fs.existsSync(spritePng) && fs.readFileSync(spritePng).subarray(1, 4).toString() === 'PNG');
    const spriteMeta = JSON.parse(fs.readFileSync(path.join(projectDir, 'assets', 'sprites', 'hiep-si.sprite.json'), 'utf8'));
    check('Nhân vật có 3 khung hoạt ảnh, nét vẽ tay được lưu', spriteMeta.frames.length === 3 && spriteMeta.width === 32 && spriteMeta.frames[0].slice(31 * 32).some(Boolean));
    const knight = findOnDisk((e) => e.name === 'Hiệp sĩ');
    check('Nhân vật vừa vẽ được đặt vào màn chơi', knight?.look.kind === 'sprite' && knight.look.frames === 3);
    check('Nhân vật hiện trong kho', await js(`[...document.querySelectorAll('#design-palette .tile.asset')].some((t) => t.textContent.includes('Hiệp sĩ'))`));

    // Gán nhân vật vừa vẽ cho người chơi.
    await js(`document.querySelector('#design-palette li[data-entity="e-player"]').click()`);
    await sleep(300);
    await js(`(() => { const s = [...document.querySelectorAll('#design-inspector select')].find((x) => [...x.options].some((o) => o.value === 'sprite')); s.value = 'sprite'; s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
    await sleep(600);
    const player = findOnDisk((e) => e.id === 'e-player');
    check('Đổi hình người chơi sang nhân vật tự vẽ', player.look.kind === 'sprite' && player.look.asset === 'assets/sprites/hiep-si.png');
    await shot('05-designer-sprite');

    // ================= Nhập nhân vật từ spritesheet (như tải từ OpenGameArt / Kaggle) =================
    const fixtures = path.join(outDir, 'fixtures');
    fs.mkdirSync(fixtures, { recursive: true });
    const frameFiles = ['walk_1.png', 'walk_2.png', 'walk_10.png', 'walk_3.png'].map((n) => path.join(fixtures, n));
    frameFiles.forEach((f) => makePng(f, 1, 1, 16, 24));
    const realOpenDialog = dialog.showOpenDialog;
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: frameFiles }); // giả lập người dùng chọn 4 ảnh khung rời
    await js(`document.querySelector('#design-palette li[data-entity="e-player"]').click()`);
    await js(`document.querySelector('.design-canvas').focus()`);
    key('Escape');
    await sleep(200);
    await js(`[...document.querySelectorAll('#design-palette button')].find((b) => b.textContent.includes('spritesheet')).click()`);
    await waitFor(() => js(`!!document.querySelector('#sheet-dialog[open] .sheet-canvas')`), 8000, 'mở trình nhập spritesheet');
    await sleep(500);
    check('Ghép 4 ảnh khung rời, nhận đúng kích thước khung', (await js(`document.querySelector('#sheet-dialog').textContent`)).includes('16 × 24 px · dùng khung 1–4 / 4'));
    await js(`(() => {
      const d = document.querySelector('#sheet-dialog');
      const lic = d.querySelector('select'); lic.value = 'CC-BY-4.0'; lic.dispatchEvent(new Event('change'));
      const [author] = [...d.querySelectorAll('input[type=text]')].filter((i) => i.placeholder === 'Tên tác giả');
      author.value = 'Tester OGA';
    })()`);
    await shot('05b-sheet-import');
    await js(`document.querySelector('#sheet-save').click()`);
    await waitFor(() => js(`!document.querySelector('#sheet-dialog').open`), 5000, 'lưu spritesheet');
    await sleep(900);
    const walkPng = path.join(projectDir, 'assets', 'sprites', 'walk.png');
    const walkSize = fs.existsSync(walkPng) ? nativeImage.createFromPath(walkPng).getSize() : null;
    check('Ảnh ghép thành dải 4 khung', walkSize?.width === 64 && walkSize?.height === 24, JSON.stringify(walkSize));
    check('Xoá các bản sao ảnh khung rời sau khi ghép', !fs.existsSync(path.join(projectDir, 'assets', 'walk_1.png')));
    const walkEntity = findOnDisk((e) => e.look?.asset === 'assets/sprites/walk.png');
    check('Nhân vật nhập vào được đặt vào màn chơi', walkEntity?.look.frames === 4 && walkEntity.look.frameWidth === 16);

    const sheetFile = path.join(fixtures, 'hero_sheet.png');
    makePng(sheetFile, 3, 2, 32, 32);
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [sheetFile] });
    await js(`[...document.querySelectorAll('#design-palette button')].find((b) => b.textContent.includes('spritesheet')).click()`);
    await waitFor(() => js(`!!document.querySelector('#sheet-dialog[open] .sheet-canvas')`), 8000, 'mở trình nhập spritesheet');
    await sleep(500);
    check('Tự đoán lưới 3 × 2 khung 32 px', (await js(`document.querySelector('#sheet-dialog').textContent`)).includes('32 × 32 px · dùng khung 1–3 / 6'));
    const sc = await rectOf('#sheet-dialog .sheet-canvas');
    await click(sc.x + sc.w * 0.5, sc.y + sc.h * 0.75); // chọn hàng thứ 2
    await sleep(200);
    await js(`document.querySelector('#sheet-save').click()`);
    await waitFor(() => js(`!document.querySelector('#sheet-dialog').open`), 5000, 'lưu spritesheet');
    await sleep(800);
    const heroMeta = JSON.parse(fs.readFileSync(path.join(projectDir, 'assets', 'hero_sheet.sheet.json'), 'utf8'));
    check('Bấm vào hàng 2 để dùng làm hoạt ảnh', heroMeta.startFrame === 3 && heroMeta.frames === 3 && heroMeta.columns === 3, JSON.stringify(heroMeta));
    dialog.showOpenDialog = realOpenDialog;

    // ================= Thư viện tài nguyên (bộ tải từ Kaggle) =================
    const libSet = path.join(outDir, 'library', 'kaggle', 'tester__pixel-chars');
    for (let d = 0; d < 4; d++) {
      fs.mkdirSync(path.join(libSet, 'data', String(d)), { recursive: true });
      for (const n of [1, 2, 3]) makePng(path.join(libSet, 'data', String(d), `${n}.png`), 1, 1, 32, 32);
    }
    fs.writeFileSync(path.join(libSet, 'source.json'), JSON.stringify({ ref: 'tester/pixel-chars', title: 'Bộ thử 4 hướng', author: 'Lib Author', license: 'CC BY-SA 3.0', licenseClass: 'sa', url: 'https://www.kaggle.com/datasets/tester/pixel-chars', layout: 'dir4', images: 12 }));
    await js(`[...document.querySelectorAll('#design-palette button')].find((b) => b.textContent.includes('Thư viện')).click()`);
    await waitFor(() => js(`document.querySelectorAll('#library-dialog[open] .lib-tile').length === 3`), 8000, 'thư viện hiện 3 nhân vật');
    await waitFor(() => js(`[...document.querySelectorAll('#library-dialog .lib-tile img')].every((i) => i.complete && i.naturalWidth === 32)`), 8000, 'ảnh xem trước của thư viện');
    check('Thư viện hiện nhân vật 4 hướng kèm ảnh xem trước', true);
    await shot('05c-library');
    await js(`document.querySelectorAll('#library-dialog .lib-tile')[1].click()`);
    await js(`document.querySelector('#lib-add').click()`);
    await waitFor(() => js(`!document.querySelector('#library-dialog').open`), 8000, 'thêm nhân vật từ thư viện');
    await sleep(900);
    const libChar = findOnDisk((e) => e.look?.directions);
    check('Thêm nhân vật 4 hướng từ thư viện vào màn', libChar && libChar.look.directions.down === 2 && libChar.look.startFrame === 2, JSON.stringify(libChar?.look));
    check('Ghép 4 hướng thành một dải ảnh', libChar && nativeImage.createFromPath(path.join(projectDir, libChar.look.asset)).getSize().width === 128);
    check('Ghi công tác giả của bộ thư viện', JSON.parse(fs.readFileSync(path.join(projectDir, libChar.look.asset.replace(/\.png$/, '.sheet.json')), 'utf8')).credit.author === 'Lib Author');

    // ================= Chơi thử =================
    await setTab('play');
    await waitFor(() => gameFrame() && inGame(`!!(window.TG_DEBUG && TG_DEBUG.scene && TG_DEBUG.scene.entities && TG_DEBUG.scene.entities.length)`), 15_000, 'game chạy');
    await sleep(1500);
    let errors = await consoleErrors();
    check('Game chạy từ dữ liệu thiết kế, không lỗi', errors.length === 0, errors.join(' | '));
    const runtimeCount = await inGame(`TG_DEBUG.scene.entities.length`);
    const designCount = entitiesOnDisk().filter((e) => !e.template).length;
    check('Mọi vật thể trong thiết kế đều có trong game', runtimeCount === designCount, `${runtimeCount}/${designCount}`);
    check('Nhân vật tự vẽ hiển thị trong game', await inGame(`TG_DEBUG.scene.entities.find((e) => e.tg.def.id === 'e-player').texture.key === 'assets/sprites/hiep-si.png'`));
    const x0 = await inGame(`TG_DEBUG.scene.entities.find((e) => e.tg.def.id === 'e-player').x`);
    const fr = await rectOf('#game-frame');
    // Cửa sổ kiểm thử chạy ẩn nên phím thật không vào được khung game (cửa sổ thật thì có);
    // phát sự kiện phím ngay trong trang game để kiểm tra hành vi.
    const press = (type) => inGame(`window.dispatchEvent(new KeyboardEvent('${type}', { key: 'ArrowRight', code: 'ArrowRight', keyCode: 39, which: 39, bubbles: true })); true`);
    await press('keydown');
    await sleep(700);
    const animating = await inGame(`TG_DEBUG.scene.entities.find((e) => e.tg.def.id === 'e-player').anims.isPlaying`);
    await press('keyup');
    const x1 = await inGame(`TG_DEBUG.scene.entities.find((e) => e.tg.def.id === 'e-player').x`);
    check('Hành vi "Đi & nhảy": bấm → người chơi chạy sang phải', x1 > x0 + 50, `${x0} -> ${x1}`);
    check('Hoạt ảnh nhân vật chạy khi di chuyển', animating === true);
    check('Hành vi "Tuần tra": kẻ địch tự di chuyển', await inGame(`Math.abs(TG_DEBUG.scene.entities.find((e) => e.tg.def.id === 'e-enemy1').x - 1650) > 5`));
    check('Game vẽ hình', (await colorCount('#game-frame')) > 8);
    await shot('06-play');

    // ================= Trợ lý AI (máy chủ chuẩn OpenAI) =================
    await js(`document.querySelector('#btn-ai').click()`);
    await js(`(async () => {
      await window.tg.settings.patchProvider('custom', { baseURL: ${JSON.stringify(process.env.TG_MOCK_OPENAI)}, model: 'mock-model' });
      await window.tg.settings.setActive('custom');
    })()`);
    await js(`document.querySelector('#btn-settings').click()`);
    await waitFor(() => js(`document.querySelector('#settings-dialog').open`), 5000, 'mở cài đặt');
    await js(`document.querySelector('#settings-body [data-provider="custom"] .btn.small').click()`);
    const testResult = await waitFor(() => js(`(() => { const r = [...document.querySelectorAll('#settings-body .result')].find((e) => /^[✓✕]/.test(e.textContent)); return r && r.textContent; })()`), 10_000, 'kiểm tra kết nối');
    check('Nút "Kiểm tra kết nối" tải được model', testResult.includes('2 model'), testResult);
    await shot('07-settings');
    await js(`document.querySelector('#settings-dialog').close()`);
    await setTab('design');
    await js(`document.querySelector('#design-palette li[data-entity="e-enemy1"]').click()`);
    let turn = await sendChat('Giảm trọng lực đi', 'MOCK_DONE_OPENAI');
    check('Lượt chat không lỗi', turn.errors.length === 0, turn.errors.join(' | '));
    check('AI sửa được màn chơi (game.json)', readGame(projectDir).scenes[0].gravity === 900);
    let reqs = (await mockLog()).filter((r) => r.server === 'openai' && r.path === '/v1/chat/completions');
    check('AI nhận lời dặn về trình thiết kế + danh sách hành vi', reqs[0]?.body.messages[0].content.includes('"platformer"') && reqs[0]?.body.messages[0].content.includes('game.json'));
    check('AI biết người dùng đang chọn vật thể nào', reqs[0]?.body.messages[1].content.includes('Selected entity: "Kẻ địch"'));
    const runOut = reqs[2]?.body.messages.findLast((m) => m.role === 'tool')?.content ?? '';
    check('run_game báo game chạy không lỗi', runOut.includes('The console is empty'), runOut);
    await setTab('design');
    await js(`document.querySelector('.design-canvas').focus()`);
    key('Escape');
    await sleep(400);
    check('Trình thiết kế tải lại thay đổi của AI', await js(`(() => { const f = [...document.querySelectorAll('#design-inspector .field')].find((x) => x.textContent.startsWith('Trọng lực')); return f && f.querySelector('input').value === '900'; })()`));
    await js(`document.querySelector('#btn-undo').click()`);
    await sleep(700);
    check('Hoàn tác được thay đổi của AI', readGame(projectDir).scenes[0].gravity === 1100);
    await js(`document.querySelector('#btn-redo').click()`);
    await sleep(500);
    await shot('08-chat');

    // ================= Trợ lý AI (Claude qua SDK Anthropic) =================
    await js(`(async () => {
      await window.tg.settings.setKey('anthropic', 'sk-ant-test-key');
      await window.tg.settings.patchProvider('anthropic', { model: 'claude-opus-5-5' });
      await window.tg.settings.setActive('anthropic');
    })()`);
    const pub = await js(`window.tg.settings.get()`);
    check('Giao diện không nhận được API key thật', !JSON.stringify(pub).includes('sk-ant-test-key'));
    await js(`document.querySelector('#btn-settings').click()`);
    await sleep(300);
    await js(`document.querySelector('#settings-dialog').close()`);
    turn = await sendChat('Thêm code chạy mỗi khung hình', 'MOCK_DONE_ANTHROPIC');
    check('Lượt chat Claude không lỗi', turn.errors.length === 0, turn.errors.join(' | '));
    const scripts = fs.readFileSync(path.join(projectDir, 'src', 'scripts.js'), 'utf8');
    check('Claude sửa src/scripts.js, giữ nguyên ký tự $&', scripts.includes("'MOCK_SCRIPT $& ok'"));
    reqs = (await mockLog()).filter((r) => r.server === 'anthropic' && r.path === '/v1/messages');
    check('Gửi fallbacks:"default", bị từ chối thì tự thử lại không có nó', reqs[0]?.body.fallbacks === 'default' && reqs.length === 3 && !reqs[1].body.fallbacks, String(reqs.length));
    const first = reqs[1]?.body ?? {};
    check('Bật adaptive thinking, effort, cache, eager streaming', first.thinking?.type === 'adaptive' && first.output_config?.effort === 'medium' && first.cache_control?.type === 'ephemeral' && first.tools?.every((t) => t.eager_input_streaming));
    const echoed = reqs[2]?.body.messages?.findLast((m) => m.role === 'assistant')?.content ?? [];
    check('Thinking block được gửi lại nguyên vẹn (kèm signature)', echoed[0]?.type === 'thinking' && echoed[0]?.signature === 'SIG_MOCK_123');
    await setTab('play');
    await waitFor(() => gameFrame()?.executeJavaScript(`!!(window.TG_DEBUG && TG_DEBUG.state.data.mock)`), 10_000, 'script chạy trong game');
    check('Hook onUpdate do AI viết chạy trong game', (await inGame(`TG_DEBUG.state.data.mock`)) === 'MOCK_SCRIPT $& ok');
    errors = await consoleErrors();
    check('Game vẫn chạy không lỗi sau khi AI sửa', errors.length === 0, errors.join(' | '));

    // ================= Tab Code =================
    await setTab('code');
    await waitFor(() => js(`document.querySelector('#editor-path').textContent === 'src/scripts.js'`), 8000, 'mở scripts.js');
    check('Tab Code mở src/scripts.js', await js(`document.querySelector('.cm-content').textContent.includes('MOCK_SCRIPT')`));
    check('Danh sách file không hiện lib/', await js(`![...document.querySelectorAll('#file-list li')].some((li) => li.title.startsWith('lib/'))`));
    await shot('09-code');

    // ================= Xuất game =================
    const { exportHtml5, exportDesktop } = await import('../src/main/exporter.js');
    const exportDir = path.join(outDir, 'exports');
    const zipResult = await exportHtml5(projectId, exportDir, { asZip: true });
    const entries = Object.keys(unzipSync(fs.readFileSync(zipResult.path)));
    check('Xuất HTML5 .zip có game.json, runtime, nhân vật', ['index.html', 'game.json', 'lib/tg/tg2d.js', 'lib/tg/catalog.js', 'lib/phaser.min.js', 'assets/sprites/hiep-si.png'].every((e) => entries.includes(e)));
    check('Bản xuất không chứa dữ liệu riêng của app', !entries.some((e) => e.startsWith('.tgstudio') || e === 'project.json'));
    const creditsText = entries.includes('CREDITS.txt') ? Buffer.from(unzipSync(fs.readFileSync(zipResult.path))['CREDITS.txt']).toString() : '';
    check('Bản xuất có CREDITS.txt ghi tên tác giả (spritesheet + thư viện)', creditsText.includes('Tester OGA') && creditsText.includes('Lib Author'), creditsText);
    const folder = await exportHtml5(projectId, exportDir, { asZip: false });
    const again = await exportHtml5(projectId, exportDir, { asZip: false });
    check('Xuất thư mục, lần 2 không ghi đè lần 1', fs.existsSync(path.join(folder.path, 'index.html')) && again.path !== folder.path);
    const desktop = await exportDesktop(projectId, exportDir);
    check('Xuất ứng dụng máy tính', fs.existsSync(desktop.executable) && fs.existsSync(path.join(desktop.path, 'resources', 'app', 'game', 'game.json')));
    const smoke = await new Promise((resolve) => {
      const env = { ...process.env, TG_PLAYER_SMOKE_TEST: '1' };
      delete env.ELECTRON_RUN_AS_NODE;
      delete env.TG_SELFTEST;
      const child = spawn(desktop.executable, [], { env, stdio: ['ignore', 'pipe', 'ignore'] });
      let out = '';
      child.stdout.on('data', (d) => (out += d));
      const timer = setTimeout(() => child.kill('SIGKILL'), 30_000);
      child.on('exit', (exitCode) => {
        clearTimeout(timer);
        resolve({ exitCode, line: out.split('\n').find((l) => l.startsWith('PLAYER_SMOKE')) ?? out.slice(-300) });
      });
    });
    check('Game đã xuất chạy được như ứng dụng độc lập', smoke.exitCode === 0, JSON.stringify(smoke));

    // ================= Bảo mật =================
    const projects = await import('../src/main/projects.js');
    const rejects = async (fn) => fn().then(() => false, () => true);
    check('Chặn đường dẫn ra ngoài dự án', await rejects(() => projects.writeText(projectId, '../evil.js', 'x')));
    check('Chặn ghi vào lib/', await rejects(() => projects.writeText(projectId, 'lib/tg/tg2d.js', 'x')));
    check('Chặn ghi ảnh không phải PNG', await rejects(() => projects.writeImage(projectId, 'assets/x.png', Buffer.from('not a png').toString('base64'))));
    check('Chặn đọc .tgstudio/', await rejects(() => projects.readText(projectId, '.tgstudio/chat.json')));
    const status = await new Promise((resolve) => {
      http.get({ host: '127.0.0.1', port: preview.port, path: '/', headers: { Host: 'evil.example.com' } }, (res) => resolve(res.statusCode)).on('error', () => resolve(0));
    });
    check('Máy chủ xem thử chặn Host lạ (DNS rebinding)', status === 403, String(status));
    await setTab('play');
    await waitFor(() => gameFrame(), 5000, 'khung game');
    check('Code của game không chạm được vào API của app', (await inGame(`typeof window.tg`)) === 'undefined');

    // ================= Game 3D =================
    await js(`document.querySelector('#back').click()`);
    await waitFor(() => js(`!document.querySelector('#home').hidden`), 5000, 'về màn hình chính');
    await js(`(() => {
      document.querySelector('#new-type [data-type="3d"]').click();
      document.querySelector('#new-name').value = 'Thử nghiệm 3D';
      document.querySelector('#new-form').requestSubmit();
    })()`);
    await waitFor(() => js(`!document.querySelector('#editor').hidden && document.querySelector('#proj-name').textContent === 'Thử nghiệm 3D' && !document.querySelector('#tab-design').hidden && !!document.querySelector('.design-canvas')`), 15_000, 'mở trình thiết kế 3D');
    await sleep(1500);
    const project3d = (await js(`window.tg.projects.list()`)).find((p) => p.type === '3d');
    const dir3d = path.join(outDir, 'projects', project3d.id);
    check('Game 3D mở vào trình thiết kế 3D', project3d.mode === 'visual' && (await js(`!document.querySelector('#design-mode-3d').hidden`)));
    check('Kho vật thể có mẫu 3D', (await js(`document.querySelectorAll('#design-palette .tile[data-preset$="-3d"]').length`)) >= 10);
    check('Khung 3D vẽ thế giới mẫu', (await colorCount('#design-viewport')) > 20);
    const count3d = readGame(dir3d).scenes[0].entities.length;
    const gemTile = await rectOf('#design-palette .tile[data-preset="gem-3d"]');
    const vp3 = await rectOf('#design-viewport');
    await dragMouse({ x: gemTile.cx, y: gemTile.cy }, { x: vp3.x + vp3.w * 0.7, y: vp3.y + vp3.h * 0.75 }, 12);
    await sleep(700);
    const added3d = readGame(dir3d).scenes[0].entities;
    const newGem = added3d.find((e) => e.name === 'Ngọc');
    check('Kéo thả vật thể vào thế giới 3D', added3d.length === count3d + 1 && newGem && newGem.y >= 0.39, JSON.stringify(newGem && { x: newGem.x, y: newGem.y, z: newGem.z }));
    check('Bảng thuộc tính 3D có toạ độ Z và xoay 3 trục', await js(`['Z', 'Sâu', 'Xoay Y°'].every((t) => [...document.querySelectorAll('#design-inspector .field-label')].some((l) => l.textContent === t))`));
    await shot('10-designer-3d');
    await setTab('play');
    await waitFor(() => gameFrame() && inGame(`!!(window.TG_DEBUG && TG_DEBUG.scene && TG_DEBUG.scene.entities.length)`), 15_000, 'game 3D chạy');
    await sleep(1500);
    errors = await consoleErrors();
    check('Game 3D chạy từ dữ liệu thiết kế, không lỗi', errors.length === 0, errors.join(' | '));
    check('Mọi vật thể 3D đều có trong game', (await inGame(`TG_DEBUG.scene.entities.length`)) === readGame(dir3d).scenes[0].entities.filter((e) => !e.template).length);
    const z0 = await inGame(`TG_DEBUG.scene.entities.find((e) => e.tg.def.id === 'e-player').position.z`);
    await inGame(`window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', key: 'w', bubbles: true })); true`);
    await sleep(600);
    await inGame(`window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW', key: 'w', bubbles: true })); true`);
    const z1 = await inGame(`TG_DEBUG.scene.entities.find((e) => e.tg.def.id === 'e-player').position.z`);
    check('Nhân vật 3D đi tới khi bấm W', z1 < z0 - 1, `${z0} -> ${z1}`);
    check('Nhân vật 3D đứng trên mặt đất (vật lý)', Math.abs((await inGame(`TG_DEBUG.scene.entities.find((e) => e.tg.def.id === 'e-player').position.y`)) - 0.8) < 0.15);
    check('Game 3D vẽ hình', (await colorCount('#game-frame')) > 20);
    await shot('11-play-3d');

    // ================= Chuyển game bản cũ sang trình thiết kế =================
    const projectsMod = await import('../src/main/projects.js');
    const old = await projectsMod.createProject({ name: 'Game bản cũ', type: '2d' });
    const oldDir = path.join(outDir, 'projects', old.id);
    for (const f of ['game.json', 'src/scripts.js']) fs.rmSync(path.join(oldDir, f));
    fs.writeFileSync(path.join(oldDir, 'src', 'main.js'), '// code cũ');
    const oldMeta = JSON.parse(fs.readFileSync(path.join(oldDir, 'project.json'), 'utf8'));
    delete oldMeta.mode;
    oldMeta.format = 1;
    fs.writeFileSync(path.join(oldDir, 'project.json'), JSON.stringify(oldMeta));
    await js(`document.querySelector('#back').click()`);
    await waitFor(() => js(`!!document.querySelector('.project')`), 5000, 'danh sách dự án');
    await waitFor(() => js(`[...document.querySelectorAll('.project')].some((p) => p.textContent.includes('Game bản cũ') && p.textContent.includes('bản cũ'))`), 5000, 'nhãn bản cũ');
    await js(`[...document.querySelectorAll('.project')].find((p) => p.textContent.includes('Game bản cũ')).click()`);
    await waitFor(() => js(`!document.querySelector('#design-empty').hidden && !document.querySelector('#tab-design').hidden`), 8000, 'nút chuyển đổi');
    await js(`document.querySelector('#design-upgrade').click()`);
    await waitFor(() => js(`document.querySelector('#design-empty').hidden && !!document.querySelector('#design-palette .tile')`), 10000, 'chuyển đổi xong');
    check('Chuyển game bản cũ sang trình thiết kế, giữ code cũ', fs.existsSync(path.join(oldDir, 'game.json')) && fs.readFileSync(path.join(oldDir, 'old-code', 'src', 'main.js'), 'utf8') === '// code cũ');

    check('Giao diện không có lỗi JavaScript', uiErrors.length === 0, uiErrors.slice(0, 5).join(' | '));
    code = results.every((r) => r.ok) ? 0 : 1;
  } catch (err) {
    check('Kiểm thử chạy hết', false, err.stack || String(err));
    if (uiErrors.length) console.log('[selftest] Lỗi giao diện:', uiErrors.slice(0, 8).join('\n'));
    await shot('zz-failure').catch(() => {});
  }
  const failed = results.filter((r) => !r.ok).length;
  console.log(`[selftest] ${results.length - failed}/${results.length} đạt. Ảnh chụp màn hình: ${outDir}`);
  app.exit(code);
}
