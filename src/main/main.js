// Tiến trình chính của TG Studio: cửa sổ, bảo mật, và các kênh IPC nối giao diện với phần lõi.
import { app, BrowserWindow, Menu, dialog, ipcMain, net, protocol, session, shell } from 'electron';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { listModels, runTurn, transcriptForUi } from './ai/agent.js';
import { exportDesktop, exportHtml5 } from './exporter.js';
import * as kaggle from './kaggle.js';
import { RENDERER_DIR, buildsRoot, libraryRoot, projectsRoot, resourcePath } from './paths.js';
import { PreviewServer } from './preview-server.js';
import * as projects from './projects.js';
import * as settings from './settings.js';
import { isInside } from './util.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const APP_ORIGIN = 'app://studio';
// Kiểm thử tự động (scripts/selftest.mjs) chỉ chạy được với bản phát triển, không bao giờ trong bản đóng gói.
const selftestScript = !app.isPackaged && process.env.TG_SELFTEST ? process.env.TG_SELFTEST : null;
// Kiểm thử không được bật hộp thoại mở khoá kho mật khẩu của hệ điều hành.
if (selftestScript) app.commandLine.appendSwitch('password-store', 'basic');

// Giao diện được phục vụ qua app://studio thay vì file:// để có origin riêng và CSP chặt.
protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } },
]);
// Máy có 2 card đồ hoạ: ưu tiên card rời cho WebGL (có tác dụng trên Windows/macOS).
app.commandLine.appendSwitch('force_high_performance_gpu');
if (process.env.TG_STUDIO_DATA) app.setPath('userData', path.join(process.env.TG_STUDIO_DATA, 'userData'));

let win = null;
let preview = null;
let activeRun = null; // { controller, projectId } khi AI đang làm việc
let previewSeq = 0;
const pendingPreviewRuns = new Map();
const exportedPaths = new Set();

