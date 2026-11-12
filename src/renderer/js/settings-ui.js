// Hộp thoại "Cài đặt AI": nhập API key, địa chỉ máy chủ, thử kết nối, chọn AI đang dùng.
import { loadModels, refreshSettings, store } from './state.js';
import { $, api, attempt, h } from './util.js';

const PRICING = {
  paid: { text: 'Trả phí theo lượng dùng', cls: 'paid' },
  'free-tier': { text: 'Có hạn mức miễn phí', cls: 'free' },
  local: { text: 'Miễn phí · chạy trên máy bạn', cls: 'free' },
  mixed: { text: 'Có model miễn phí', cls: 'free' },
  custom: { text: 'Tuỳ chỉnh', cls: '' },
};
const EFFORT_LABELS = {
  low: 'Thấp - nhanh và rẻ nhất',
  medium: 'Vừa - khuyên dùng',
  high: 'Cao - kỹ hơn, tốn hơn',
  xhigh: 'Rất cao - cho việc khó',
};

let onClosed = () => {};

function providerCard(provider) {
  const result = h('div', { class: 'result' });
  const setResult = (text, ok) => {
    result.textContent = text;
    result.className = `result ${ok ? 'ok' : 'bad'}`;
  };

  async function test() {
    setResult('Đang kiểm tra kết nối…', true);
    try {
      const models = await loadModels(provider.id, { force: true });
      setResult(`✓ Kết nối được - có ${models.length} model. Đóng hộp thoại rồi chọn model ở đầu khung chat.`, true);
    } catch (err) {
      setResult(`✕ ${err.message}`, false);
    }
  }

  const rows = [];
  if (provider.needsKey || provider.optionalKey) {
    const keyInput = h('input', {
      type: 'password',
      autocomplete: 'off',
      spellcheck: false,
      placeholder: provider.hasKey ? `Đã lưu key ${provider.keyHint} - dán key mới để thay` : `Dán API key của ${provider.label} vào đây`,
    });
    const saveKey = async () => {
      const value = keyInput.value.trim();
      if (!value) return;
      await attempt(() => api.settings.setKey(provider.id, value));
      keyInput.value = '';
      keyInput.placeholder = `Đã lưu key …${value.slice(-4)} - dán key mới để thay`;
      await refreshSettings();
      await test();
    };
    keyInput.addEventListener('keydown', (event) => event.key === 'Enter' && saveKey());
    rows.push(
      h('div', { class: 'row' },
        keyInput,
        h('button', { class: 'btn primary', type: 'button', onclick: saveKey }, 'Lưu key'),
        provider.hasKey &&
          h('button', {
            class: 'btn ghost',
            type: 'button',
            onclick: async () => {
              await attempt(() => api.settings.setKey(provider.id, ''));
              store.modelLists.delete(provider.id);
              await refreshSettings();
              render();
            },
          }, 'Xoá key'),
      ),
    );
  }
  if (provider.editableBaseURL) {
    const urlInput = h('input', { type: 'text', value: provider.baseURL, placeholder: 'http://127.0.0.1:1234/v1', spellcheck: false });
    const saveUrl = async () => {
      if (urlInput.value.trim() === provider.baseURL) return;
      const saved = await attempt(async () => {
        await api.settings.patchProvider(provider.id, { baseURL: urlInput.value });
        return true;
      });
      if (!saved) return;
      store.modelLists.delete(provider.id);
      provider.baseURL = urlInput.value.trim();
      await refreshSettings();
    };
    urlInput.addEventListener('blur', saveUrl);
    urlInput.addEventListener('keydown', (event) => event.key === 'Enter' && saveUrl().then(test));
    rows.push(h('div', { class: 'row' }, h('span', { class: 'hint' }, 'Địa chỉ máy chủ'), urlInput));
  }

  const isActive = store.settings.activeProvider === provider.id;
  const pricing = PRICING[provider.pricing];
  return h('div', { class: `provider${isActive ? ' active' : ''}`, dataset: { provider: provider.id } },
    h('div', { class: 'provider-head' },
      h('strong', {}, provider.label),
      h('span', { class: `badge ${pricing.cls}` }, pricing.text),
      isActive && h('span', { class: 'badge' }, 'Đang dùng'),
      h('div', { class: 'spacer' }),
      provider.keyUrl &&
        h('button', { class: 'link', type: 'button', onclick: () => attempt(() => api.app.openExternal(provider.keyUrl)) },
          provider.needsKey ? 'Lấy API key ↗' : 'Tải về ↗'),
    ),
    h('div', { class: 'blurb' }, provider.blurb),
    rows,
    h('div', { class: 'row' },
      h('button', { class: 'btn small', type: 'button', onclick: test }, 'Kiểm tra kết nối'),
      !isActive &&
        h('button', {
          class: 'btn small',
          type: 'button',
          onclick: async () => {
            await attempt(() => api.settings.setActive(provider.id));
            await refreshSettings();
            render();
          },
        }, 'Dùng AI này'),
    ),
    result,
  );
}

