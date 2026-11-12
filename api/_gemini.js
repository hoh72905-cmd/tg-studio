// Lõi gọi Gemini API phía máy chủ (dùng chung cho hàm Vercel api/ai.js và máy chủ chạy ở máy scripts/web-serve.mjs).
// Khoá nằm trong biến môi trường GEMINI_API_KEY - không bao giờ gửi xuống trình duyệt.

export const MODELS = ['gemini-3.5-flash-lite', 'gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.1-flash-lite'];
export const DEFAULT_MODEL = () => (MODELS.includes(process.env.GEMINI_MODEL) ? process.env.GEMINI_MODEL : 'gemini-3.5-flash-lite');
const LIMITS = { prompt: 40000, schema: 30000 };

/** Gọi generateContent. Trả về { status, text } hoặc { status, error }. */
export async function callGemini({ key, model, system, prompt, schema, temperature }) {
  if (!key) return { status: 501, error: 'Máy chủ chưa có khoá Gemini (GEMINI_API_KEY).' };
  if (typeof prompt !== 'string' || !prompt.trim()) return { status: 400, error: 'Thiếu nội dung yêu cầu.' };
  if (prompt.length + String(system ?? '').length > LIMITS.prompt) return { status: 413, error: 'Yêu cầu quá dài.' };
  if (schema && JSON.stringify(schema).length > LIMITS.schema) return { status: 413, error: 'Schema quá lớn.' };
  const use = MODELS.includes(model) ? model : DEFAULT_MODEL();
  const body = {
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: { temperature: Math.max(0, Math.min(1.5, Number(temperature) || 0.9)), ...(schema ? { responseMimeType: 'application/json', responseJsonSchema: schema } : {}) },
  };
  if (system) body.systemInstruction = { parts: [{ text: String(system) }] };
  let current = use;
  const send = () => fetch(`https://generativelanguage.googleapis.com/v1beta/models/${current}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify(body),
  });
  let res = await send();
  if (res.status === 400 && schema) {
    // mô hình chưa hỗ trợ responseJsonSchema: đưa schema vào lời nhắc rồi thử lại
    delete body.generationConfig.responseJsonSchema;
    body.contents[0].parts[0].text += `\n\nChỉ trả về JSON hợp lệ theo JSON Schema sau, không giải thích thêm:\n${JSON.stringify(schema)}`;
    res = await send();
  }
  // mô hình đang quá tải / hết lượt / không có: lần lượt thử các mô hình dự phòng
  for (const backup of ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3.6-flash']) {
    if (![503, 429, 404, 500].includes(res.status)) break;
    if (backup === current) continue;
    current = backup;
    res = await send();
  }
  // máy chủ Google quá tải tạm thời: thử lại sau 1,5 giây rồi 3 giây
  for (const wait of [1500, 3000]) {
    if (res.status !== 503 && res.status !== 500) break;
    await new Promise((r) => setTimeout(r, wait));
    res = await send();
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) return { status: res.status, error: data?.error?.message ?? `Lỗi ${res.status}` };
  const cand = data.candidates?.[0];
  const text = (cand?.content?.parts ?? []).filter((p) => p.text && !p.thought).map((p) => p.text).join('');
  if (!text) return { status: 422, error: cand?.finishReason === 'SAFETY' ? 'AI từ chối nội dung này.' : 'AI không trả lời.' };
  return { status: 200, text, model: current };
}

// ---------------------------------------------------------------- chống lạm dụng khoá của website
export const LIMITS_PER_USER = { recent: 20, windowMin: 10, day: 200 };
const hits = new Map(); // ip -> [thời điểm]
/** Lượt đã dùng / còn lại của một người (để hiện trên web). */
export function limitInfo(ip) {
  const now = Date.now();
  const list = (hits.get(ip) ?? []).filter((t) => now - t < 86400000);
  const recentList = list.filter((t) => now - t < LIMITS_PER_USER.windowMin * 60000);
  const oldest = recentList[0];
  return {
    maxRecent: LIMITS_PER_USER.recent, windowMin: LIMITS_PER_USER.windowMin, maxDay: LIMITS_PER_USER.day,
    recent: recentList.length, day: list.length,
    leftRecent: Math.max(0, LIMITS_PER_USER.recent - recentList.length), leftDay: Math.max(0, LIMITS_PER_USER.day - list.length),
    resetRecentSec: oldest ? Math.ceil((oldest + LIMITS_PER_USER.windowMin * 60000 - now) / 1000) : 0,
  };
}
/** Tối đa 20 lượt / 10 phút và 200 lượt / ngày cho mỗi IP (trong một phiên máy chủ). */
export function rateLimited(ip) {
  const now = Date.now();
  const list = (hits.get(ip) ?? []).filter((t) => now - t < 86400000);
  const recent = list.filter((t) => now - t < LIMITS_PER_USER.windowMin * 60000).length;
  if (recent >= LIMITS_PER_USER.recent || list.length >= LIMITS_PER_USER.day) return true;
  list.push(now);
  hits.set(ip, list);
  if (hits.size > 5000) hits.delete(hits.keys().next().value);
  return false;
}
/** Chỉ nhận yêu cầu từ chính website (Vercel của dự án, máy cục bộ, hoặc ALLOWED_ORIGINS). */
export function originAllowed(origin) {
  if (!origin) return true; // cùng nguồn (một số trình duyệt không gửi Origin)
  try {
    const { hostname } = new URL(origin);
    const extra = String(process.env.ALLOWED_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean);
    return hostname === 'localhost' || hostname === '127.0.0.1' || /^tg-studio[\w-]*\.vercel\.app$/.test(hostname) || extra.some((o) => origin.startsWith(o));
  } catch {
    return false;
  }
}
