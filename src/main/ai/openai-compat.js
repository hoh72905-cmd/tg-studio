// Bộ kết nối theo chuẩn Chat Completions của OpenAI, dùng SDK `openai`.
// Phục vụ OpenAI (ChatGPT/GPT) và mọi dịch vụ tương thích: Gemini, Ollama, OpenRouter, LM Studio...
// Chỉ dùng các tham số phổ biến nhất (model, messages, tools, stream) để chạy được trên mọi máy chủ.
import OpenAI from 'openai';

function clientFor(rt) {
  // Máy chủ cục bộ (Ollama...) không cần key nhưng SDK đòi một chuỗi không rỗng.
  return new OpenAI({ apiKey: rt.apiKey || 'not-needed', baseURL: rt.baseURL });
}

// Chỉ giữ model chat trong danh sách của các hãng trả về cả model ảnh, giọng nói, embedding...
const NOT_CHAT = /embed|whisper|tts|audio|realtime|image|dall-e|moderation|transcribe|imagen|veo|aqa|-live|lyria|robotics/i;
const MODEL_FILTERS = {
  openai: (id) => /^(gpt-|o\d|chatgpt-)/.test(id) && !NOT_CHAT.test(id) && !/instruct|search/.test(id),
  gemini: (id) => /gemini/.test(id) && !NOT_CHAT.test(id),
};