function render() {
  const settings = store.settings;
  const effortSelect = h('select', {
    onchange: async (event) => {
      await attempt(() => api.settings.setEffort(event.target.value));
      await refreshSettings();
    },
  }, settings.effortLevels.map((level) => h('option', { value: level }, EFFORT_LABELS[level] ?? level)));
  effortSelect.value = settings.effort;

  $('#settings-body').replaceChildren(
    h('div', { class: 'explain' },
      h('strong', {}, 'Miễn phí hay trả phí? Bạn tự chọn, và trả trực tiếp cho hãng AI.'),
      h('ul', {},
        h('li', {}, h('strong', {}, 'Miễn phí: '), 'Gemini (hạn mức miễn phí của Google AI Studio), Ollama (AI chạy bằng GPU/CPU của chính máy bạn), hoặc các model có đuôi ":free" trên OpenRouter.'),
        h('li', {}, h('strong', {}, 'Trả phí: '), 'mua credit API trực tiếp từ Anthropic (Claude) hoặc OpenAI (ChatGPT) rồi dán API key vào đây. Tính tiền theo lượng dùng, không qua trung gian.'),
        h('li', {}, 'Gói thuê bao ChatGPT Plus / Claude Pro là cho ứng dụng chat của hãng, không kèm quyền dùng API. Công cụ bên ngoài như TG Studio cần API key.'),
        h('li', {}, settings.keysEncrypted
          ? 'API key được mã hoá bằng kho khoá của hệ điều hành, lưu trên máy bạn và chỉ gửi tới đúng hãng đó.'
          : 'Máy này không có kho khoá hệ điều hành nên API key được lưu dạng thường trong thư mục cài đặt của app. Key chỉ gửi tới đúng hãng đó.'),
      ),
    ),
    ...settings.providers.map(providerCard),
    h('div', { class: 'provider' },
      h('div', { class: 'setting-row' },
        h('label', {}, h('strong', {}, 'Mức suy luận của Claude'), h('div', { class: 'blurb' }, 'Cao hơn thì AI nghĩ kỹ hơn nhưng chậm và tốn token hơn. Chỉ áp dụng cho các model Claude có hỗ trợ.')),
        effortSelect,
      ),
    ),
  );
}

export function initSettings({ onClose }) {
  onClosed = onClose;
  const dialog = $('#settings-dialog');
  dialog.addEventListener('close', () => onClosed());
  for (const d of document.querySelectorAll('dialog')) {
    d.querySelector('[data-close]')?.addEventListener('click', () => d.close());
    // Bấm ra vùng tối bên ngoài để đóng.
    d.addEventListener('mousedown', (event) => event.target === d && d.close());
  }
}

export async function openSettings() {
  await refreshSettings();
  render();
  $('#settings-dialog').showModal();
}
