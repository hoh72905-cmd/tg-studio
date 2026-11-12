// Thư viện tài nguyên dùng chung: duyệt các bộ đã tải (hàng nghìn nhân vật), chọn và đưa vào game;
// tìm / tải thêm bộ dữ liệu từ Kaggle (kèm phân loại giấy phép).
import { api, attempt, formatBytes, h, toast } from '../util.js';

const PAGE = 120;
const LICENSE_BADGE = {
  ok: { cls: 'free', text: 'Dùng được (ghi tên tác giả)' },
  sa: { cls: 'free', text: 'Dùng được, ghi tên + chia sẻ cùng giấy phép' },
  nc: { cls: 'paid', text: 'Cấm dùng thương mại' },
  unknown: { cls: 'paid', text: 'Giấy phép chưa rõ' },
};

export function createLibraryUI({ getProjectId, assetUrl, onUseSingle, onUseDirectional, onCompose }) {
  let dialog = null;
  let data = { sets: [], curated: [], urlBase: '' };
  let current = null; // bộ đang xem
  let offset = 0;
  let filter = '';
  let selected = new Map(); // key -> item
  let tab = 'library';
  let progressEl = null;

  api.library.onProgress((p) => {
    if (!progressEl) return;
    if (p.phase === 'download') progressEl.textContent = `Đang tải ${p.ref}: ${formatBytes(p.received)}${p.total ? ` / ${formatBytes(p.total)}` : ''}`;
    else if (p.phase === 'extract') progressEl.textContent = `Đang giải nén ${p.ref}…`;
    else if (p.phase === 'write') progressEl.textContent = `Đang lưu ảnh ${p.written} / ${p.total}…`;
  });

  function build() {
    dialog = h('dialog', { class: 'modal sprite-modal library-modal', id: 'library-dialog' });
    document.body.append(dialog);
  }

  const badge = (licenseClass, license) => h('span', { class: `badge ${LICENSE_BADGE[licenseClass]?.cls ?? ''}`, title: license }, `${license} · ${LICENSE_BADGE[licenseClass]?.text ?? ''}`);

  async function refresh() {
    data = (await attempt(() => api.library.list())) ?? data;
    if (current) current = data.sets.find((s) => s.id === current.id) ?? null;
    if (!current && data.sets.length) current = data.sets[0];
  }

  // ---------- tab Thư viện ----------
  async function renderLibrary(body) {
    const setList = h('ul', { class: 'list lib-sets' },
      ...data.sets.map((set) => h('li', { class: set === current ? 'active' : '', dataset: { set: set.id }, onclick: () => { current = set; offset = 0; filter = ''; selected.clear(); render(); } },
        h('span', { class: 'grow' }, set.title, h('br'), h('span', { class: 'muted' }, `${set.images} ảnh · ${set.license}`)))));
    if (!data.sets.length) {
      body.replaceChildren(h('div', { class: 'design-empty' }, h('p', {}, 'Thư viện còn trống.'), h('button', { class: 'btn primary', type: 'button', onclick: () => ((tab = 'kaggle'), render()) }, 'Tìm và tải từ Kaggle')));
      return;
    }
    const result = (await attempt(() => api.library.items(current.id, { offset, limit: PAGE, filter }))) ?? { total: 0, items: [], layout: 'single' };
    const grid = h('div', { class: 'lib-grid' },
      ...result.items.map((item) => {
        const tile = h('button', { class: `lib-tile${selected.has(item.key) ? ' selected' : ''}`, type: 'button', title: item.key, dataset: { key: item.key } },
          h('img', { src: `${data.urlBase}${current.id}/${item.thumb.split('/').map(encodeURIComponent).join('/')}`, loading: 'lazy', alt: '' }));
        tile.addEventListener('click', () => {
          if (selected.has(item.key)) selected.delete(item.key);
          else selected.set(item.key, item);
          tile.classList.toggle('selected');
          updateActions();
        });
        return tile;
      }));
    const search = h('input', { type: 'text', placeholder: 'Lọc theo tên file…', value: filter });
    search.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        filter = search.value;
        offset = 0;
        render();
      }
    });
    const pages = Math.max(1, Math.ceil(result.total / PAGE));
    const page = Math.floor(offset / PAGE) + 1;
    const actions = h('div', { class: 'frame-actions' });
    const dir4 = result.layout === 'dir4';
    function updateActions() {
      const n = selected.size;
      const children = [
        h('span', { class: 'hint' }, n ? `Đã chọn ${n}` : dir4 ? 'Bấm chọn nhân vật (mỗi ô là một nhân vật đủ 4 hướng)' : 'Bấm chọn một hoặc nhiều ảnh'),
        n ? h('button', { class: 'btn small ghost', type: 'button', onclick: () => { selected.clear(); render(); } }, 'Bỏ chọn') : null,
        h('div', { class: 'spacer' }),
        h('button', { class: 'btn', type: 'button', onclick: () => dialog.close() }, 'Đóng'),
        !dir4 && n >= 2 && h('button', { class: 'btn', type: 'button', id: 'lib-compose', title: 'Ghép các ảnh đã chọn (theo thứ tự tên) thành một nhân vật có hoạt ảnh', onclick: () => use('compose') }, 'Ghép thành hoạt ảnh'),
        h('button', { class: 'btn primary', type: 'button', id: 'lib-add', disabled: !n, onclick: () => use(dir4 ? 'dir4' : 'single') }, dir4 ? `Thêm ${n || ''} nhân vật 4 hướng vào màn` : `Thêm ${n || ''} ảnh vào màn`),
      ];
      actions.replaceChildren(...children.filter((c) => c instanceof Node));
    }
    updateActions();
    body.replaceChildren(
      h('div', { class: 'lib-body' },
        h('aside', { class: 'lib-side' }, h('h4', {}, 'Các bộ đã tải'), setList, h('button', { class: 'btn small', type: 'button', onclick: () => ((tab = 'kaggle'), render()) }, '＋ Tải thêm từ Kaggle')),
        h('div', { class: 'lib-main' },
          h('div', { class: 'lib-head' },
            h('div', {}, h('strong', {}, current.title), h('div', { class: 'muted' }, `Tác giả: ${current.author} · `, h('a', { class: 'link', onclick: () => attempt(() => api.app.openExternal(current.url)) }, 'trang gốc ↗'))),
            badge(current.licenseClass, current.license),
          ),
          h('div', { class: 'row' }, search, h('span', { class: 'hint' }, `${result.total} mục · trang ${page}/${pages}`),
            h('button', { class: 'btn small', type: 'button', disabled: page <= 1, onclick: () => { offset -= PAGE; render(); } }, '◀'),
            h('button', { class: 'btn small', type: 'button', disabled: page >= pages, onclick: () => { offset += PAGE; render(); } }, '▶')),
          grid,
        ),
      ),
      h('div', { class: 'sprite-frames' }, actions),
    );
  }

  async function use(kind) {
    const projectId = getProjectId();
    const items = [...selected.values()];
    if (!items.length) return;
    const rels = items.flatMap((item) => item.frames);
    const buttons = dialog.querySelectorAll('.frame-actions button');
    buttons.forEach((b) => (b.disabled = true));
    try {
      const imported = await api.library.importItems(projectId, current.id, rels);
      const map = new Map(rels.map((rel, i) => [rel, imported.paths[i]]));
      if (kind === 'dir4') {
        const characters = items.map((item, i) => ({ name: `${current.author.split(' ')[0]} ${item.key.replace(/\.[^.]+$/, '').split('/').pop()}`.trim(), paths: item.frames.map((f) => map.get(f)), index: i }));
        await onUseDirectional(characters, imported.credit);
      } else if (kind === 'compose') {
        await onCompose(items.map((item) => map.get(item.frames[0])), imported.credit);
      } else {
        await onUseSingle(items.map((item) => map.get(item.frames[0])), imported.credit);
      }
      selected.clear();
      dialog.close();
    } catch (err) {
      toast(err.message, { bad: true });
      buttons.forEach((b) => (b.disabled = false));
    }
  }

  // ---------- tab Kaggle ----------
  let results = null;
  let query = 'pixel art sprites';
  async function download(ref, info) {
    const warnings = [];
    if (info?.ipWarning) warnings.push('Bộ này có vẻ chứa nhân vật / hình ảnh của game hoặc thương hiệu có bản quyền. Đừng dùng trong game phát hành.');
    if (info?.licenseClass === 'nc') warnings.push('Giấy phép cấm dùng thương mại: chỉ dùng cho game cá nhân, không bán.');
    if (info?.licenseClass === 'unknown') warnings.push('Giấy phép chưa rõ: hãy đọc mô tả trên Kaggle trước khi dùng.');
    if (info?.bytes > 300 * 1024 * 1024) warnings.push(`Bộ này nặng ${formatBytes(info.bytes)}.`);
    if (warnings.length && !confirm(`${warnings.join('\n\n')}\n\nVẫn tải về thư viện?`)) return;
    progressEl.textContent = `Đang bắt đầu tải ${ref}…`;
    try {
      const set = await api.library.download(ref);
      progressEl.textContent = `✓ Đã tải ${set.images} ảnh từ ${ref}.`;
      await refresh();
      current = data.sets.find((s) => s.id === set.id) ?? current;
      render();
    } catch (err) {
      progressEl.textContent = `✕ ${err.message}`;
    }
  }

  function renderKaggle(body) {
    const have = new Set(data.sets.map((s) => s.ref));
    progressEl = h('div', { class: 'hint lib-progress' });
    const input = h('input', { type: 'text', value: query, placeholder: 'Tìm bộ dữ liệu: pixel art, sprites, tileset…' });
    const doSearch = async () => {
      query = input.value;
      progressEl.textContent = 'Đang tìm…';
      results = (await attempt(() => api.library.search(query, 1))) ?? [];
      progressEl.textContent = '';
      render();
    };
    input.addEventListener('keydown', (e) => e.key === 'Enter' && doSearch());
    const curated = data.curated.map((c) => h('div', { class: 'lib-result' },
      h('div', { class: 'grow' }, h('strong', {}, c.title), h('div', { class: 'muted' }, c.note), h('span', { class: 'badge free' }, c.license)),
      have.has(c.ref) ? h('span', { class: 'badge' }, '✓ Đã có') : h('button', { class: 'btn small primary', type: 'button', onclick: () => download(c.ref, { licenseClass: 'sa' }) }, 'Tải'),
    ));
    const found = (results ?? []).map((r) => h('div', { class: 'lib-result' },
      h('div', { class: 'grow' },
        h('strong', {}, r.title), r.ipWarning && h('span', { class: 'badge paid', title: 'Có vẻ chứa tài sản có bản quyền' }, '⚠ có thể vi phạm bản quyền'),
        h('div', { class: 'muted' }, `${r.ref} · ${formatBytes(r.bytes)} · ${r.downloads} lượt tải`),
        badge(r.licenseClass, r.license)),
      h('div', { class: 'btn-row' },
        h('button', { class: 'btn small ghost', type: 'button', onclick: () => attempt(() => api.app.openExternal(r.url)) }, 'Xem ↗'),
        have.has(r.ref) ? h('span', { class: 'badge' }, '✓ Đã có') : h('button', { class: 'btn small', type: 'button', onclick: () => download(r.ref, r) }, 'Tải về thư viện')),
    ));
    const user = h('input', { type: 'text', placeholder: 'Tên người dùng Kaggle', autocomplete: 'off' });
    const key = h('input', { type: 'password', placeholder: 'Key trong kaggle.json, hoặc API token', autocomplete: 'off' });
    body.replaceChildren(
      h('div', { class: 'lib-kaggle' },
        h('p', { class: 'muted' }, 'Kaggle có hàng nghìn bộ dữ liệu, nhưng phần lớn là số liệu chứ không phải hình cho game. TG Studio chỉ giữ lại ảnh (PNG, JPG, GIF, WEBP) và file giấy phép. Luôn kiểm tra giấy phép trước khi phát hành game.'),
        h('h4', {}, 'Bộ chọn sẵn'), ...curated,
        h('h4', {}, 'Tìm trên Kaggle'),
        h('div', { class: 'row' }, input, h('button', { class: 'btn primary', type: 'button', onclick: doSearch }, 'Tìm')),
        progressEl,
        ...(results && !results.length ? [h('p', { class: 'muted' }, 'Không có kết quả.')] : found),
        h('details', { class: 'pal-section' },
          h('summary', {}, 'Khoá Kaggle (không bắt buộc)'),
          h('p', { class: 'muted' }, 'Bộ công khai tải được không cần đăng nhập. Chỉ cần khoá nếu Kaggle đòi (tạo ở kaggle.com → Settings → API).'),
          h('div', { class: 'row' }, user, key, h('button', { class: 'btn small', type: 'button', onclick: async () => {
            const value = key.value.trim();
            await attempt(() => api.library.setKaggle(user.value.trim() ? { username: user.value.trim(), key: value } : { token: value }));
            key.value = '';
            toast('Đã lưu khoá Kaggle (mã hoá trên máy).');
          } }, 'Lưu')),
        ),
      ),
      h('div', { class: 'sprite-frames' }, h('div', { class: 'frame-actions' }, h('div', { class: 'spacer' }), h('button', { class: 'btn', type: 'button', onclick: () => dialog.close() }, 'Đóng'))),
    );
  }

  async function render() {
    const body = h('div', { class: 'lib-wrap' });
    dialog.replaceChildren(
      h('header', { class: 'modal-head' },
        h('h2', {}, '📚 Thư viện tài nguyên'),
        h('nav', { class: 'tabs' },
          h('button', { class: `tab${tab === 'library' ? ' active' : ''}`, type: 'button', onclick: () => ((tab = 'library'), render()) }, `Đã tải (${data.sets.reduce((n, s) => n + s.images, 0)} ảnh)`),
          h('button', { class: `tab${tab === 'kaggle' ? ' active' : ''}`, type: 'button', dataset: { tab: 'kaggle' }, onclick: () => ((tab = 'kaggle'), render()) }, 'Tìm trên Kaggle')),
        h('div', { class: 'spacer' }),
        h('button', { class: 'icon-btn', type: 'button', onclick: () => dialog.close() }, '✕'),
      ),
      body,
    );
    if (tab === 'library') await renderLibrary(body);
    else renderKaggle(body);
  }

  return {
    async open() {
      if (!dialog) build();
      await refresh();
      selected.clear();
      dialog.showModal();
      await render();
    },
  };
}