export async function listModels(rt) {
  const keep = MODEL_FILTERS[rt.id] ?? (() => true);
  const models = [];
  for await (const model of clientFor(rt).models.list()) {
    // Gemini trả id dạng "models/gemini-..."; khi gọi chat thì dùng tên không có tiền tố.
    const id = String(model.id).replace(/^models\//, '');
    if (keep(id)) models.push({ id, label: id });
  }
  models.sort((a, b) => {
    // OpenRouter: đưa các model miễn phí lên đầu.
    const free = Number(b.id.endsWith(':free')) - Number(a.id.endsWith(':free'));
    return free || a.id.localeCompare(b.id);
  });
  return models;
}

function toMessages(system, history) {
  const messages = [{ role: 'system', content: system }];
  for (const message of history) {
    if (message.role === 'user') {
      messages.push({ role: 'user', content: message.content });
    } else if (message.role === 'assistant') {
      const out = { role: 'assistant', content: message.text || null };
      if (message.toolCalls?.length) {
        out.tool_calls = message.toolCalls.map((call) => ({
          id: call.id,
          type: 'function',
          function: { name: call.name, arguments: JSON.stringify(call.input ?? {}) },
          // Gemini 3 gắn "thought signature" vào tool call và đòi gửi lại nguyên vẹn.
          ...(call.extra ? { extra_content: call.extra } : {}),
        }));
      } else if (!out.content) {
        out.content = '(no reply)';
      }
      messages.push(out);
    } else if (message.role === 'tool') {
      for (const result of message.results) {
        messages.push({ role: 'tool', tool_call_id: result.id, content: result.output || '(empty)' });
      }
    }
  }
  return messages;
}

/** Gộp một mảnh tool call đang stream vào danh sách. Các máy chủ đánh index/id không giống nhau. */
function mergeToolCallDelta(calls, delta, emit) {
  let entry = null;
  if (delta.id) entry = calls.find((call) => call.id === delta.id) ?? null;
  else if (typeof delta.index === 'number') entry = calls.findLast((call) => call.index === delta.index) ?? null;
  else entry = calls.at(-1) ?? null;
  // Tên hàm xuất hiện lại trên một lời gọi đã có đủ tham số nghĩa là lời gọi mới (máy chủ không gửi id).
  if (entry && !delta.id && delta.function?.name && entry.name && entry.args) entry = null;

  if (!entry) {
    entry = { id: delta.id || `call_${calls.length}_${Date.now().toString(36)}`, index: delta.index, name: '', args: '', extra: undefined };
    calls.push(entry);
  }
  if (delta.function?.name && !entry.name) {
    entry.name = delta.function.name;
    emit({ type: 'tool_pending', id: entry.id, name: entry.name });
  }
  if (delta.function?.arguments) {
    entry.args += delta.function.arguments;
    emit({ type: 'tool_progress', id: entry.id, bytes: entry.args.length });
  }
  if (delta.extra_content) entry.extra = delta.extra_content;
}

/**
 * Gọi model một lần (một bước của vòng lặp agent). `history` là lịch sử dạng trung lập (xem agent.js).
 * Trả về { stopReason, message }.
 */
export async function complete({ rt, system, tools, history, signal, emit }) {
  const stream = await clientFor(rt).chat.completions.create(
    {
      model: rt.model,
      messages: toMessages(system, history),
      tools: tools.map((tool) => ({
        type: 'function',
        function: { name: tool.name, description: tool.description, parameters: tool.parameters },
      })),
      stream: true,
    },
    { signal },
  );

  let text = '';
  let finishReason = null;
  let announcedThinking = false;
  const calls = [];

  for await (const chunk of stream) {
    const choice = chunk.choices?.[0];
    if (!choice) continue;
    const delta = choice.delta ?? {};
    // Một số máy chủ stream phần suy luận riêng (reasoning / reasoning_content) - chỉ báo là đang nghĩ.
    if ((delta.reasoning || delta.reasoning_content) && !announcedThinking) {
      announcedThinking = true;
      emit({ type: 'thinking' });
    }
    if (typeof delta.content === 'string' && delta.content) {
      text += delta.content;
      emit({ type: 'text', delta: delta.content });
    }
    for (const toolDelta of delta.tool_calls ?? []) mergeToolCallDelta(calls, toolDelta, emit);
    if (choice.finish_reason) finishReason = choice.finish_reason;
  }

  const toolCalls = calls.map((call) => {
    try {
      const input = call.args.trim() ? JSON.parse(call.args) : {};
      return { id: call.id, name: call.name, input, ...(call.extra ? { extra: call.extra } : {}) };
    } catch {
      // JSON hỏng: không chạy tool, agent sẽ trả lỗi INVALID_JSON để model tự sửa.
      return { id: call.id, name: call.name, input: {}, invalid: call.args.slice(0, 4000) };
    }
  });

  let stopReason = 'end';
  if (finishReason === 'content_filter') stopReason = 'refusal';
  else if (finishReason === 'length') stopReason = 'max_tokens';
  else if (toolCalls.length) stopReason = 'tool_calls';

  return {
    stopReason,
    message: { role: 'assistant', text, toolCalls, model: rt.model },
  };
}

/** Đổi lỗi của SDK thành lời giải thích cho người dùng. Trả về null nếu không phải lỗi của SDK này. */
export function describeError(err, rt) {
  const name = rt.def.label;
  if (err instanceof OpenAI.AuthenticationError) return `API key của ${name} không hợp lệ hoặc đã bị thu hồi. Hãy kiểm tra lại trong Cài đặt AI.`;
  if (err instanceof OpenAI.PermissionDeniedError) return `API key này không có quyền dùng model "${rt.model}" trên ${name}. (${err.message})`;
  if (err instanceof OpenAI.NotFoundError) return `${name} không tìm thấy model "${rt.model}". Hãy bấm ↻ để tải danh sách model rồi chọn lại.`;
  if (err instanceof OpenAI.RateLimitError) return `${name} báo đã hết hạn mức hoặc gửi quá nhanh (429). Đợi một lát, hoặc kiểm tra số dư/hạn mức miễn phí của tài khoản. (${err.message})`;
  if (err instanceof OpenAI.BadRequestError) return `${name} không nhận yêu cầu: ${err.message}. Nếu lỗi nhắc tới "tools", model này không hỗ trợ gọi công cụ - hãy chọn model khác.`;
  if (err instanceof OpenAI.APIConnectionError) {
    return rt.def.pricing === 'local' || rt.id === 'custom'
      ? `Không kết nối được tới ${rt.baseURL}. Hãy chắc rằng máy chủ AI cục bộ (ví dụ Ollama) đang chạy.`
      : `Không kết nối được tới ${name}. Hãy kiểm tra kết nối mạng.`;
  }
  if (err instanceof OpenAI.InternalServerError) return `Máy chủ ${name} đang quá tải hoặc gặp sự cố. Thử lại sau ít phút.`;
  if (err instanceof OpenAI.APIError) return `Lỗi từ ${name} (${err.status ?? '?'}): ${err.message}`;
  return null;
}
