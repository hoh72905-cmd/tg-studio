// Tiện ích giao diện nhỏ cho trình biên tập.

export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'value') el.value = v;
    else if (k === 'checked') el.checked = Boolean(v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...children.flat().filter((c) => c != null && c !== false));
  return el;
}

/** Ô nhập gắn với obj[key]; gọi onChange khi sửa. */
export function bound(obj, key, onChange, { type = 'text', min, max, step, options, parse } = {}) {
  let el;
  if (options) {
    el = h('select', {}, ...Object.entries(options).map(([v, label]) => h('option', { value: v }, label)));
    el.value = obj[key] ?? '';
  } else if (type === 'checkbox') {
    el = h('input', { type, checked: obj[key] });
  } else if (type === 'textarea') {
    el = h('textarea', { rows: 3 });
    el.value = obj[key] ?? '';
  } else {
    el = h('input', { type, min, max, step, value: obj[key] ?? '' });
  }
  const read = () => {
    if (type === 'checkbox') return el.checked;
    if (type === 'number' || type === 'range') {
      const n = Number(el.value);
      return Number.isFinite(n) ? n : obj[key];
    }
    return parse ? parse(el.value) : el.value;
  };
  el.addEventListener(type === 'checkbox' || options ? 'change' : 'input', () => {
    obj[key] = read();
    onChange(key);
  });
  return el;
}

export const field = (label, control, hint) => h('label', { class: 'field' }, h('span', {}, label), control, hint && h('small', { class: 'muted' }, hint));
export const row = (...children) => h('div', { class: 'row' }, ...children);
export const card = (title, ...children) => h('section', { class: 'card' }, title && h('h3', {}, title), ...children);

// ---------------------------------------------------------------- mẫu câu có chỗ [ ... ] để thay (dùng cho các ô AI)
/** Phím Tab trong ô nhập: chọn chỗ [ ... ] tiếp theo để gõ đè (Shift+Tab: từ đầu). */
export function slotKeys(el) {
  el.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab') return;
    const i = el.value.indexOf('[', e.shiftKey ? 0 : el.selectionEnd);
    const j = i >= 0 ? el.value.indexOf(']', i) : -1;
    if (i < 0 || j < 0) return;
    e.preventDefault();
    el.setSelectionRange(i, j + 1);
  });
  return el;
}
/** Chọn chỗ [ ... ] đầu tiên để người dùng gõ đè ngay. */
export function selectFirstSlot(el) {
  if (!el) return;
  el.focus();
  const i = el.value.indexOf('[');
  if (i >= 0) el.setSelectionRange(i, el.value.indexOf(']', i) + 1);
}
/** Còn chỗ [ ... ] chưa thay? Hỏi trước khi gửi cho AI. */
export const slotsOk = (text) => !/\[[^\]]*\]/.test(text) || confirm('Còn chỗ [trong ngoặc vuông] chưa thay bằng ý của bạn. Vẫn gửi cho AI?');