function handle(channel, fn) {
  ipcMain.handle(channel, async (event, ...args) => {
    // Chỉ khung chính của giao diện mới được gọi; khung xem thử game (origin khác) thì không.
    if (!event.senderFrame?.url.startsWith(`${APP_ORIGIN}/`)) return { ok: false, error: 'Forbidden' };
    try {
      return { ok: true, data: await fn(...args) };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  });
}

function sendToUi(channel, payload) {
  if (win && !win.isDestroyed()) win.webContents.send(channel, payload);
}

/** Tải lại khung xem thử và thu console trong `waitMs`; trả về văn bản cho AI đọc. */
function runPreview(waitMs) {
  return new Promise((resolve) => {
    if (!win || win.isDestroyed()) return resolve('The preview is not available right now.');
    const reqId = ++previewSeq;
    const timer = setTimeout(() => {
      pendingPreviewRuns.delete(reqId);
      resolve('The preview did not respond in time.');
    }, waitMs + 15_000);
    pendingPreviewRuns.set(reqId, (result) => {
      clearTimeout(timer);
      const lines = [result.loaded ? 'The preview reloaded.' : 'The page did not finish loading within the time limit.'];
      const missing = preview.takeMissing();
      if (missing.length) lines.push(`Files that failed to load (404): ${missing.join(', ')}`);
      const logs = Array.isArray(result.logs) ? result.logs : [];
      if (logs.length) {
        lines.push('Console output:');
        for (const entry of logs.slice(0, 60)) lines.push(`[${entry.level}] ${entry.text}`);
        if (logs.length > 60) lines.push(`... and ${logs.length - 60} more lines`);
      } else {
        lines.push('The console is empty: no errors or warnings.');
      }
      resolve(lines.join('\n').slice(0, 8000));
    });
    preview.takeMissing();
    sendToUi('preview:run', { reqId, waitMs });
  });
}

function registerIpc() {
  handle('app:info', () => ({
    version: app.getVersion(),
    platform: process.platform,
    arch: process.arch,
    projectsDir: projectsRoot(),
    electron: process.versions.electron,
    chrome: process.versions.chrome,
  }));
  handle('app:open-external', async (url) => {
    if (typeof url !== 'string' || !url.startsWith('https://')) throw new Error('Chỉ mở được liên kết https');
    await shell.openExternal(url);
  });

  handle('projects:list', () => projects.listProjects());
  handle('projects:create', (options) => projects.createProject(options ?? {}));
  handle('projects:trash', async (id) => {
    const meta = await projects.readMeta(id);
    const { response } = await dialog.showMessageBox(win, {
      type: 'warning',
      buttons: ['Huỷ', 'Chuyển vào thùng rác'],
      defaultId: 0,
      cancelId: 0,
      message: `Xoá game "${meta.name}"?`,
      detail: 'Thư mục dự án sẽ được chuyển vào thùng rác của máy; bạn có thể khôi phục từ đó.',
    });
    if (response !== 1) return { trashed: false };
    await projects.trashProject(id);
    return { trashed: true };
  });
  handle('projects:open', async (id) => {
    const meta = await projects.readMeta(id);
    preview.setRoot(projects.projectDir(id));
    return {
      meta,
      previewUrl: `${preview.origin}/`,
      transcript: transcriptForUi(await projects.loadChat(id)),
      busy: activeRun?.projectId === id,
    };
  });
  handle('projects:close', () => {
    activeRun?.controller.abort();
    preview.setRoot(null);
  });
  handle('projects:upgrade', (id) => {
    if (activeRun?.projectId === id) throw new Error('Hãy đợi Trợ lý AI làm xong.');
    return projects.upgradeProject(id);
  });
  handle('projects:reveal', async (id) => {
    await shell.openPath(projects.projectDir(id));
  });

  handle('files:list', (id) => projects.listFiles(id));
  handle('files:read', (id, rel) => projects.readText(id, rel));
  handle('files:write', (id, rel, content) => projects.writeText(id, rel, content));
  handle('files:write-image', (id, rel, base64) => projects.writeImage(id, rel, base64));
  handle('files:delete', (id, rel) => projects.removeFile(id, rel));
  handle('files:import', async (id) => {
    const picked = await dialog.showOpenDialog(win, {
      title: 'Chọn ảnh, âm thanh hoặc model 3D để đưa vào game',
      properties: ['openFile', 'multiSelections'],
      filters: [
        { name: 'Tài nguyên game', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg', 'mp3', 'ogg', 'wav', 'm4a', 'glb', 'gltf', 'obj', 'fbx', 'json', 'ttf', 'otf', 'woff2', 'hdr'] },
        { name: 'Tất cả', extensions: ['*'] },
      ],
    });
    return picked.canceled ? [] : projects.importAssets(id, picked.filePaths);
  });

  handle('chat:send', async (id, text, recentErrors, context) => {
    if (activeRun) throw new Error('AI đang làm việc. Hãy đợi xong hoặc bấm Dừng.');
    const clean = String(text ?? '').trim();
    if (!clean) throw new Error('Tin nhắn trống');
    await projects.readMeta(id);
    const errors = Array.isArray(recentErrors) ? recentErrors.slice(0, 10).map((e) => String(e).slice(0, 500)) : [];
    const editorContext = typeof context === 'string' ? context.slice(0, 600) : '';

    const controller = new AbortController();
    activeRun = { controller, projectId: id };
    const lastProgress = new Map();
    const emit = (event) => {
      if (event.type === 'tool_progress') {
        // Model có thể bắn hàng trăm mảnh mỗi giây; giao diện chỉ cần cập nhật vài lần.
        const now = Date.now();
        if (now - (lastProgress.get(event.id) ?? 0) < 200) return;
        lastProgress.set(event.id, now);
      }
      sendToUi('chat:event', event);
    };
    runTurn({ projectId: id, text: clean, recentErrors: errors, editorContext, signal: controller.signal, emit, runPreview })
      .then(
        (outcome) => emit({ type: 'done', ...outcome }),
        (err) => {
          emit({ type: 'error', text: err instanceof Error ? err.message : String(err) });
          emit({ type: 'done', filesChanged: false, needsReload: false });
        },
      )
      .finally(() => {
        activeRun = null;
      });
    return { started: true };
  });
  handle('chat:stop', () => {
    activeRun?.controller.abort();
  });
  handle('chat:reset', async (id) => {
    if (activeRun?.projectId === id) throw new Error('Hãy dừng AI trước khi bắt đầu cuộc trò chuyện mới.');
    await projects.clearChat(id);
  });

  handle('preview:run-result', (reqId, result) => {
    const resolve = pendingPreviewRuns.get(reqId);
    pendingPreviewRuns.delete(reqId);
    resolve?.(result ?? {});
  });

  handle('settings:get', () => settings.getPublicSettings());
  handle('settings:set-active', (id) => settings.setActiveProvider(id));
  handle('settings:set-key', (id, key) => settings.setApiKey(id, key));
  handle('settings:patch-provider', (id, patch) => settings.patchProvider(id, patch ?? {}));
  handle('settings:set-effort', (effort) => settings.setEffort(effort));
  handle('settings:list-models', async (id) => listModels(await settings.getProviderRuntime(id)));

  // ---------- Thư viện tài nguyên + Kaggle ----------
  let downloading = null;
  handle('library:list', async () => ({ sets: await kaggle.listLibrary(libraryRoot()), curated: kaggle.CURATED, urlBase: `${preview.origin}/__tglib/kaggle/` }));
  handle('library:items', (id, options) => kaggle.listItems(libraryRoot(), id, options ?? {}));
  handle('library:import', async (projectId, id, rels) => {
    if (!Array.isArray(rels) || !rels.length) throw new Error('Chưa chọn ảnh nào');
    await projects.readMeta(projectId);
    return kaggle.importItems(libraryRoot(), id, rels.map(String), path.join(projects.projectDir(projectId), 'assets'));
  });
  handle('kaggle:search', async (query, page) => kaggle.searchDatasets(query, page, await settings.getKaggleCredentials()));
  handle('kaggle:download', async (ref) => {
    if (downloading) throw new Error('Đang tải một bộ khác, hãy đợi xong.');
    const controller = new AbortController();
    downloading = controller;
    let last = 0;
    try {
      return await kaggle.downloadDataset(libraryRoot(), ref, {
        credentials: await settings.getKaggleCredentials(),
        signal: controller.signal,
        onProgress: (p) => {
          const now = Date.now();
          if (p.phase === 'download' && now - last < 250) return;
          last = now;
          sendToUi('kaggle:progress', { ref, ...p });
        },
      });
    } finally {
      downloading = null;
    }
  });
  handle('kaggle:cancel', () => downloading?.abort());
  handle('settings:set-kaggle', (credentials) => settings.setKaggleCredentials(credentials ?? {}));

  handle('export:run', async (id, kind) => {
    if (!['html5-folder', 'html5-zip', 'desktop'].includes(kind)) throw new Error('Kiểu xuất không hợp lệ');
    await projects.readMeta(id);
    const picked = await dialog.showOpenDialog(win, {
      title: 'Chọn thư mục để lưu bản xuất',
      defaultPath: buildsRoot(),
      properties: ['openDirectory', 'createDirectory'],
    });
    if (picked.canceled || !picked.filePaths[0]) return null;
    const outRoot = picked.filePaths[0];
    const result = kind === 'desktop' ? await exportDesktop(id, outRoot) : await exportHtml5(id, outRoot, { asZip: kind === 'html5-zip' });
    exportedPaths.add(result.path);
    return result;
  });
  handle('export:reveal', (target) => {
    if (!exportedPaths.has(target)) throw new Error('Không tìm thấy bản xuất');
    shell.showItemInFolder(target);
  });
}

function createWindow() {
  win = new BrowserWindow({
    width: 1480,
    height: 920,
    minWidth: 1040,
    minHeight: 640,
    title: 'TG Studio',
    backgroundColor: '#0d1120',
    autoHideMenuBar: true,
    show: !selftestScript,
    webPreferences: {
      preload: path.join(here, 'preload.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      // Khi kiểm thử tự động: vẽ ngoài màn hình để không bật cửa sổ lên máy người dùng.
      offscreen: Boolean(selftestScript),
    },
  });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith(`${APP_ORIGIN}/`)) event.preventDefault();
  });
  win.on('closed', () => {
    win = null;
  });
  win.loadURL(`${APP_ORIGIN}/index.html`);
}

