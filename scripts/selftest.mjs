#!/usr/bin/env node
// Kiểm thử toàn bộ app: `npm test`
// Dựng hai máy chủ AI giả (chuẩn Anthropic và chuẩn OpenAI) rồi chạy TG Studio ngoài màn hình,
// để selftest-runner.js điều khiển giao diện: tạo game 2D/3D, chat với AI, chạy thử, xuất game.
// Không tốn tiền API và không cần mạng.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const log = []; // mọi yêu cầu mà hai máy chủ giả nhận được, runner đọc qua GET /__log

function readBody(req) {
  return new Promise((resolve) => {
    let data = '';
    req.on('data', (chunk) => (data += chunk));
    req.on('end', () => resolve(data));
  });
}
const json = (res, status, body) => {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
};
const sseHeaders = (res) => res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' });

// ---------------- Máy chủ giả chuẩn OpenAI Chat Completions ----------------
function openaiChunk(delta, finish = null) {
  return `data: ${JSON.stringify({ id: 'c1', object: 'chat.completion.chunk', created: 1, model: 'mock-model', choices: [{ index: 0, delta, finish_reason: finish }] })}\n\n`;
}
async function openaiHandler(req, res, url, body) {
  if (req.method === 'GET' && url.pathname === '/v1/models') {
    return json(res, 200, { object: 'list', data: [{ id: 'mock-model', object: 'model' }, { id: 'mock-model-2', object: 'model' }] });
  }
  if (req.method === 'POST' && url.pathname === '/v1/chat/completions') {
    const lastUser = body.messages.findLastIndex((m) => m.role === 'user');
    const toolCount = body.messages.slice(lastUser).filter((m) => m.role === 'tool').length;
    sseHeaders(res);
    if (toolCount === 0) {
      res.write(openaiChunk({ role: 'assistant', content: 'Tôi sẽ giảm trọng lực của màn này. ' }));
      const args = JSON.stringify({ path: 'game.json', old_text: '"gravity": 1100', new_text: '"gravity": 900' });
      res.write(openaiChunk({ tool_calls: [{ index: 0, id: 'call_edit', type: 'function', function: { name: 'edit_file', arguments: '' } }] }));
      for (let i = 0; i < args.length; i += 50) res.write(openaiChunk({ tool_calls: [{ index: 0, function: { arguments: args.slice(i, i + 50) } }] }));
      res.write(openaiChunk({}, 'tool_calls'));
    } else if (toolCount === 1) {
      res.write(openaiChunk({ tool_calls: [{ index: 0, id: 'call_run', type: 'function', function: { name: 'run_game', arguments: '{"wait_seconds": 1}' } }] }));
      res.write(openaiChunk({}, 'tool_calls'));
    } else {
      res.write(openaiChunk({ content: 'Xong rồi! **MOCK_DONE_OPENAI**' }));
      res.write(openaiChunk({}, 'stop'));
    }
    res.end('data: [DONE]\n\n');
    return;
  }
  json(res, 404, { error: { message: 'not found' } });
}

