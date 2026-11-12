// Kết nối Gemini API (Google AI Studio - có gói miễn phí) ngay từ trình duyệt.
// Khoá API của người dùng chỉ lưu trong trình duyệt của họ (localStorage), không nằm trong dự án hay game xuất ra,
// và chỉ được gửi thẳng tới máy chủ Google.

const KEY = 'tg-web.ai';
const ENDPOINT = (model) => `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

export const AI_MODELS = {
  'gemini-3.5-flash-lite': 'Gemini 3.5 Flash-Lite - nhanh, nhiều lượt miễn phí (khuyên dùng)',
  'gemini-3.8-flash': 'Gemini 3.8 Flash - thông minh hơn, ít lượt hơn',
  'gemini-3.6-flash': 'Gemini 3.6 Flash',
  'gemini-3.1-flash-lite': 'Gemini 3.1 Flash-Lite',
};
export const GET_KEY_URL = 'https://aistudio.google.com/apikey';

export function aiConfig() {
  const base = { key: '', model: 'gemini-3.5-flash-lite', uses: 0, day: '' };
  try {
    return { ...base, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') };
  } catch {
    return base;
  }
}
export function saveAiConfig(patch) {
  const next = { ...aiConfig(), ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // bị chặn lưu trữ
  }
  return next;
}
// khoá đặt sẵn ở máy chủ (/api/ai): người dùng không cần tự dán khoá
const server = { checked: false, enabled: false, model: '', limits: null, lastError: '' };
export async function checkServerAI() {
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 4000);
    const res = await fetch('api/ai', { signal: ctrl.signal, cache: 'no-store' });
    clearTimeout(t);
    const data = res.ok ? await res.json() : {};
    Object.assign(server, { checked: true, enabled: Boolean(data.enabled), model: data.model ?? '', limits: data.limits ?? null });
  } catch {
    Object.assign(server, { checked: true, enabled: false });
  }
  return server;
}
export const serverAI = () => server;
/** Có dùng được AI không: khoá riêng của người dùng, hoặc khoá của website trên máy chủ. */
export const aiReady = () => Boolean(aiConfig().key) || server.enabled;
/** Đang dùng khoá nào. */
export const aiSource = () => (aiConfig().key ? 'own' : server.enabled ? 'server' : 'none');

export class AiError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

/** Lỗi từ máy chủ -> lời nhắn dễ hiểu. */
function explain(status, body) {
  const msg = body?.error?.message ?? '';
  if (status === 400 && /api key|API_KEY/i.test(msg)) return new AiError('key', 'Khoá API không hợp lệ. Kiểm tra lại khoá (bấm "Lấy khoá miễn phí").');
  if (status === 401 || status === 403) return new AiError('key', 'Khoá API không có quyền dùng Gemini (hoặc đã bị khoá). Tạo khoá mới ở Google AI Studio.');
  if (status === 404) return new AiError('model', 'Mô hình này không còn / không có sẵn với khoá của bạn. Chọn mô hình khác trong phần cài đặt AI.');
  if (status === 429) return new AiError('quota', 'Đã hết lượt miễn phí trong lúc này. Đợi khoảng 1 phút rồi thử lại, hoặc chọn mô hình Flash-Lite.');
  if (status >= 500) return new AiError('server', 'Máy chủ Gemini đang bận. Thử lại sau ít giây.');
  return new AiError('other', `Gemini báo lỗi ${status}: ${msg.slice(0, 160) || 'không rõ'}`);
}

/** Lấy JSON từ câu trả lời (bỏ ```json ... ``` nếu có). */
export function parseJson(text) {
  const clean = String(text).replace(/^\s*```(?:json)?/i, '').replace(/```\s*$/, '').trim();
  try {
    return JSON.parse(clean);
  } catch {
    const a = clean.indexOf('{');
    const b = clean.lastIndexOf('}');
    if (a >= 0 && b > a) return JSON.parse(clean.slice(a, b + 1));
    throw new AiError('parse', 'AI trả lời không đúng định dạng. Bấm thử lại.');
  }
}

/**
 * Hỏi Gemini. schema (JSON Schema) -> trả về object đã kiểm tra là JSON; không có schema -> trả về chữ.
 */
export async function askAI({ system, prompt, schema, temperature = 0.9, signal }) {
  const cfg = aiConfig();
  if (!cfg.key) {
    if (!server.enabled) throw new AiError('nokey', 'Website chưa bật AI và bạn chưa có khoá riêng. Mở "Cài đặt AI" để dán khoá Gemini miễn phí.');
    return askServer({ system, prompt, schema, temperature, signal, model: cfg.model });
  }
  const body = {
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: { temperature, ...(schema ? { responseMimeType: 'application/json', responseJsonSchema: schema } : {}) },
  };
  if (system) body.systemInstruction = { parts: [{ text: system }] };
  const send = () => fetch(ENDPOINT(cfg.model), { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': cfg.key }, body: JSON.stringify(body), signal });
  let res;
  try {
    res = await send();
    if (res.status === 400 && schema) {
      // mô hình chưa hỗ trợ responseJsonSchema: đưa schema vào lời nhắc rồi thử lại
      const err = await res.clone().json().catch(() => ({}));
      if (!/api key|API_KEY/i.test(err?.error?.message ?? '')) {
        delete body.generationConfig.responseJsonSchema;
        body.contents[0].parts[0].text += `\n\nChỉ trả về JSON hợp lệ theo JSON Schema sau, không giải thích thêm:\n${JSON.stringify(schema)}`;
        res = await send();
      }
    }
  } catch (err) {
    if (err.name === 'AbortError') throw err;
    throw new AiError('network', 'Không kết nối được tới Gemini. Kiểm tra mạng Internet.');
  }
  for (const wait of [1500, 3000]) {
    // khoá riêng: Google quá tải tạm thời thì thử lại
    if (res.status !== 503 && res.status !== 500) break;
    await new Promise((r) => setTimeout(r, wait));
    res = await send();
  }
  if (!res.ok) throw explain(res.status, await res.json().catch(() => ({})));
  const data = await res.json();
  const cand = data.candidates?.[0];
  const text = (cand?.content?.parts ?? []).filter((p) => p.text && !p.thought).map((p) => p.text).join('');
  if (!text) throw new AiError('blocked', cand?.finishReason === 'SAFETY' ? 'AI từ chối nội dung này. Thử mô tả khác.' : 'AI không trả lời. Thử lại.');
  const today = new Date().toISOString().slice(0, 10);
  const c = aiConfig();
  saveAiConfig({ uses: c.day === today ? c.uses + 1 : 1, day: today });
  return schema ? parseJson(text) : text;
}

/** Gọi AI qua máy chủ của website (khoá đặt sẵn). */
async function askServer({ system, prompt, schema, temperature, signal, model }) {
  let res;
  try {
    res = await fetch('api/ai', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ system, prompt, schema, temperature, model }), signal });
  } catch (err) {
    if (err.name === 'AbortError') throw err;
    throw new AiError('network', 'Không kết nối được tới máy chủ AI. Kiểm tra mạng Internet.');
  }
  const data = await res.json().catch(() => ({}));
  if (data.limits) server.limits = data.limits; // lượt còn lại (hiện ở mục "Giới hạn AI")
  if (!res.ok) {
    server.lastError = `${new Date().toLocaleTimeString('vi-VN')} · ${data.error ?? res.status}`;
    if (res.status === 429 && data.site) throw new AiError('quota', `Hết lượt AI của website: còn ${data.limits?.leftRecent ?? 0} lượt trong ${data.limits?.windowMin ?? 10} phút. Thử lại sau khoảng ${Math.ceil((data.limits?.resetRecentSec ?? 60) / 60)} phút.`);
    if (res.status === 429) throw new AiError('quota', 'Google báo hết lượt miễn phí của dự án trong lúc này. Đợi khoảng 1 phút rồi thử lại.');
    if (res.status === 501) throw new AiError('nokey', 'Website chưa cài khoá AI. Dán khoá Gemini riêng của bạn trong "Cài đặt AI".');
    throw explain(res.status, { error: { message: data.error } });
  }
  const today = new Date().toISOString().slice(0, 10);
  const c = aiConfig();
  saveAiConfig({ uses: c.day === today ? c.uses + 1 : 1, day: today });
  return schema ? parseJson(data.text) : data.text;
}

/** Kiểm tra khoá: gửi một câu rất ngắn. */
export async function testAI() {
  const r = await askAI({ prompt: 'Trả lời đúng một từ: "OK".', temperature: 0 });
  return String(r).trim().slice(0, 40);
}

/** Giờ Google đặt lại lượt mỗi ngày (0 giờ theo giờ Thái Bình Dương), đổi sang giờ của người dùng. */
export function googleResetTime() {
  const now = new Date();
  const la = new Date(now.toLocaleString('en-US', { timeZone: 'America/Los_Angeles' }));
  const next = new Date(la);
  next.setHours(24, 0, 0, 0);
  return new Date(now.getTime() + (next - la));
}