function buildMenu() {
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      ...(process.platform === 'darwin' ? [{ role: 'appMenu' }] : []),
      { label: 'Tệp', submenu: [{ role: 'quit', label: 'Thoát' }] },
      { role: 'editMenu', label: 'Sửa' },
      {
        label: 'Xem',
        submenu: [
          { role: 'reload', label: 'Tải lại giao diện' },
          { role: 'toggleDevTools', label: 'Công cụ lập trình' },
          { type: 'separator' },
          { role: 'resetZoom', label: 'Cỡ chữ gốc' },
          { role: 'zoomIn', label: 'Phóng to' },
          { role: 'zoomOut', label: 'Thu nhỏ' },
          { type: 'separator' },
          { role: 'togglefullscreen', label: 'Toàn màn hình' },
        ],
      },
    ]),
  );
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!win) return;
    if (win.isMinimized()) win.restore();
    win.focus();
  });

  app.whenReady().then(async () => {
    protocol.handle('app', (request) => {
      const url = new URL(request.url);
      if (url.host !== 'studio') return new Response('Not found', { status: 404 });
      let pathname;
      try {
        pathname = decodeURIComponent(url.pathname);
      } catch {
        return new Response('Bad request', { status: 400 });
      }
      // Danh mục hành vi dùng chung với runtime của game được phục vụ từ resources/tg-runtime.
      const [root, rel] = pathname.startsWith('/tg-runtime/')
        ? [resourcePath('tg-runtime'), pathname.slice('/tg-runtime/'.length)]
        : [RENDERER_DIR, pathname === '/' ? 'index.html' : pathname];
      const file = path.join(root, rel);
      if (!isInside(root, file)) return new Response('Forbidden', { status: 403 });
      return net.fetch(pathToFileURL(file).toString());
    });

    // Game trong khung xem thử chỉ được xin khoá chuột và toàn màn hình; mọi quyền khác (camera, vị trí...) bị từ chối.
    session.defaultSession.setPermissionRequestHandler((_wc, permission, callback) => {
      callback(permission === 'pointerLock' || permission === 'fullscreen');
    });

    preview = new PreviewServer(resourcePath('runtime', 'console-hook.js'), libraryRoot());
    await preview.start();
    registerIpc();
    buildMenu();
    createWindow();

    if (selftestScript) {
      const { default: runSelftest } = await import(pathToFileURL(path.resolve(selftestScript)).href);
      runSelftest({ app, win, preview });
    }
  });

  app.on('window-all-closed', () => {
    preview?.stop();
    app.quit();
  });
}
