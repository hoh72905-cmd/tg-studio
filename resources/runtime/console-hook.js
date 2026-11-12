// TG Studio chèn file này vào trang game khi xem thử (không bao giờ có trong bản xuất).
// Nó chuyển console và lỗi chưa bắt của game về trình soạn thảo để người dùng và AI nhìn thấy.
(() => {
  if (window.parent === window) return;
  const MAX_LENGTH = 2000;

  const format = (value) => {
    if (typeof value === 'string') return value;
    if (value instanceof Error) return value.stack || `${value.name}: ${value.message}`;
    try {
      const json = JSON.stringify(value);
      return json === undefined ? String(value) : json;
    } catch {
      return String(value);
    }
  };

  const post = (payload) => {
    try {
      window.parent.postMessage({ __tgStudio: true, ...payload }, '*');
    } catch {
      // Trình soạn thảo đã đóng - bỏ qua.
    }
  };
  const send = (level, parts) => post({ type: 'console', level, text: parts.map(format).join(' ').slice(0, MAX_LENGTH) });

  for (const level of ['log', 'info', 'warn', 'error', 'debug']) {
    const original = console[level].bind(console);
    console[level] = (...args) => {
      send(level === 'debug' ? 'log' : level, args);
      original(...args);
    };
  }

  window.addEventListener(
    'error',
    (event) => {
      const target = event.target;
      if (target && target !== window && (target.src || target.href)) {
        send('error', [`Failed to load ${target.src || target.href}`]);
        return;
      }
      const where = event.filename ? ` (${event.filename.replace(location.origin, '')}:${event.lineno}:${event.colno})` : '';
      send('error', [`${event.message}${where}`]);
    },
    true,
  );
  window.addEventListener('unhandledrejection', (event) => send('error', ['Unhandled promise rejection:', event.reason]));
  window.addEventListener('load', () => post({ type: 'loaded' }));
})();
