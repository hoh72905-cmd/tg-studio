// Trạng thái dùng chung của giao diện: cài đặt AI và danh sách model đã tải.
import { api } from './util.js';

export const store = {
  settings: null,
  modelLists: new Map(), // id nhà cung cấp -> [{ id, label }]
};
const listeners = new Set();

export const onSettings = (listener) => listeners.add(listener);

export async function refreshSettings() {
  store.settings = await api.settings.get();
  for (const listener of listeners) listener(store.settings);
  return store.settings;
}

export const activeProvider = () => store.settings?.providers.find((p) => p.id === store.settings.activeProvider) ?? null;

/** Nhà cung cấp đã đủ thông tin để thử kết nối (có key nếu cần, có địa chỉ máy chủ nếu cần). */
export const canConnect = (provider) => (!provider.needsKey || provider.hasKey) && (provider.kind !== 'openai' || Boolean(provider.baseURL));

export async function loadModels(providerId, { force = false } = {}) {
  if (!force && store.modelLists.has(providerId)) return store.modelLists.get(providerId);
  const models = await api.settings.listModels(providerId);
  store.modelLists.set(providerId, models);
  return models;
}
