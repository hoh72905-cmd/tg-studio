// Khung chat với AI: chọn nhà cung cấp/model, hiển thị tiến trình làm việc của AI theo thời gian thực.
import { activeProvider, canConnect, loadModels, onSettings, refreshSettings, store } from './state.js';
import { $, api, attempt, formatBytes, formatTokens, h, renderMarkdown, toast } from './util.js';

const TOOL_UI = {
  list_files: { icon: '📂', label: 'Xem danh sách file' },
  read_file: { icon: '📄', label: 'Đọc' },
  write_file: { icon: '✏️', label: 'Viết' },
  edit_file: { icon: '🔧', label: 'Sửa' },
  delete_file: { icon: '🗑', label: 'Xoá' },
  run_game: { icon: '▶', label: 'Chạy thử game' },
};
const SUGGESTIONS = {
  '2d': [
    'Thêm màn 2 khó hơn: nhiều kẻ địch, bục di chuyển và vực sâu',
    'Rải thêm xu dọc theo các bục nhảy của màn này',
    'Viết hành vi riêng: kẻ địch nhảy lên khi người chơi tới gần',
  ],
  '3d': [
    'Thêm một đoạn đường nhảy qua các bục cao dần tới cổng đích',
    'Rải 10 viên ngọc quanh bản đồ và vài kẻ địch tuần tra',
    'Thêm màn 2 có bẫy gai và kẻ địch đuổi theo',
  ],
};

