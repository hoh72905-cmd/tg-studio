// Bộ kết nối Claude, dùng SDK chính thức của Anthropic (@anthropic-ai/sdk).
//
// Vài điểm cần giữ đúng với API của các model Claude đời mới:
//  - Lịch sử gửi lên là "chỉ nối thêm": nội dung lượt trả lời của Claude (kể cả thinking block) được lưu
//    nguyên văn trong `native.content` và gửi lại y nguyên. Sửa/xoá lượt cũ sẽ làm thinking block mất hiệu lực.
//  - Tool nhận input lớn (cả file code) nên bật eager_input_streaming; đổi lại phía mình phải tự kiểm tra
//    input (agent.js làm việc đó) và không chạy tool khi lượt trả lời bị cắt (max_tokens) hay bị từ chối.
//  - Model có bộ phân loại an toàn có thể từ chối nhầm; `fallbacks: "default"` để máy chủ tự chạy lại
//    yêu cầu trên model dự phòng.
import Anthropic from '@anthropic-ai/sdk';

const FALLBACK_BETA = 'server-side-fallback-2026-07-01';
// Các model hỗ trợ fallback phía máy chủ (Claude Haiku 5.5 thì không).
const FALLBACK_MODELS = new Set(['claude-fable-5-2', 'claude-fable-5-1', 'claude-opus-5-5', 'claude-opus-5', 'claude-sonnet-5-5']);
const ALL_EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max'];

const modelInfoCache = new Map();
let fallbackUnavailable = false; // true nếu API từng bác tham số fallbacks trong phiên chạy này

function clientFor(rt) {
  // baseURL chỉ có khi người dùng tự đặt (proxy/gateway) hoặc khi kiểm thử với máy chủ giả.
  return new Anthropic({ apiKey: rt.apiKey, ...(rt.baseURL ? { baseURL: rt.baseURL } : {}) });
}

function toModelInfo(model) {
  const caps = model.capabilities ?? {};
  const effort = caps.effort ?? {};
  return {
    maxOutput: typeof model.max_tokens === 'number' ? model.max_tokens : null,
    adaptiveThinking: caps.thinking?.types?.adaptive?.supported === true,
    effortLevels: effort.supported === true ? ALL_EFFORTS.filter((level) => effort[level]?.supported === true) : [],
  };
}

export async function listModels(rt) {
  const models = [];
  for await (const model of clientFor(rt).models.list({ limit: 100 })) {
    modelInfoCache.set(model.id, toModelInfo(model));
    models.push({ id: model.id, label: model.display_name || model.id });
  }
  return models;
}

/** Khả năng của model (thinking, effort, giới hạn output) lấy từ Models API; null nếu không tra được. */
async function modelInfo(client, modelId) {
  if (modelInfoCache.has(modelId)) return modelInfoCache.get(modelId);
  let info = null;
  try {
    info = toModelInfo(await client.models.retrieve(modelId));
  } catch (err) {
    // Sai key thì báo ngay; các lỗi khác (model lạ, proxy không có Models API) thì dùng tham số an toàn.
    if (err instanceof Anthropic.AuthenticationError) throw err;
  }
  modelInfoCache.set(modelId, info);
  return info;
}

// Anthropic yêu cầu id của tool_use khớp ^[a-zA-Z0-9_-]+$; id từ nhà cung cấp khác có thể chứa ký tự lạ.
const safeId = (id) => String(id).replace(/[^a-zA-Z0-9_-]/g, '_') || 'tool_call';

function assistantContent(message) {
  if (message.native?.provider === 'anthropic') return message.native.content;
  // Lượt trả lời đến từ nhà cung cấp khác: dựng lại từ dạng trung lập.
  const blocks = [];
  if (message.text?.trim()) blocks.push({ type: 'text', text: message.text });
  for (const call of message.toolCalls ?? []) {
    blocks.push({ type: 'tool_use', id: safeId(call.id), name: call.name, input: call.input ?? {} });
  }
  if (!blocks.length) blocks.push({ type: 'text', text: '(no reply)' });
  return blocks;
}

