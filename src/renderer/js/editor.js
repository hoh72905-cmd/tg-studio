// Màn hình làm game: tab Thiết kế (kéo thả), Chơi thử (game + console), Code (file + trình soạn code),
// và bảng Trợ lý AI có thể ẩn / hiện.
import { initChat } from './chat.js';
import { initDesigner } from './design/designer.js';
import { openSettings } from './settings-ui.js';
import { $, api, attempt, formatBytes, h, toast } from './util.js';

const IMAGE_EXT = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'avif', 'bmp']);
const TEXT_EXT = new Set(['js', 'mjs', 'json', 'html', 'htm', 'css', 'svg', 'txt', 'md', 'glsl', 'vert', 'frag', 'wgsl', 'csv', 'xml', 'tmj', 'tsj', 'atlas', 'fnt', 'yaml', 'yml']);
const MAX_CONSOLE_LINES = 300;
const CHAT_KEY = 'tg.chatOpen';
const extOf = (path) => path.split('.').pop().toLowerCase();
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function initEditor({ appInfo, onExit }) {
  let project = null; // { id, name, type, ... }
  let previewUrl = '';
  let visual = false;
  let tab = 'design';

  // =====================================================================
  // Tab
  // =====================================================================
  const panes = { design: $('#tab-design'), play: $('#tab-play'), code: $('#tab-code') };
  const tabButtons = [...document.querySelectorAll('.tabs .tab')];

  async function setTab(name) {
    if (name === tab && !panes[name].hidden) return;
    const previous = tab;
    tab = name;
    for (const [key, pane] of Object.entries(panes)) pane.hidden = key !== name;
    for (const button of tabButtons) button.classList.toggle('active', button.dataset.tab === name);
    $('#btn-undo').hidden = $('#btn-redo').hidden = name !== 'design' || !visual;
    if (previous === 'design') await designer.flush();
    if (name === 'play') reloadPreview();
    else if (name === 'design') {
      frame.src = 'about:blank'; // dừng game khi không xem để đỡ tốn GPU
      await designer.shown();
    } else if (name === 'code') {
      frame.src = 'about:blank';
      await showCode();
    }
  }
  for (const button of tabButtons) button.addEventListener('click', () => setTab(button.dataset.tab));

  // =====================================================================
  // Trợ lý AI: bảng bên phải, có thể ẩn
  // =====================================================================
  const chatPanel = $('#chat-panel');
  const aiButton = $('#btn-ai');
  function setChatOpen(open) {
    chatPanel.hidden = !open;
    aiButton.classList.toggle('active', open);
    try {
      localStorage.setItem(CHAT_KEY, open ? '1' : '0');
    } catch {
      // bỏ qua
    }
  }
  aiButton.addEventListener('click', () => setChatOpen(chatPanel.hidden));
  $('#chat-close').addEventListener('click', () => setChatOpen(false));

  // =====================================================================
  // Trình thiết kế
  // =====================================================================
  async function importAssets() {
    const imported = await attempt(() => api.files.importAssets(project.id));
    if (imported?.length) toast(`Đã thêm ${imported.length} file vào assets/.`);
    return imported ?? [];
  }
  const designer = initDesigner({
    getPreviewUrl: () => previewUrl,
    isActive: () => tab === 'design' && Boolean(project),
    onAskAI: (prefix) => {
      setChatOpen(true);
      chat.setDraft(prefix);
    },
    onImport: importAssets,
  });

  // =====================================================================
  // Chơi thử + console
  // =====================================================================
  const frame = $('#game-frame');
  const consoleLog = $('#console-log');
  const consoleCount = $('#console-count');
  const fixBtn = $('#console-fix');
  let errorCount = 0;
  let recentErrors = []; // lỗi kể từ lần gửi chat gần nhất - đính kèm cho AI
  let capture = null; // mảng thu console khi AI gọi run_game
  let loadWaiter = null;

  function addConsoleLine(level, text) {
    const stick = consoleLog.scrollHeight - consoleLog.scrollTop - consoleLog.clientHeight < 40;
    consoleLog.append(h('div', { class: `line ${level}` }, text));
    while (consoleLog.childElementCount > MAX_CONSOLE_LINES) consoleLog.firstChild.remove();
    if (stick) consoleLog.scrollTop = consoleLog.scrollHeight;
  }
  function setErrorCount(count) {
    errorCount = count;
    consoleCount.textContent = String(count);
    consoleCount.hidden = count === 0;
    fixBtn.hidden = count === 0;
    if (count > 0 && consoleLog.hidden) consoleLog.hidden = false;
  }
  function clearConsole() {
    consoleLog.replaceChildren();
    setErrorCount(0);
  }

  function reloadPreview() {
    if (!project) return;
    clearConsole();
    addConsoleLine('system', `Đã tải game lúc ${new Date().toLocaleTimeString('vi-VN')} - bấm vào game rồi dùng bàn phím để chơi`);
    frame.src = `${previewUrl}?t=${Date.now()}`;
    frame.addEventListener('load', () => frame.focus(), { once: true });
  }

  // Tin nhắn từ console-hook chạy trong trang game. Chỉ nhận từ đúng khung chơi thử.
  window.addEventListener('message', (event) => {
    if (event.source !== frame.contentWindow) return;
    const data = event.data;
    if (!data || data.__tgStudio !== true) return;
    if (data.type === 'loaded') {
      loadWaiter?.(true);
      return;
    }
    if (data.type !== 'console' || typeof data.text !== 'string') return;
    const level = ['log', 'info', 'warn', 'error'].includes(data.level) ? data.level : 'log';
    addConsoleLine(level, data.text);
    capture?.push({ level, text: data.text });
    if (level === 'error') {
      setErrorCount(errorCount + 1);
      if (!recentErrors.includes(data.text)) recentErrors.push(data.text);
      if (recentErrors.length > 10) recentErrors.shift();
    }
  });

  // AI gọi tool run_game: chuyển sang tab Chơi thử, tải lại, thu console rồi trả kết quả.
  api.preview.onRunRequest(async ({ reqId, waitMs }) => {
    if (!project) {
      api.preview.sendRunResult(reqId, { loaded: false, logs: [] });
      return;
    }
    if (tab !== 'play') {
      tab = 'play';
      for (const [key, pane] of Object.entries(panes)) pane.hidden = key !== 'play';
      for (const button of tabButtons) button.classList.toggle('active', button.dataset.tab === 'play');
      $('#btn-undo').hidden = $('#btn-redo').hidden = true;
    }
    const logs = [];
    capture = logs;
    const loaded = await new Promise((resolve) => {
      const timer = setTimeout(() => resolve(false), 8000);
      loadWaiter = (value) => {
        clearTimeout(timer);
        resolve(value);
      };
      reloadPreview();
    });
    loadWaiter = null;
    await sleep(waitMs);
    if (capture === logs) capture = null;
    api.preview.sendRunResult(reqId, { loaded, logs: logs.slice(0, 100) });
  });

  $('#btn-reload').addEventListener('click', reloadPreview);
  $('#console-clear').addEventListener('click', clearConsole);
  $('#console-toggle').addEventListener('click', () => {
    consoleLog.hidden = !consoleLog.hidden;
    if (!consoleLog.hidden) consoleLog.scrollTop = consoleLog.scrollHeight;
  });
  $('#btn-fullscreen').addEventListener('click', () => frame.requestFullscreen().catch(() => toast('Không bật được toàn màn hình', { bad: true })));
  fixBtn.addEventListener('click', () => {
    setChatOpen(true);
    chat.send('Game đang báo lỗi trong console. Hãy tìm nguyên nhân và sửa giúp tôi.');
  });

  // Cho người dùng biết game đang chạy bằng card đồ hoạ nào.
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    const info = gl?.getExtension('WEBGL_debug_renderer_info');
    const renderer = info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : '';
    const match = renderer.match(/^ANGLE \([^,]+,\s*(.+?)(?:,\s*(?:OpenGL|Direct3D|D3D|Vulkan|Metal)[^,]*)?\)$/);
    $('#gpu-label').textContent = gl ? `GPU: ${(match ? match[1] : renderer) || 'không rõ'}` : 'Máy không hỗ trợ WebGL2';
  } catch {
    $('#gpu-label').textContent = '';
  }

  // =====================================================================
  // Tab Code: danh sách file + trình soạn code
  // =====================================================================
  const fileList = $('#file-list');
  const pathLabel = $('#editor-path');
  const saveBtn = $('#editor-save');
  const deleteBtn = $('#editor-delete');
  const staleBanner = $('#editor-stale');
  const editorHost = $('#editor-host');
  const editorPreview = $('#editor-preview');
  const newFileInput = $('#file-new-input');
  let files = [];
  let openPath = null;
  let dirty = false;
  let cm = null; // module CodeMirror, nạp khi mở tab Code lần đầu
  let view = null;
  let refreshTimer = null;

  function setDirty(value) {
    dirty = value;
    pathLabel.classList.toggle('dirty', dirty);
  }

  function renderFiles(flashPath) {
    fileList.replaceChildren(
      ...files.map((file) => {
        const slash = file.path.lastIndexOf('/');
        return h('li', {
          class: `${file.path === openPath ? 'active' : ''}${file.path === flashPath ? ' flash' : ''}`,
          title: `${file.path} (${formatBytes(file.size)})`,
          onclick: () => openFile(file.path),
        }, slash >= 0 && h('span', { class: 'dir' }, file.path.slice(0, slash + 1)), file.path.slice(slash + 1));
      }),
    );
  }
  async function refreshFiles(flashPath) {
    if (!project) return;
    files = (await attempt(() => api.files.list(project.id))) ?? files;
    renderFiles(flashPath);
  }

  async function ensureEditor() {
    if (view) return;
    cm = await import('../vendor/codemirror.js');
    view = new cm.EditorView({ parent: editorHost, state: editorState('', '') });
  }
  function editorState(doc, path) {
    const language = { js: cm.javascript, mjs: cm.javascript, json: cm.json, tmj: cm.json, tsj: cm.json, html: cm.html, htm: cm.html, svg: cm.html, xml: cm.html, css: cm.css }[extOf(path)];
    return cm.EditorState.create({
      doc,
      extensions: [
        cm.basicSetup,
        cm.keymap.of([cm.indentWithTab, { key: 'Mod-s', run: () => (saveFile(), true) }]),
        cm.oneDark,
        language ? language() : [],
        cm.EditorView.updateListener.of((update) => update.docChanged && setDirty(true)),
      ],
    });
  }

  function showEditorFor(kind) {
    editorHost.hidden = kind !== 'text';
    editorPreview.hidden = kind === 'text';
    saveBtn.hidden = kind !== 'text';
    deleteBtn.hidden = kind === 'none';
    staleBanner.hidden = true;
  }

  async function openFile(path, { force = false } = {}) {
    if (!force && dirty && path !== openPath && !confirm('File đang mở có thay đổi chưa lưu. Bỏ các thay đổi đó?')) return;
    await ensureEditor();
    const ext = extOf(path);
    if (TEXT_EXT.has(ext)) {
      const text = await attempt(() => api.files.read(project.id, path));
      if (text === undefined) return;
      openPath = path;
      view.setState(editorState(text, path));
      showEditorFor('text');
    } else {
      openPath = path;
      showEditorFor('binary');
      editorPreview.replaceChildren(
        IMAGE_EXT.has(ext)
          ? h('img', { src: `${previewUrl}${path.split('/').map(encodeURIComponent).join('/')}?t=${Date.now()}`, alt: path })
          : h('div', {}, 'Không xem trước được loại file này.', h('br'), 'Game vẫn dùng được nó bình thường.'),
      );
    }
    setDirty(false);
    pathLabel.textContent = path;
    renderFiles();
  }

  function closeFile() {
    openPath = null;
    setDirty(false);
    pathLabel.textContent = 'Chọn một file để xem';
    showEditorFor('none');
    editorPreview.replaceChildren();
    editorHost.hidden = true;
  }

  async function saveFile() {
    if (!openPath || !view || editorHost.hidden) return;
    const saved = await attempt(() => api.files.write(project.id, openPath, view.state.doc.toString()));
    if (!saved) return;
    setDirty(false);
    staleBanner.hidden = true;
    await refreshFiles();
    toast(`Đã lưu ${openPath}`, { ms: 2000 });
  }

  async function showCode() {
    await ensureEditor();
    await refreshFiles();
    if (openPath) {
      if (!dirty) openFile(openPath, { force: true });
      return;
    }
    const first = files.find((f) => f.path === (visual ? 'src/scripts.js' : 'src/main.js')) ?? files.find((f) => TEXT_EXT.has(extOf(f.path)));
    if (first) openFile(first.path);
    else closeFile();
  }

  saveBtn.addEventListener('click', saveFile);
  $('#editor-reload').addEventListener('click', () => openPath && openFile(openPath, { force: true }));
  deleteBtn.addEventListener('click', async () => {
    if (!openPath || !confirm(`Xoá file "${openPath}"?`)) return;
    const removed = await attempt(() => api.files.remove(project.id, openPath));
    if (!removed) return;
    closeFile();
    await refreshFiles();
  });
  $('#file-new').addEventListener('click', () => {
    newFileInput.hidden = !newFileInput.hidden;
    if (!newFileInput.hidden) newFileInput.focus();
  });
  newFileInput.addEventListener('keydown', async (event) => {
    if (event.key === 'Escape') newFileInput.hidden = true;
    if (event.key !== 'Enter') return;
    const path = newFileInput.value.trim();
    if (!path) return;
    if (files.some((f) => f.path === path)) return toast('File này đã tồn tại.', { bad: true });
    const created = await attempt(() => api.files.write(project.id, path, ''));
    if (!created) return;
    newFileInput.value = '';
    newFileInput.hidden = true;
    await refreshFiles(created.path);
    openFile(created.path);
  });
  $('#file-import').addEventListener('click', async () => {
    const imported = await importAssets();
    if (!imported.length) return;
    await refreshFiles(imported[0]);
    designer.refreshAssets();
  });
  $('#file-reveal').addEventListener('click', () => attempt(() => api.projects.reveal(project.id)));

  /** AI vừa sửa/xoá một file. */
  function onFileChanged(path) {
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(() => tab === 'code' && refreshFiles(path), 150);
    if (path !== openPath || tab !== 'code') return;
    if (dirty) staleBanner.hidden = false;
    else openFile(path, { force: true });
  }

  // =====================================================================
  // Chat
  // =====================================================================
  const chat = initChat({
    getProject: () => project,
    getContext: () => (visual ? designer.describe() : ''),
    takeRecentErrors: () => {
      const errors = recentErrors;
      recentErrors = [];
      return errors;
    },
    beforeSend: async () => {
      await designer.flush();
      designer.lock(true);
    },
    onFileChanged,
    onTurnDone: async (outcome) => {
      designer.lock(false);
      if (outcome.filesChanged) await designer.afterExternalChange();
      // AI đã sửa file nhưng chưa tự chạy thử lại -> tải lại để người dùng thấy kết quả mới nhất.
      if (outcome.needsReload && tab === 'play') reloadPreview();
      if (outcome.filesChanged && tab === 'code') refreshFiles();
      if (outcome.filesChanged && tab === 'design') designer.shown();
      recentErrors = [];
    },
    openSettings,
  });

  // =====================================================================
  // Xuất game
  // =====================================================================
  const exportDialog = $('#export-dialog');
  const exportStatus = $('#export-status');
  const exportButtons = [...exportDialog.querySelectorAll('.export-option')];
  const platformName = { linux: 'Linux', win32: 'Windows', darwin: 'macOS' }[appInfo.platform] ?? appInfo.platform;
  $('#export-desktop-title').textContent = `Ứng dụng máy tính (${platformName})`;

  $('#btn-export').addEventListener('click', async () => {
    await designer.flush();
    exportStatus.hidden = true;
    exportDialog.showModal();
  });
  for (const button of exportButtons) {
    button.addEventListener('click', async () => {
      for (const b of exportButtons) b.disabled = true;
      exportStatus.hidden = false;
      exportStatus.className = 'export-status';
      exportStatus.replaceChildren(h('span', {}, h('span', { class: 'spin' }, '◌'), button.dataset.kind === 'desktop' ? ' Đang đóng gói ứng dụng (chép khoảng 300 MB, đợi một chút)…' : ' Đang xuất…'));
      try {
        const result = await api.exporter.run(project.id, button.dataset.kind);
        if (!result) {
          exportStatus.hidden = true;
        } else {
          exportStatus.classList.add('ok');
          exportStatus.replaceChildren(
            h('div', {}, '✓ Đã xuất xong:'),
            h('code', {}, result.executable ?? result.path),
            result.kind === 'html5-folder' ? h('div', { class: 'hint' }, 'Lưu ý: mở index.html trực tiếp bằng trình duyệt sẽ không chạy (trình duyệt chặn module từ file://). Hãy đưa thư mục lên máy chủ web, hoặc dùng bản "Ứng dụng máy tính".') : '',
            h('div', {}, h('button', { class: 'btn small', type: 'button', onclick: () => attempt(() => api.exporter.reveal(result.path)) }, 'Mở thư mục chứa')),
          );
        }
      } catch (err) {
        exportStatus.classList.add('bad');
        exportStatus.replaceChildren(`✕ ${err.message}`);
      }
      for (const b of exportButtons) b.disabled = false;
    });
  }

  // =====================================================================
  // Mở / đóng dự án
  // =====================================================================
  $('#btn-settings').addEventListener('click', openSettings);
  $('#design-upgrade').addEventListener('click', async () => {
    const upgraded = await attempt(() => api.projects.upgrade(project.id));
    if (!upgraded) return;
    toast('Đã chuyển sang trình thiết kế. Code cũ nằm trong thư mục old-code/.', { ms: 6000 });
    await open(project.id);
  });
  $('#back').addEventListener('click', async () => {
    if (chat.isBusy() && !confirm('Trợ lý AI đang làm việc. Dừng lại và quay về danh sách dự án?')) return;
    if (dirty && !confirm('File đang mở trong tab Code có thay đổi chưa lưu. Bỏ các thay đổi đó?')) return;
    await designer.flush();
    await attempt(() => api.projects.close());
    frame.src = 'about:blank';
    project = null;
    onExit();
  });

  async function open(id) {
    const opened = await api.projects.open(id);
    project = opened.meta;
    previewUrl = opened.previewUrl;
    $('#proj-name').textContent = project.name;
    $('#proj-type').textContent = project.type === '3d' ? '3D · Three.js' : '2D · Phaser';
    recentErrors = [];
    files = [];
    openPath = null;
    if (view) closeFile();
    clearConsole();
    visual = await designer.open(id);
    let chatOpen = false;
    try {
      chatOpen = localStorage.getItem(CHAT_KEY) === '1';
    } catch {
      // bỏ qua
    }
    setChatOpen(chatOpen || opened.busy || !visual);
    chat.load(opened.transcript, opened.busy);
    if (opened.busy) designer.lock(true);
    tab = null;
    await setTab('design');
  }

  return { open, refreshModels: chat.refreshModels };
}
