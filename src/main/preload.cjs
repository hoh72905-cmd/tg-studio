// Cầu nối duy nhất giữa giao diện (renderer, chạy trong sandbox) và tiến trình chính.
// Giao diện chỉ gọi được đúng các hàm liệt kê ở đây; không có quyền Node.js, không thấy API key.
const { contextBridge, ipcRenderer } = require('electron');

async function call(channel, ...args) {
  const response = await ipcRenderer.invoke(channel, ...args);
  if (!response.ok) throw new Error(response.error);
  return response.data;
}

function subscribe(channel, callback) {
  const listener = (_event, payload) => callback(payload);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

contextBridge.exposeInMainWorld('tg', {
  app: {
    info: () => call('app:info'),
    openExternal: (url) => call('app:open-external', url),
  },
  projects: {
    list: () => call('projects:list'),
    create: (options) => call('projects:create', options),
    trash: (id) => call('projects:trash', id),
    open: (id) => call('projects:open', id),
    close: () => call('projects:close'),
    reveal: (id) => call('projects:reveal', id),
    upgrade: (id) => call('projects:upgrade', id),
  },
  files: {
    list: (id) => call('files:list', id),
    read: (id, path) => call('files:read', id, path),
    write: (id, path, content) => call('files:write', id, path, content),
    writeImage: (id, path, base64) => call('files:write-image', id, path, base64),
    remove: (id, path) => call('files:delete', id, path),
    importAssets: (id) => call('files:import', id),
  },
  chat: {
    send: (id, text, recentErrors, context) => call('chat:send', id, text, recentErrors, context),
    stop: () => call('chat:stop'),
    reset: (id) => call('chat:reset', id),
    onEvent: (callback) => subscribe('chat:event', callback),
  },
  preview: {
    onRunRequest: (callback) => subscribe('preview:run', callback),
    sendRunResult: (reqId, result) => call('preview:run-result', reqId, result),
  },
  settings: {
    get: () => call('settings:get'),
    setActive: (id) => call('settings:set-active', id),
    setKey: (id, key) => call('settings:set-key', id, key),
    patchProvider: (id, patch) => call('settings:patch-provider', id, patch),
    setEffort: (effort) => call('settings:set-effort', effort),
    listModels: (id) => call('settings:list-models', id),
  },
  library: {
    list: () => call('library:list'),
    items: (id, options) => call('library:items', id, options),
    importItems: (projectId, id, rels) => call('library:import', projectId, id, rels),
    search: (query, page) => call('kaggle:search', query, page),
    download: (ref) => call('kaggle:download', ref),
    cancel: () => call('kaggle:cancel'),
    onProgress: (callback) => subscribe('kaggle:progress', callback),
    setKaggle: (credentials) => call('settings:set-kaggle', credentials),
  },
  exporter: {
    run: (id, kind) => call('export:run', id, kind),
    reveal: (path) => call('export:reveal', path),
  },
});
