// Vòng lặp agent, trung lập với nhà cung cấp: gửi yêu cầu của người dùng cho model, chạy các tool
// mà model gọi (đọc/ghi file game, chạy thử), trả kết quả lại cho model, lặp tới khi model làm xong.
//
// Lịch sử trò chuyện được lưu ở dạng trung lập trong <dự án>/.tgstudio/chat.json:
//   { role: 'user', content: <nguyên văn đã gửi cho model>, display: <lời người dùng gõ> }
//   { role: 'assistant', text, toolCalls: [{ id, name, input }], native?: { provider, content }, model }
//   { role: 'tool', results: [{ id, name, output, isError }] }
//   { role: 'notice', text }   // chỉ để hiển thị, không gửi cho model
// Lịch sử chỉ được NỐI THÊM, không sửa lượt cũ (xem ghi chú trong anthropic.js).
import { pathToFileURL } from 'node:url';
import { resourcePath } from '../paths.js';
import * as projects from '../projects.js';
import { getActiveRuntime } from '../settings.js';
import * as anthropic from './anthropic.js';
import * as openaiCompat from './openai-compat.js';
import { buildSystemPrompt, buildUserContent } from './system-prompt.js';
import { TOOLS, executeTool, validateToolInput } from './tools.js';

const MAX_STEPS = 40;
let catalogPromise = null;
const loadCatalog = () => (catalogPromise ??= import(pathToFileURL(resourcePath('tg-runtime', 'catalog.js')).href));
const ADAPTERS = { anthropic, openai: openaiCompat };

export const adapterFor = (def) => ADAPTERS[def.kind];

export function describeError(err, rt) {
  return adapterFor(rt.def).describeError(err, rt) ?? (err instanceof Error ? err.message : String(err));
}

/** Tải danh sách model của một nhà cung cấp, kèm thông báo lỗi dễ hiểu. */
export async function listModels(rt) {
  if (rt.def.needsKey && !rt.apiKey) throw new Error(`Hãy nhập API key của ${rt.def.label} trước.`);
  if (rt.def.kind === 'openai' && !rt.baseURL) throw new Error('Hãy nhập địa chỉ máy chủ trước.');
  try {
    return await adapterFor(rt.def).listModels(rt);
  } catch (err) {
    throw new Error(describeError(err, rt));
  }
}

/** Mỗi tool call trong lịch sử phải có kết quả đi kèm; vá lại nếu lượt trước bị dừng giữa chừng. */
function repairDanglingToolCalls(messages, reason) {
  const last = messages.at(-1);
  if (last?.role !== 'assistant' || !last.toolCalls?.length) return false;
  messages.push({
    role: 'tool',
    results: last.toolCalls.map((call) => ({ id: call.id, name: call.name, output: reason, isError: true })),
  });
  return true;
}

/** Tóm tắt một lời gọi tool để hiển thị trong khung chat. */
export function toolTarget(name, input) {
  if (name === 'run_game') return '';
  return typeof input?.path === 'string' ? input.path : '';
}

/**
 * Chạy trọn một lượt: từ tin nhắn của người dùng tới khi AI trả lời xong.
 * `emit(event)` đẩy tiến trình về giao diện; `runPreview(ms)` tải lại khung xem thử và trả về console.
 */
