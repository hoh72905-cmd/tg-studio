// Hàm máy chủ Vercel: /api/ai - gọi Gemini bằng khoá của website (biến môi trường GEMINI_API_KEY).
// GET  -> { enabled, model }: website có sẵn AI không
// POST { model, system, prompt, schema, temperature } -> { text } hoặc { error }
import { DEFAULT_MODEL, callGemini, limitInfo, originAllowed, rateLimited } from './_gemini.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!originAllowed(req.headers.origin)) return res.status(403).json({ error: 'Nguồn yêu cầu không được phép.' });
  const ip = String(req.headers['x-forwarded-for'] ?? req.socket?.remoteAddress ?? '?').split(',')[0].trim();
  if (req.method === 'GET') return res.status(200).json({ enabled: Boolean(process.env.GEMINI_API_KEY), model: DEFAULT_MODEL(), limits: limitInfo(ip) });
  if (req.method !== 'POST') return res.status(405).json({ error: 'Chỉ nhận GET / POST.' });
  if (rateLimited(ip)) return res.status(429).json({ error: 'Bạn đã dùng hết lượt AI của website trong lúc này. Xem thời gian hồi lượt ở mục "Giới hạn AI".', limits: limitInfo(ip), site: true });
  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body ?? {};
  try {
    const out = await callGemini({ key: process.env.GEMINI_API_KEY, ...body });
    return res.status(out.status).json(out.error ? { error: out.error, limits: limitInfo(ip) } : { text: out.text, model: out.model, limits: limitInfo(ip) });
  } catch (err) {
    return res.status(502).json({ error: `Không gọi được Gemini: ${err.message}` });
  }
}