function toMessages(history) {
  const messages = [];
  for (const message of history) {
    if (message.role === 'user') {
      messages.push({ role: 'user', content: message.content });
    } else if (message.role === 'assistant') {
      messages.push({ role: 'assistant', content: assistantContent(message) });
    } else if (message.role === 'tool') {
      messages.push({
        role: 'user',
        content: message.results.map((result) => ({
          type: 'tool_result',
          tool_use_id: safeId(result.id),
          content: result.output || '(empty)',
          ...(result.isError ? { is_error: true } : {}),
        })),
      });
    }
  }
  return messages;
}

const isThinking = (block) => block.type === 'thinking' || block.type === 'redacted_thinking';

/** Gỡ mọi thinking block khỏi lịch sử (cách khôi phục một lần khi API báo lịch sử không khớp). */
function stripThinking(history) {
  let removed = false;
  for (const message of history) {
    if (message.role !== 'assistant' || message.native?.provider !== 'anthropic') continue;
    const kept = message.native.content.filter((block) => !isThinking(block));
    if (kept.length === message.native.content.length) continue;
    removed = true;
    message.native.content = kept.length ? kept : [{ type: 'text', text: '(no reply)' }];
  }
  return removed;
}

/**
 * Sau khi máy chủ chuyển sang model dự phòng giữa chừng, nội dung trả về có block `fallback` đánh dấu
 * ranh giới. Khi gửi lại lịch sử phải bỏ thinking/tool_use đứng TRƯỚC ranh giới cuối cùng (chúng thuộc
 * về lần chạy bị từ chối), giữ nguyên block fallback và mọi thứ phía sau.
 */
function echoableContent(content) {
  const boundary = content.findLastIndex((block) => block.type === 'fallback');
  if (boundary === -1) return content;
  return content.filter((block, index) => index >= boundary || block.type === 'text' || block.type === 'fallback');
}

async function streamOnce(client, params, { signal, emit }) {
  const api = params.betas ? client.beta.messages : client.messages;
  const stream = api.stream(params, { signal });
  const pending = new Map(); // vị trí block -> tool đang được model viết ra

  stream.on('streamEvent', (event) => {
    if (event.type === 'content_block_start') {
      const block = event.content_block;
      if (block.type === 'tool_use') {
        pending.set(event.index, { id: block.id, bytes: 0 });
        emit({ type: 'tool_pending', id: block.id, name: block.name });
      } else if (isThinking(block)) {
        emit({ type: 'thinking' });
      }
    } else if (event.type === 'content_block_delta') {
      if (event.delta.type === 'text_delta') {
        emit({ type: 'text', delta: event.delta.text });
      } else if (event.delta.type === 'input_json_delta') {
        const tool = pending.get(event.index);
        if (tool) {
          tool.bytes += event.delta.partial_json.length;
          emit({ type: 'tool_progress', id: tool.id, bytes: tool.bytes });
        }
      }
    }
  });

  return stream.finalMessage();
}

function toResult(message) {
  const content = echoableContent(message.content);
  const toolCalls = content
    .filter((block) => block.type === 'tool_use')
    .map((block) => ({ id: block.id, name: block.name, input: block.input }));

  let stopReason = 'end';
  if (message.stop_reason === 'refusal') stopReason = 'refusal';
  else if (message.stop_reason === 'max_tokens') stopReason = 'max_tokens';
  else if (message.stop_reason === 'pause_turn') stopReason = 'pause';
  else if (toolCalls.length) stopReason = 'tool_calls';

  const usage = message.usage ?? {};
  return {
    stopReason,
    refusalCategory: message.stop_reason === 'refusal' ? (message.stop_details?.category ?? null) : undefined,
    message: {
      role: 'assistant',
      text: content.filter((block) => block.type === 'text').map((block) => block.text).join(''),
      toolCalls,
      native: { provider: 'anthropic', content },
      model: message.model,
    },
    usage: {
      input: (usage.input_tokens ?? 0) + (usage.cache_read_input_tokens ?? 0) + (usage.cache_creation_input_tokens ?? 0),
      output: usage.output_tokens ?? 0,
      cached: usage.cache_read_input_tokens ?? 0,
    },
  };
}