export async function runTurn({ projectId, text, recentErrors, editorContext = '', signal, emit, runPreview }) {
  const { runtime: rt, effort } = await getActiveRuntime();
  if (rt.def.needsKey && !rt.apiKey) throw new Error(`Chưa có API key cho ${rt.def.label}. Mở Cài đặt AI để nhập key.`);
  if (!rt.model) throw new Error(`Chưa chọn model cho ${rt.def.label}. Bấm ↻ cạnh ô model để tải danh sách rồi chọn.`);
  if (rt.def.kind === 'openai' && !rt.baseURL) throw new Error('Chưa nhập địa chỉ máy chủ AI trong Cài đặt AI.');

  const meta = await projects.readMeta(projectId);
  const system = buildSystemPrompt(meta, await projects.engineManifest(), await loadCatalog());
  const chat = await projects.loadChat(projectId);
  const save = () => projects.saveChat(projectId, chat);

  repairDanglingToolCalls(chat.messages, 'Interrupted before this tool ran.');
  chat.messages.push({
    role: 'user',
    content: buildUserContent(text, await projects.listFiles(projectId), recentErrors, editorContext),
    display: text,
    at: Date.now(),
  });
  await save();

  const adapter = adapterFor(rt.def);
  const toolContext = { projectId, runPreview };
  const outcome = { filesChanged: false, needsReload: false };
  let truncations = 0;

  const notice = async (noticeText) => {
    chat.messages.push({ role: 'notice', text: noticeText });
    emit({ type: 'notice', text: noticeText });
    await save();
  };

  try {
    for (let step = 0; ; step++) {
      if (step >= MAX_STEPS) {
        await notice('AI đã làm khá nhiều bước liên tiếp nên tạm dừng. Gửi "tiếp tục" nếu bạn muốn AI làm tiếp.');
        break;
      }
      emit({ type: 'assistant_start' });
      const result = await adapter.complete({ rt, system, tools: TOOLS, history: chat.messages, effort, signal, emit });
      if (result.usage) emit({ type: 'usage', ...result.usage });

      if (result.stopReason === 'refusal') {
        // Nội dung dở dang của lượt bị từ chối không được coi là câu trả lời; không lưu vào lịch sử.
        emit({ type: 'assistant_reset' });
        const category = result.refusalCategory ? ` (nhóm: ${result.refusalCategory})` : '';
        await notice(`Model đã từ chối yêu cầu này${category}. Hãy thử diễn đạt khác, hoặc chọn model khác.`);
        break;
      }

      chat.messages.push({ ...result.message, at: Date.now() });
      await save();
      if (result.stopReason === 'pause') continue;

      const calls = result.message.toolCalls;
      if (!calls.length) {
        if (result.stopReason === 'max_tokens') await notice('Câu trả lời bị cắt vì quá dài. Gửi "tiếp tục" để AI viết tiếp.');
        break;
      }

      const truncated = result.stopReason === 'max_tokens';
      if (truncated && ++truncations > 2) {
        repairDanglingToolCalls(chat.messages, 'Not run: the response was cut off at the output limit.');
        await notice('AI liên tục viết quá dài trong một lần. Hãy yêu cầu AI chia nhỏ công việc.');
        break;
      }

      const results = [];
      for (const call of calls) {
        let outcomeOfCall;
        if (signal.aborted) {
          outcomeOfCall = { output: 'Cancelled by the user before this tool ran.', isError: true };
        } else if (truncated) {
          // Input của tool có thể đã bị cắt cụt -> tuyệt đối không chạy.
          outcomeOfCall = {
            output: 'Not run: your response hit the output limit, so this tool call may be incomplete. Retry in smaller pieces (split large files into several modules).',
            isError: true,
          };
        } else if (call.invalid !== undefined) {
          outcomeOfCall = { output: JSON.stringify({ INVALID_JSON: call.invalid }), isError: true };
        } else {
          const problem = validateToolInput(call.name, call.input);
          if (problem) {
            outcomeOfCall = { output: JSON.stringify({ INVALID_INPUT: problem, received: JSON.stringify(call.input).slice(0, 2000) }), isError: true };
          } else {
            emit({ type: 'tool_start', id: call.id, name: call.name, target: toolTarget(call.name, call.input) });
            outcomeOfCall = await executeTool(toolContext, call.name, call.input);
            if (outcomeOfCall.changed) {
              outcome.filesChanged = true;
              outcome.needsReload = true;
              emit({ type: 'file_changed', path: outcomeOfCall.changed });
            }
            if (outcomeOfCall.ranGame) outcome.needsReload = false;
          }
        }
        emit({
          type: 'tool_end',
          id: call.id,
          name: call.name,
          target: toolTarget(call.name, call.input),
          isError: Boolean(outcomeOfCall.isError),
          summary: outcomeOfCall.output.slice(0, 600),
        });
        results.push({ id: call.id, name: call.name, output: outcomeOfCall.output, isError: Boolean(outcomeOfCall.isError) });
      }
      chat.messages.push({ role: 'tool', results });
      await save();
      if (signal.aborted) break;
    }
  } catch (err) {
    if (repairDanglingToolCalls(chat.messages, 'Interrupted before this tool ran.')) await save();
    if (!signal.aborted) throw new Error(describeError(err, rt));
  }

  if (signal.aborted) await notice('Đã dừng theo yêu cầu của bạn.');
  return outcome;
}

/** Chuyển lịch sử đã lưu thành danh sách mục hiển thị cho khung chat. */
export function transcriptForUi(chat) {
  const items = [];
  const toolItems = new Map();
  for (const message of chat.messages) {
    if (message.role === 'user') {
      items.push({ kind: 'user', text: message.display ?? message.content });
    } else if (message.role === 'assistant') {
      if (message.text?.trim()) items.push({ kind: 'assistant', text: message.text });
      for (const call of message.toolCalls ?? []) {
        const item = { kind: 'tool', id: call.id, name: call.name, target: toolTarget(call.name, call.input), status: 'done', isError: false };
        toolItems.set(call.id, item);
        items.push(item);
      }
    } else if (message.role === 'tool') {
      for (const result of message.results) {
        const item = toolItems.get(result.id);
        if (item) {
          item.isError = Boolean(result.isError);
          item.summary = result.output.slice(0, 600);
        }
      }
    } else if (message.role === 'notice') {
      items.push({ kind: 'notice', text: message.text });
    }
  }
  return items;
}
