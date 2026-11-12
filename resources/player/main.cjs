// Trình chạy tối giản cho game được TG Studio đóng gói thành ứng dụng máy tính.
// Game nằm trong thư mục game/ bên cạnh file này và được phục vụ qua giao thức riêng game://
const { app, BrowserWindow, Menu, net, protocol } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const gameRoot = path.join(__dirname, 'game');
// Chỉ dùng cho kiểm thử tự động của TG Studio: chạy ẩn, kiểm tra game có vẽ canvas rồi thoát.
const smokeTest = process.env.TG_PLAYER_SMOKE_TEST === '1';

protocol.registerSchemesAsPrivileged([
  { scheme: 'game', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } },
]);
app.commandLine.appendSwitch('force_high_performance_gpu');

app.whenReady().then(() => {
  protocol.handle('game', (request) => {
    let pathname;
    try {
      pathname = decodeURIComponent(new URL(request.url).pathname);
    } catch {
      return new Response('Bad request', { status: 400 });
    }
    if (pathname.endsWith('/')) pathname += 'index.html';
    const file = path.join(gameRoot, pathname);
    if (!file.startsWith(gameRoot + path.sep)) return new Response('Forbidden', { status: 403 });
    return net.fetch(pathToFileURL(file).toString());
  });

  Menu.setApplicationMenu(null);
  const win = new BrowserWindow({
    width: 1280,
    height: 720,
    title: app.getName(),
    backgroundColor: '#000000',
    autoHideMenuBar: true,
    show: !smokeTest,
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, offscreen: smokeTest },
  });
  if (smokeTest) {
    const errors = [];
    win.webContents.on('console-message', (event) => {
      if (event.level === 'error') errors.push(event.message);
    });
    win.webContents.once('did-finish-load', () => {
      setTimeout(async () => {
        const hasCanvas = await win.webContents.executeJavaScript("!!document.querySelector('canvas')").catch(() => false);
        console.log(`PLAYER_SMOKE ${JSON.stringify({ hasCanvas, errors })}`);
        app.exit(hasCanvas && errors.length === 0 ? 0 : 1);
      }, 2500);
    });
  }
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith('game://')) event.preventDefault();
  });
  win.webContents.on('before-input-event', (event, input) => {
    if (input.type === 'keyDown' && input.key === 'F11') {
      win.setFullScreen(!win.isFullScreen());
      event.preventDefault();
    }
  });
  win.loadURL('game://app/index.html');
});

app.on('window-all-closed', () => app.quit());