/**
 * Gọi model một lần (một bước của vòng lặp agent). `history` là lịch sử dạng trung lập (xem agent.js).
 * Trả về { stopReason, message, usage, historyRewritten? }.
 */
export async function complete({ rt, system, tools, history, effort, signal, emit }) {
  const client = clientFor(rt);
  const info = await modelInfo(client, rt.model);

  const base = {
    model: rt.model,
    max_tokens: Math.min(64000, info?.maxOutput ?? 32000),
    system,
    tools: tools.map((tool) => ({
      name: tool.name,
      description: tool.description,
      input_schema: tool.parameters,
      eager_input_streaming: true,
    })),
    cache_control: { type: 'ephemeral' }, // tự động cache phần đầu lặp lại giữa các bước -> rẻ và nhanh hơn
  };
  // Chỉ gửi thinking/effort khi Models API xác nhận model hỗ trợ; nếu không thì để mặc định của model.
  if (info?.adaptiveThinking) base.thinking = { type: 'adaptive' };
  if (info?.effortLevels.includes(effort)) base.output_config = { effort };

  let useFallback = FALLBACK_MODELS.has(rt.model) && !fallbackUnavailable;
  let droppedFallback = false;
  let historyRewritten = false;
  let jsonRetries = 0;

  for (;;) {
    const params = { ...base, messages: toMessages(history) };
    if (useFallback) Object.assign(params, { betas: [FALLBACK_BETA], fallbacks: 'default' });

    let message;
    try {
      message = await streamOnce(client, params, { signal, emit });
    } catch (err) {
      if (signal.aborted) throw err;
      if (err instanceof Anthropic.BadRequestError) {
        // Lỗi 400 được quyết định trước khi có output nên thử lại là an toàn. Bậc thang hạ cấp:
        // (1) bỏ tham số fallbacks (beta có thể không dùng được với tài khoản/model này),
        // (2) gỡ thinking block khỏi lịch sử (lịch sử không còn khớp với lúc chúng được tạo).
        if (useFallback) {
          useFallback = false;
          droppedFallback = true;
          continue;
        }
        if (!historyRewritten && stripThinking(history)) {
          historyRewritten = true;
          continue;
        }
        throw err;
      }
      if (err instanceof Anthropic.APIError) throw err;
      // Không phải lỗi API: SDK không đọc nổi JSON input của tool mà model sinh ra. Phát lại lượt này.
      if (jsonRetries++ >= 2) throw err;
      emit({ type: 'assistant_reset' });
      continue;
    }

    if (droppedFallback && !historyRewritten) fallbackUnavailable = true;
    return { ...toResult(message), historyRewritten };
  }
}

/** Đổi lỗi của SDK thành lời giải thích cho người dùng. Trả về null nếu không phải lỗi của SDK này. */
export function describeError(err, rt) {
  if (err instanceof Anthropic.AuthenticationError) return 'API key của Anthropic không hợp lệ hoặc đã bị thu hồi. Hãy kiểm tra lại trong Cài đặt AI.';
  if (err instanceof Anthropic.PermissionDeniedError) return `API key này không có quyền dùng model "${rt.model}". (${err.message})`;
  if (err instanceof Anthropic.NotFoundError) return `Anthropic không tìm thấy model "${rt.model}". Hãy chọn model khác trong danh sách.`;
  if (err instanceof Anthropic.RateLimitError) return 'Tài khoản Anthropic đã chạm giới hạn tốc độ hoặc hạn mức. Đợi một lát rồi thử lại.';
  if (err instanceof Anthropic.BadRequestError) return `Anthropic không nhận yêu cầu: ${err.message}`;
  if (err instanceof Anthropic.APIConnectionError) return 'Không kết nối được tới Anthropic. Hãy kiểm tra kết nối mạng.';
  if (err instanceof Anthropic.InternalServerError) return 'Máy chủ Anthropic đang quá tải hoặc gặp sự cố. Thử lại sau ít phút.';
  if (err instanceof Anthropic.APIError) return `Lỗi từ Anthropic (${err.status ?? '?'}): ${err.message}`;
  return null;
}