export function initChat({ getProject, getContext, takeRecentErrors, beforeSend, onFileChanged, onTurnDone, openSettings }) {
  const log = $('#chat-log');
  const input = $('#chat-input');
  const sendBtn = $('#chat-send');
  const usageLabel = $('#chat-usage');
  const providerSel = $('#ai-provider');
  const modelSel = $('#ai-model');
  const modelCustom = $('#ai-model-custom');
  const warning = $('#ai-warning');

  let busy = false;
  let bubble = null; // khung chữ của câu trả lời đang được stream
  let bubbleText = '';
  let renderQueued = false;
  let stepChips = []; // các thẻ tool sinh ra trong lần gọi model hiện tại
  const chips = new Map();
  const thinking = h('div', { class: 'thinking' }, h('span', { class: 'dots' }, h('i'), h('i'), h('i')), h('span'));
  const usage = { input: 0, output: 0 };

  // ---------- hiển thị ----------
  const nearBottom = () => log.scrollHeight - log.scrollTop - log.clientHeight < 90;
  function append(el) {
    const stick = nearBottom();
    if (thinking.isConnected) log.insertBefore(el, thinking);
    else log.append(el);
    if (stick) log.scrollTop = log.scrollHeight;
    return el;
  }
  function showThinking(label = 'AI đang suy nghĩ') {
    thinking.lastChild.textContent = label;
    log.append(thinking);
    log.scrollTop = log.scrollHeight;
  }
  const hideThinking = () => thinking.remove();

  function showWelcome() {
    const project = getProject();
    const suggestions = SUGGESTIONS[project?.type] ?? [];
    log.append(
      h('div', { class: 'welcome' },
        h('div', {}, h('strong', {}, 'Trợ lý AI giúp những việc làm tay mất công.'), h('br'), 'AI đọc và sửa được chính màn chơi bạn đang thiết kế, viết thêm hành vi bằng code, và sửa lỗi. Ví dụ:'),
        h('div', { class: 'suggestions' }, suggestions.map((text) => h('button', { class: 'suggestion', type: 'button', onclick: () => send(text) }, text))),
      ),
    );
  }

  function renderBubble() {
    renderQueued = false;
    if (!bubble) return;
    const stick = nearBottom();
    bubble.replaceChildren(renderMarkdown(bubbleText));
    if (stick) log.scrollTop = log.scrollHeight;
  }
  /** Vẽ nốt phần chữ còn chờ rồi đóng khung chữ hiện tại (lần nhắn chữ sau sẽ mở khung mới). */
  function finishBubble() {
    if (bubble && renderQueued) renderBubble();
    bubble = null;
  }
  function appendText(delta) {
    if (!bubble) {
      bubble = append(h('div', { class: 'msg assistant' }));
      bubbleText = '';
    }
    bubbleText += delta;
    if (!renderQueued) {
      renderQueued = true;
      requestAnimationFrame(renderBubble);
    }
  }

  function chipFor(id, name) {
    let chip = chips.get(id);
    if (!chip) {
      const ui = TOOL_UI[name] ?? { icon: '⚙', label: name };
      chip = h('div', { class: 'tool' },
        h('span', { class: 'icon' }, ui.icon),
        h('span', { class: 'label' }, ui.label),
        h('span', { class: 'target' }),
        h('span', { class: 'state' }),
      );
      chips.set(id, chip);
      stepChips.push(chip);
      append(chip);
    }
    return chip;
  }
  function updateChip(chip, { target, state, status, title }) {
    if (target !== undefined && target) chip.children[2].textContent = target;
    if (state !== undefined) chip.children[3].replaceChildren(state);
    if (title) chip.title = title;
    if (status) {
      chip.classList.remove('done', 'failed');
      if (status !== 'working') chip.classList.add(status);
    }
  }
  const spinner = (text) => h('span', {}, h('span', { class: 'spin' }, '◌'), ` ${text}`);

  function addNotice(text) {
    append(h('div', { class: 'msg notice' }, text));
  }
  function addError(text) {
    append(h('div', { class: 'msg error' }, text));
  }

  function setBusy(value) {
    busy = value;
    sendBtn.textContent = busy ? '■ Dừng' : 'Gửi';
    sendBtn.classList.toggle('primary', !busy);
    sendBtn.classList.toggle('danger', busy);
    providerSel.disabled = modelSel.disabled = busy;
  }

  // ---------- sự kiện từ tiến trình chính ----------
  api.chat.onEvent((event) => {
    switch (event.type) {
      case 'assistant_start':
        finishBubble();
        stepChips = [];
        showThinking();
        break;
      case 'thinking':
        if (!bubble) showThinking();
        break;
      case 'text':
        hideThinking();
        appendText(event.delta);
        break;
      case 'assistant_reset':
        // Lần gọi model vừa rồi bị bỏ (thử lại / bị từ chối): xoá phần dở dang của nó.
        bubble?.remove();
        bubble = null;
        for (const chip of stepChips) chip.remove();
        for (const [id, chip] of chips) if (!chip.isConnected) chips.delete(id);
        stepChips = [];
        break;
      case 'tool_pending':
        hideThinking();
        finishBubble();
        updateChip(chipFor(event.id, event.name), { state: spinner('đang viết'), status: 'working' });
        break;
      case 'tool_progress': {
        const chip = chips.get(event.id);
        if (chip && !chip.classList.contains('done')) updateChip(chip, { state: spinner(formatBytes(event.bytes)) });
        break;
      }
      case 'tool_start':
        hideThinking();
        updateChip(chipFor(event.id, event.name), { target: event.target, state: spinner('đang chạy'), status: 'working' });
        break;
      case 'tool_end':
        updateChip(chipFor(event.id, event.name), {
          target: event.target,
          state: event.isError ? '✕ lỗi' : '✓',
          status: event.isError ? 'failed' : 'done',
          title: event.summary,
        });
        break;
      case 'file_changed':
        onFileChanged(event.path);
        break;
      case 'usage':
        usage.input += event.input;
        usage.output += event.output;
        usageLabel.textContent = `Lượt này: ${formatTokens(usage.input)} token vào · ${formatTokens(usage.output)} ra`;
        break;
      case 'notice':
        hideThinking();
        addNotice(event.text);
        break;
      case 'error':
        hideThinking();
        addError(event.text);
        break;
      case 'done':
        hideThinking();
        setBusy(false);
        finishBubble();
        onTurnDone(event);
        break;
    }
  });

  // ---------- gửi tin nhắn ----------
  async function send(text) {
    const clean = text.trim();
    const project = getProject();
    if (!clean || busy || !project) return;
    if (!activeProvider()?.ready) {
      input.value = clean;
      toast('Hãy kết nối một AI trước khi gửi.');
      openSettings();
      return;
    }
    log.querySelector('.welcome')?.remove();
    append(h('div', { class: 'msg user' }, clean));
    log.scrollTop = log.scrollHeight;
    input.value = '';
    usage.input = usage.output = 0;
    usageLabel.textContent = '';
    setBusy(true);
    showThinking();
    try {
      await beforeSend?.();
      await api.chat.send(project.id, clean, takeRecentErrors(), getContext?.() ?? '');
    } catch (err) {
      hideThinking();
      addError(err.message);
      setBusy(false);
      onTurnDone({ filesChanged: false, needsReload: false });
    }
  }

  sendBtn.addEventListener('click', () => (busy ? api.chat.stop() : send(input.value)));
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      if (!busy) send(input.value);
    }
  });
  $('#chat-new').addEventListener('click', async () => {
    const project = getProject();
    if (!project || busy) return;
    if (!log.querySelector('.msg')) return;
    if (!confirm('Bắt đầu cuộc trò chuyện mới?\n\nLịch sử chat sẽ bị xoá; các file game vẫn giữ nguyên và AI sẽ đọc lại chúng khi cần.')) return;
    await attempt(() => api.chat.reset(project.id));
    load([], false);
  });

  // ---------- chọn nhà cung cấp & model ----------
  function renderModels() {
    const provider = activeProvider();
    const models = store.modelLists.get(provider.id) ?? [];
    const options = [];
    if (!provider.model) options.push(h('option', { value: '', disabled: true }, models.length ? 'Chọn model…' : 'Chưa có danh sách - bấm ↻'));
    else if (!models.some((m) => m.id === provider.model)) options.push(h('option', { value: provider.model }, provider.model));
    for (const model of models) options.push(h('option', { value: model.id }, model.label));
    options.push(h('option', { value: '__custom__' }, '✎ Nhập tên model khác…'));
    modelSel.replaceChildren(...options);
    modelSel.value = provider.model || '';
  }

  function renderWarning() {
    const provider = activeProvider();
    warning.replaceChildren();
    if (provider.ready) {
      warning.hidden = true;
      return;
    }
    const openLink = h('a', { onclick: openSettings }, 'Mở Cài đặt AI');
    if (provider.needsKey && !provider.hasKey) warning.append(`Chưa có API key cho ${provider.label}. `, openLink);
    else if (provider.kind === 'openai' && !provider.baseURL) warning.append('Chưa nhập địa chỉ máy chủ AI. ', openLink);
    else warning.append('Chưa chọn model. Bấm ↻ để tải danh sách model rồi chọn một cái.');
    warning.hidden = false;
  }

  async function ensureModels({ force = false, quiet = true } = {}) {
    const provider = activeProvider();
    if (!canConnect(provider)) return;
    try {
      const models = await loadModels(provider.id, { force });
      // Chỉ có đúng một model (thường gặp với Ollama) thì chọn luôn cho người dùng.
      if (!provider.model && models.length === 1) {
        await api.settings.patchProvider(provider.id, { model: models[0].id });
        await refreshSettings();
        return;
      }
      if (activeProvider().id === provider.id) renderModels();
      if (!quiet) toast(models.length ? `Đã tải ${models.length} model.` : 'Máy chủ không trả về model nào.');
    } catch (err) {
      if (!quiet) toast(err.message, { bad: true, ms: 8000 });
    }
  }

  onSettings((settings) => {
    providerSel.replaceChildren(...settings.providers.map((p) => h('option', { value: p.id }, `${p.ready ? '● ' : '○ '}${p.label}`)));
    providerSel.value = settings.activeProvider;
    renderModels();
    renderWarning();
  });
  providerSel.addEventListener('change', async () => {
    await attempt(() => api.settings.setActive(providerSel.value));
    await refreshSettings();
    ensureModels();
  });
  modelSel.addEventListener('change', async () => {
    if (modelSel.value === '__custom__') {
      modelSel.hidden = true;
      modelCustom.hidden = false;
      modelCustom.value = activeProvider().model;
      modelCustom.focus();
      return;
    }
    await attempt(() => api.settings.patchProvider(activeProvider().id, { model: modelSel.value }));
    await refreshSettings();
  });
  async function finishCustomModel(commit) {
    if (modelCustom.hidden) return;
    const value = modelCustom.value.trim();
    modelCustom.hidden = true;
    modelSel.hidden = false;
    if (commit && value) await attempt(() => api.settings.patchProvider(activeProvider().id, { model: value }));
    await refreshSettings();
  }
  modelCustom.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') finishCustomModel(true);
    if (event.key === 'Escape') finishCustomModel(false);
  });
  modelCustom.addEventListener('blur', () => finishCustomModel(true));
  $('#ai-refresh').addEventListener('click', () => {
    if (!canConnect(activeProvider())) return openSettings();
    ensureModels({ force: true, quiet: false });
  });

  // ---------- nạp một dự án ----------
  function load(transcript, isBusy) {
    log.replaceChildren();
    chips.clear();
    bubble = null;
    usageLabel.textContent = '';
    for (const item of transcript) {
      if (item.kind === 'user') log.append(h('div', { class: 'msg user' }, item.text));
      else if (item.kind === 'assistant') log.append(h('div', { class: 'msg assistant' }, renderMarkdown(item.text)));
      else if (item.kind === 'notice') log.append(h('div', { class: 'msg notice' }, item.text));
      else if (item.kind === 'tool') {
        updateChip(chipFor(item.id, item.name), {
          target: item.target,
          state: item.isError ? '✕ lỗi' : '✓',
          status: item.isError ? 'failed' : 'done',
          title: item.summary,
        });
      }
    }
    stepChips = [];
    if (!transcript.length) showWelcome();
    setBusy(Boolean(isBusy));
    if (isBusy) showThinking();
    log.scrollTop = log.scrollHeight;
    ensureModels();
  }

  return {
    load,
    send,
    isBusy: () => busy,
    setDraft(text) {
      input.value = text;
      input.focus();
    },
    refreshModels: () => ensureModels(),
  };
}
