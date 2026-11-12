// Bộ công cụ mà AI dùng để làm việc trên dự án game. Định nghĩa trung lập với nhà cung cấp:
// mỗi bộ kết nối tự chuyển sang định dạng tool của API tương ứng.
// Mô tả viết bằng tiếng Anh vì đây là văn bản dành cho model đọc.
import { formatBytes } from '../util.js';
import * as projects from '../projects.js';

const MAX_READ_CHARS = 120_000;

export const TOOLS = [
  {
    name: 'list_files',
    description:
      'List the files of the game project with their sizes. Without arguments it lists everything except the read-only engine folder lib/. Pass `path` to list a single folder instead; this also works inside lib/ (for example "lib/three/addons/controls" to see which Three.js addons ship with the project).',
    parameters: {
      type: 'object',
      properties: { path: { type: 'string', description: 'Optional folder to list, relative to the project root.' } },
      required: [],
    },
  },
  {
    name: 'read_file',
    description:
      'Read a text file from the project (code, JSON, SVG, shaders). Read a file before changing it unless you wrote it earlier in this conversation and nothing has touched it since.',
    parameters: {
      type: 'object',
      properties: { path: { type: 'string', description: 'File path relative to the project root, e.g. "src/main.js".' } },
      required: ['path'],
    },
  },
  {
    name: 'write_file',
    description:
      'Create a text file or replace its whole content. Use it for new files and for rewrites that touch most of a file. Parent folders are created automatically. Not for binary files, and not for lib/ (read-only).',
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'File path relative to the project root.' },
        content: { type: 'string', description: 'The complete new content of the file.' },
      },
      required: ['path', 'content'],
    },
  },
  {
    name: 'edit_file',
    description:
      'Replace one exact piece of text in an existing file. `old_text` must match the file character for character (including indentation) and must occur exactly once, so include enough surrounding lines to make it unique. Prefer this over write_file for small changes.',
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'File path relative to the project root.' },
        old_text: { type: 'string', description: 'The exact text to replace.' },
        new_text: { type: 'string', description: 'The text to put in its place.' },
      },
      required: ['path', 'old_text', 'new_text'],
    },
  },
  {
    name: 'delete_file',
    description: 'Delete a file from the project that the game no longer needs.',
    parameters: {
      type: 'object',
      properties: { path: { type: 'string', description: 'File path relative to the project root.' } },
      required: ['path'],
    },
  },
  {
    name: 'run_game',
    description:
      'Reload the live preview and return what the game printed to the console while starting up: logs, warnings, uncaught errors, and files that failed to load. Call this after changing code to confirm the game still starts, and fix what it reports.',
    parameters: {
      type: 'object',
      properties: {
        wait_seconds: { type: 'number', description: 'How long to watch the console after the page loads (1-10). Default 3.' },
      },
      required: [],
    },
  },
];

const toolByName = new Map(TOOLS.map((tool) => [tool.name, tool]));

/** Kiểm tra input do model sinh ra theo schema của tool. Trả về chuỗi lỗi, hoặc null nếu hợp lệ. */
export function validateToolInput(name, input) {
  const tool = toolByName.get(name);
  if (!tool) return `Unknown tool "${name}". Available tools: ${TOOLS.map((t) => t.name).join(', ')}.`;
  if (input === null || typeof input !== 'object' || Array.isArray(input)) return 'Tool input must be a JSON object.';
  for (const key of tool.parameters.required) {
    if (!(key in input)) return `Missing required parameter "${key}".`;
  }
  for (const [key, schema] of Object.entries(tool.parameters.properties)) {
    if (key in input && input[key] !== null && typeof input[key] !== schema.type) {
      return `Parameter "${key}" must be a ${schema.type}.`;
    }
  }
  return null;
}

/**
 * Chạy một tool. `ctx`: { projectId, runPreview(waitMs) }.
 * Trả về { output, isError, changed? } - `changed` là đường dẫn file vừa bị sửa/xoá.
 */
export async function executeTool(ctx, name, input) {
  try {
    switch (name) {
      case 'list_files': {
        const files = await projects.listFiles(ctx.projectId, input.path ?? '');
        if (!files.length) return { output: 'No files.' };
        return { output: files.map((f) => `${f.path} (${formatBytes(f.size)})`).join('\n') };
      }
      case 'read_file': {
        const text = await projects.readText(ctx.projectId, input.path);
        if (text.length > MAX_READ_CHARS) {
          return { output: `${text.slice(0, MAX_READ_CHARS)}\n\n[File truncated: showing the first ${MAX_READ_CHARS} of ${text.length} characters.]` };
        }
        return { output: text || '(empty file)' };
      }
      case 'write_file': {
        const written = await projects.writeText(ctx.projectId, input.path, input.content);
        return { output: `Wrote ${written.path} (${formatBytes(written.size)}).`, changed: written.path };
      }
      case 'edit_file': {
        const text = await projects.readText(ctx.projectId, input.path);
        if (!input.old_text) return { output: 'old_text must not be empty.', isError: true };
        const count = text.split(input.old_text).length - 1;
        if (count === 0) return { output: 'old_text was not found in the file. Read the file again and copy the exact text.', isError: true };
        if (count > 1) return { output: `old_text occurs ${count} times. Include more surrounding lines so it matches exactly once.`, isError: true };
        // Dùng hàm thay thế để ký tự "$" trong new_text không bị hiểu là mẫu thay thế đặc biệt.
        const written = await projects.writeText(ctx.projectId, input.path, text.replace(input.old_text, () => input.new_text));
        return { output: `Edited ${written.path}.`, changed: written.path };
      }
      case 'delete_file': {
        const removed = await projects.removeFile(ctx.projectId, input.path);
        return { output: `Deleted ${removed.path}.`, changed: removed.path };
      }
      case 'run_game': {
        const seconds = Math.min(10, Math.max(1, Number(input.wait_seconds) || 3));
        return { output: await ctx.runPreview(seconds * 1000), ranGame: true };
      }
      default:
        return { output: `Unknown tool "${name}".`, isError: true };
    }
  } catch (err) {
    return { output: err instanceof Error ? err.message : String(err), isError: true };
  }
}
