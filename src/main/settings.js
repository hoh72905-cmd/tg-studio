// Cài đặt của app: nhà cung cấp AI đang chọn, model, API key.
// API key chỉ nằm ở tiến trình chính; giao diện chỉ biết "đã có key" và 4 ký tự cuối.
import { app, safeStorage } from 'electron';
import path from 'node:path';
import { EFFORT_LEVELS, PROVIDERS, providerDef } from './ai/provider-defs.js';
import { readJson, writeFileAtomic } from './util.js';

const settingsFile = () => path.join(app.getPath('userData'), 'settings.json');
let cache = null;

async function load() {
  if (!cache) {
    const stored = await readJson(settingsFile(), {});
    cache = {
      activeProvider: providerDef(stored.activeProvider) ? stored.activeProvider : 'anthropic',
      effort: EFFORT_LEVELS.includes(stored.effort) ? stored.effort : 'medium',
      providers: stored.providers && typeof stored.providers === 'object' ? stored.providers : {},
    };
  }
  return cache;
}

async function save() {
  await writeFileAtomic(settingsFile(), JSON.stringify(cache, null, 2));
}

let encryptionAvailable = null;
async function canEncrypt() {
  encryptionAvailable ??= await safeStorage.isAsyncEncryptionAvailable().catch(() => false);
  return encryptionAvailable;
}

/** true nếu key được bảo vệ bởi kho khoá thật của hệ điều hành (trên Linux "basic_text" chỉ là làm rối). */
async function keysProtected() {
  if (!(await canEncrypt())) return false;
  return process.platform !== 'linux' || safeStorage.getSelectedStorageBackend() !== 'basic_text';
}

async function decryptKey(entry) {
  if (!entry?.key) return '';
  if (typeof entry.key.plain === 'string') return entry.key.plain;
  if (typeof entry.key.enc === 'string') {
    try {
      const { result, shouldReEncrypt } = await safeStorage.decryptStringAsync(Buffer.from(entry.key.enc, 'base64'));
      if (shouldReEncrypt) {
        entry.key = await encryptKey(result);
        await save();
      }
      return result;
    } catch {
      return ''; // key được mã hoá trên máy/tài khoản khác - coi như chưa có
    }
  }
  return '';
}

async function encryptKey(key) {
  // safeStorage dùng kho khoá của hệ điều hành (Keychain, DPAPI, libsecret/kwallet). Không có thì lưu thường.
  if (await canEncrypt()) return { enc: (await safeStorage.encryptStringAsync(key)).toString('base64') };
  return { plain: key };
}

async function runtimeFor(settings, def) {
  const entry = settings.providers[def.id] ?? {};
  return {
    id: def.id,
    def,
    apiKey: await decryptKey(entry),
    baseURL: (typeof entry.baseURL === 'string' && entry.baseURL) || def.baseURL || '',
    model: (typeof entry.model === 'string' && entry.model) || def.defaultModel || '',
  };
}

/** Thông tin đầy đủ (kèm API key) để gọi AI. Chỉ dùng trong tiến trình chính. */
export async function getProviderRuntime(id) {
  const def = providerDef(id);
  if (!def) throw new Error('Nhà cung cấp AI không hợp lệ');
  return runtimeFor(await load(), def);
}

export async function getActiveRuntime() {
  const settings = await load();
  return { runtime: await runtimeFor(settings, providerDef(settings.activeProvider)), effort: settings.effort };
}

/** Bản an toàn để gửi cho giao diện: không chứa API key. */
export async function getPublicSettings() {
  const settings = await load();
  return {
    activeProvider: settings.activeProvider,
    effort: settings.effort,
    effortLevels: EFFORT_LEVELS,
    keysEncrypted: await keysProtected(),
    kaggle: await getKaggleCredentials().then((c) => ({ configured: Boolean(c), username: c?.username ?? '' })),
    providers: await Promise.all(PROVIDERS.map(async (def) => {
      const rt = await runtimeFor(settings, def);
      const hasKey = rt.apiKey.length > 0;
      return {
        ...def,
        model: rt.model,
        baseURL: rt.baseURL,
        hasKey,
        keyHint: hasKey ? `…${rt.apiKey.slice(-4)}` : '',
        ready: (!def.needsKey || hasKey) && Boolean(rt.model) && (def.kind !== 'openai' || Boolean(rt.baseURL)),
      };
    })),
  };
}

export async function setActiveProvider(id) {
  if (!providerDef(id)) throw new Error('Nhà cung cấp AI không hợp lệ');
  (await load()).activeProvider = id;
  await save();
}

export async function setEffort(effort) {
  if (!EFFORT_LEVELS.includes(effort)) throw new Error('Mức suy luận không hợp lệ');
  (await load()).effort = effort;
  await save();
}

export async function setApiKey(id, key) {
  if (!providerDef(id)) throw new Error('Nhà cung cấp AI không hợp lệ');
  const settings = await load();
  const entry = (settings.providers[id] ??= {});
  const trimmed = String(key ?? '').trim();
  if (trimmed) entry.key = await encryptKey(trimmed);
  else delete entry.key;
  await save();
}

/** Khoá Kaggle (không bắt buộc - bộ công khai tải được không cần). token = khoá API mới; hoặc username + key (kaggle.json). */
export async function setKaggleCredentials({ username = '', key = '', token = '' } = {}) {
  const settings = await load();
  const value = JSON.stringify({ username: String(username).trim(), key: String(key).trim(), token: String(token).trim() });
  if (!username && !key && !token) delete settings.kaggle;
  else settings.kaggle = await encryptKey(value);
  await save();
}

export async function getKaggleCredentials() {
  const settings = await load();
  if (!settings.kaggle) return null;
  try {
    return JSON.parse(await decryptKey({ key: settings.kaggle }));
  } catch {
    return null;
  }
}

export async function patchProvider(id, patch) {
  const def = providerDef(id);
  if (!def) throw new Error('Nhà cung cấp AI không hợp lệ');
  const settings = await load();
  const entry = (settings.providers[id] ??= {});
  if (typeof patch.model === 'string') entry.model = patch.model.trim().slice(0, 200);
  if (typeof patch.baseURL === 'string' && def.editableBaseURL) {
    const url = patch.baseURL.trim();
    if (url && !/^https?:\/\/[^\s]+$/i.test(url)) throw new Error('Địa chỉ máy chủ phải bắt đầu bằng http:// hoặc https://');
    entry.baseURL = url;
  }
  await save();
}