// ---------------- Máy chủ giả chuẩn Anthropic Messages ----------------
const MODEL_INFO = {
  type: 'model',
  id: 'claude-opus-5-5',
  display_name: 'Claude Opus 5.5',
  created_at: '2026-01-01T00:00:00Z',
  max_input_tokens: 1000000,
  max_tokens: 128000,
  capabilities: {
    thinking: { supported: true, types: { adaptive: { supported: true }, enabled: { supported: false } } },
    effort: { supported: true, low: { supported: true }, medium: { supported: true }, high: { supported: true }, xhigh: { supported: true }, max: { supported: true } },
  },
};
let rejectedFallbacks = false;
function sse(res, type, data) {
  res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`);
}
function anthropicMessage(res, blocks, stopReason) {
  sseHeaders(res);
  sse(res, 'message_start', {
    message: { id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-opus-5-5', content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1200, output_tokens: 1, cache_read_input_tokens: 800 } },
  });
  blocks.forEach((block, index) => {
    if (block.type === 'thinking') {
      sse(res, 'content_block_start', { index, content_block: { type: 'thinking', thinking: '', signature: '' } });
      sse(res, 'content_block_delta', { index, delta: { type: 'thinking_delta', thinking: block.thinking } });
      sse(res, 'content_block_delta', { index, delta: { type: 'signature_delta', signature: block.signature } });
    } else if (block.type === 'text') {
      sse(res, 'content_block_start', { index, content_block: { type: 'text', text: '' } });
      sse(res, 'content_block_delta', { index, delta: { type: 'text_delta', text: block.text } });
    } else if (block.type === 'tool_use') {
      sse(res, 'content_block_start', { index, content_block: { type: 'tool_use', id: block.id, name: block.name, input: {} } });
      const args = JSON.stringify(block.input);
      for (let i = 0; i < args.length; i += 20) sse(res, 'content_block_delta', { index, delta: { type: 'input_json_delta', partial_json: args.slice(i, i + 20) } });
    }
    sse(res, 'content_block_stop', { index });
  });
  sse(res, 'message_delta', { delta: { stop_reason: stopReason, stop_sequence: null }, usage: { output_tokens: 60 } });
  sse(res, 'message_stop', {});
  res.end();
}
async function anthropicHandler(req, res, url, body) {
  // SDK gửi key qua "Authorization: Bearer" (bản cũ dùng x-api-key) - chấp nhận cả hai.
  const key = req.headers['x-api-key'] ?? String(req.headers.authorization ?? '').replace(/^Bearer /, '');
  if (key !== 'sk-ant-test-key') {
    return json(res, 401, { type: 'error', error: { type: 'authentication_error', message: 'invalid x-api-key' } });
  }
  if (req.method === 'GET' && url.pathname === '/v1/models') {
    return json(res, 200, { data: [MODEL_INFO], has_more: false, first_id: MODEL_INFO.id, last_id: MODEL_INFO.id });
  }
  if (req.method === 'GET' && url.pathname.startsWith('/v1/models/')) return json(res, 200, MODEL_INFO);
  if (req.method === 'POST' && url.pathname === '/v1/messages') {
    // Lần đầu từ chối tham số fallbacks để kiểm tra app tự hạ cấp và thử lại.
    if (body.fallbacks && !rejectedFallbacks) {
      rejectedFallbacks = true;
      return json(res, 400, { type: 'error', error: { type: 'invalid_request_error', message: 'fallbacks: not available for this account' } });
    }
    const last = body.messages.at(-1);
    const isToolResult = Array.isArray(last.content) && last.content.some((b) => b.type === 'tool_result');
    if (!isToolResult) {
      return anthropicMessage(res, [
        { type: 'thinking', thinking: 'Plan the edit', signature: 'SIG_MOCK_123' },
        { type: 'text', text: 'Tôi sẽ thêm code chạy mỗi khung hình. ' },
        { type: 'tool_use', id: 'toolu_edit1', name: 'edit_file', input: { path: 'src/scripts.js', old_text: '// export function onUpdate(ctx, dt) {}', new_text: "export function onUpdate(ctx) { ctx.state.data.mock = 'MOCK_SCRIPT $& ok'; }" } },
      ], 'tool_use');
    }
    return anthropicMessage(res, [{ type: 'text', text: 'Đã sửa xong. MOCK_DONE_ANTHROPIC' }], 'end_turn');
  }
  json(res, 404, { type: 'error', error: { type: 'not_found_error', message: 'not found' } });
}

function startMock(name, handler) {
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    if (url.pathname === '/__log') return json(res, 200, log);
    const raw = await readBody(req);
    let body = {};
    try {
      body = raw ? JSON.parse(raw) : {};
    } catch {
      // không phải JSON
    }
    log.push({ server: name, method: req.method, path: url.pathname, query: url.search, headers: req.headers, body });
    try {
      await handler(req, res, url, body);
    } catch (err) {
      json(res, 500, { error: { message: String(err) } });
    }
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

const openaiServer = await startMock('openai', openaiHandler);
const anthropicServer = await startMock('anthropic', anthropicHandler);
const dataDir = process.env.TG_SELFTEST_DIR
  ? path.join(process.env.TG_SELFTEST_DIR, `run-${Date.now()}`)
  : fs.mkdtempSync(path.join(os.tmpdir(), 'tg-selftest-'));
fs.mkdirSync(dataDir, { recursive: true });

const env = {
  ...process.env,
  TG_SELFTEST: path.join(root, 'scripts', 'selftest-runner.js'),
  TG_STUDIO_DATA: dataDir,
  TG_MOCK_OPENAI: `http://127.0.0.1:${openaiServer.address().port}/v1`,
  TG_MOCK_LOG: `http://127.0.0.1:${openaiServer.address().port}/__log`,
  ANTHROPIC_BASE_URL: `http://127.0.0.1:${anthropicServer.address().port}`,
};
delete env.ELECTRON_RUN_AS_NODE;
delete env.ANTHROPIC_API_KEY;
delete env.ANTHROPIC_AUTH_TOKEN;

console.log(`[selftest] Dữ liệu thử: ${dataDir}`);
const electronBinary = createRequire(import.meta.url)('electron');
const child = spawn(electronBinary, [root], { env, stdio: ['ignore', 'pipe', 'pipe'] });
child.stdout.on('data', (d) => process.stdout.write(d));
child.stderr.on('data', (d) => {
  // Bỏ các cảnh báo vô hại của Chromium (driver video, DBus...)
  const text = String(d)
    .split('\n')
    .filter((line) => line.trim() && !/vaapi|libva|dbus|Fontconfig|gpu_init|viz_main|ozone|GLib-GIO|sandbox_linux|bus\.cc/i.test(line))
    .join('\n');
  if (text) process.stderr.write(text + '\n');
});
const timeout = setTimeout(() => {
  console.error('[selftest] Quá thời gian - dừng.');
  child.kill('SIGKILL');
}, 240_000);
child.on('exit', (code) => {
  clearTimeout(timeout);
  openaiServer.close();
  anthropicServer.close();
  process.exit(code ?? 1);
});
