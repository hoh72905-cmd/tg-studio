// Tiện ích dùng chung cho giao diện.
export const api = window.tg;
export const $ = (selector, root = document) => root.querySelector(selector);

/** Tạo phần tử DOM: h('button', { class: 'btn', onclick: fn }, 'Chữ', phầnTửCon) */
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props ?? {})) {
    if (value == null) continue;
    if (key === 'class') el.className = value;
    else if (key === 'dataset') Object.assign(el.dataset, value);
    else if (key.startsWith('on') && typeof value === 'function') el.addEventListener(key.slice(2), value);
    else if (key in el && key !== 'list') el[key] = value;
    else if (value !== false) el.setAttribute(key, value === true ? '' : value);
  }
  el.append(...children.flat().filter((child) => child != null && child !== false));
  return el;
}

export function toast(message, { bad = false, ms = 4500 } = {}) {
  const el = h('div', { class: `toast${bad ? ' bad' : ''}` }, message);
  $('#toasts').append(el);
  setTimeout(() => el.remove(), ms);
}

/** Bọc một thao tác bất đồng bộ: báo lỗi bằng toast thay vì để lỗi rơi mất. */
export async function attempt(action) {
  try {
    return await action();
  } catch (err) {
    toast(err.message || String(err), { bad: true, ms: 7000 });
    return undefined;
  }
}

export function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function formatTokens(n) {
  return n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n);
}

export function timeAgo(timestamp) {
  if (!timestamp) return '';
  const minutes = Math.round((Date.now() - timestamp) / 60000);
  if (minutes < 1) return 'vừa xong';
  if (minutes < 60) return `${minutes} phút trước`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} giờ trước`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days} ngày trước`;
  return new Date(timestamp).toLocaleDateString('vi-VN');
}

// ---- Markdown rút gọn cho câu trả lời của AI ----
// Chỉ tạo nút DOM bằng createElement/textContent (không dùng innerHTML) nên văn bản của AI
// không thể chèn mã vào giao diện.

function renderInline(text) {
  const nodes = [];
  const pattern = /(`[^`\n]+`)|(\*\*[^*\n]+\*\*)|(\*[^*\s][^*\n]*\*)/g;
  let last = 0;
  for (const match of text.matchAll(pattern)) {
    if (match.index > last) nodes.push(text.slice(last, match.index));
    const token = match[0];
    if (token.startsWith('`')) nodes.push(h('code', {}, token.slice(1, -1)));
    else if (token.startsWith('**')) nodes.push(h('strong', {}, token.slice(2, -2)));
    else nodes.push(h('em', {}, token.slice(1, -1)));
    last = match.index + token.length;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

export function renderMarkdown(source) {
  const fragment = document.createDocumentFragment();
  const lines = source.replace(/\r\n/g, '\n').split('\n');
  let paragraph = [];
  let list = null;

  const flushParagraph = () => {
    if (!paragraph.length) return;
    const p = h('p');
    paragraph.forEach((line, index) => {
      if (index) p.append(h('br'));
      p.append(...renderInline(line));
    });
    fragment.append(p);
    paragraph = [];
  };
  const flushList = () => {
    if (list) fragment.append(list);
    list = null;
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.trimStart().startsWith('```')) {
      flushParagraph();
      flushList();
      const code = [];
      for (i++; i < lines.length && !lines[i].trimStart().startsWith('```'); i++) code.push(lines[i]);
      fragment.append(h('pre', {}, h('code', {}, code.join('\n'))));
      continue;
    }
    const heading = line.match(/^#{1,6}\s+(.*)$/);
    const bullet = line.match(/^\s*[-*•]\s+(.*)$/);
    const numbered = line.match(/^\s*\d+[.)]\s+(.*)$/);
    if (heading) {
      flushParagraph();
      flushList();
      fragment.append(h('h3', {}, ...renderInline(heading[1])));
    } else if (bullet || numbered) {
      flushParagraph();
      const tag = bullet ? 'UL' : 'OL';
      if (list && list.tagName !== tag) flushList();
      list ??= document.createElement(tag);
      list.append(h('li', {}, ...renderInline((bullet || numbered)[1])));
    } else if (!line.trim()) {
      flushParagraph();
      flushList();
    } else {
      flushList();
      paragraph.push(line);
    }
  }
  flushParagraph();
  flushList();
  return fragment;
}
