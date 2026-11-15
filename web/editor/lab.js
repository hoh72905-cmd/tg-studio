// Sàn thử kỹ năng: mục riêng chỉ để chạy thử kỹ năng - bấm một kỹ năng là xem ngay (nhân vật tự tung chiêu vào hình nộm),
// sửa ở Xưởng kỹ năng thì sân thử cập nhật ngay.
import { currentAbility, focusAbility, labProject } from './forge.js';
import { h } from './ui.js';
import { TOOLS, eachTool } from '../runtime/abilities.js';

export const labOpts = { every: 1.6, auto: true, dummies: 3, view: null };
const opts = labOpts;
let frame = null;
let sig = '';
let lastProject = null;
let override = null; // trang khác (Thư viện tướng) tự dựng dự án thử: (project) => dự án sàn thử

const signature = (p) => JSON.stringify([p.genre, Object.entries(p.assets ?? {}).map(([k, a]) => [k, a.src?.length, a.frames, a.frameW]), p.biomes[0]?.theme]);
const build = (project) => (override ? override(project) : labProject(project, currentAbility(), opts));

/** Gọi sau mỗi lần lưu: cập nhật nóng sân thử (tải lại nếu hình / chủ đề đổi). */
export function labRefresh(project) {
  if (!frame?.contentWindow || !frame.isConnected) return;
  const p = build(project);
  if (!p) return;
  lastProject = p;
  if (signature(p) !== sig) return reload(project);
  frame.contentWindow.postMessage({ type: 'tg-hot', project: p }, '*');
}
function reload(project) {
  const p = build(project);
  lastProject = p;
  sig = p ? signature(p) : '';
  if (!frame) return;
  frame.src = `play.html?embed=1&lab=1&t=${Date.now()}`;
}
window.addEventListener('message', (e) => {
  if (frame && e.source === frame.contentWindow && e.data?.type === 'tg-ready') frame.contentWindow.postMessage({ type: 'tg-project', project: lastProject }, '*');
});

/** Nhúng khung sàn thử vào một chỗ (Xưởng kỹ năng); đã nhúng sẵn thì chỉ cập nhật nóng. */
export function mountLabPreview(stage, project, source = null) {
  override = source;
  if (frame && frame.parentElement === stage && frame.isConnected) return labRefresh(project);
  frame = h('iframe', { class: 'play-frame lab-frame', id: 'lab-frame', title: 'Xem kỹ năng trực tiếp', allow: 'fullscreen; gamepad; autoplay' });
  stage.replaceChildren(frame);
  reload(project);
}
export const labCastNow = () => frame?.contentWindow?.postMessage({ type: 'tg-lab-cast' }, '*');

export function labPanel(host, project, changed, { go } = {}) {
  override = null;
  const redraw = () => labPanel(host, project, changed, { go });
  const list = Object.entries(project.abilities ?? {});
  let id = currentAbility();
  if (!project.abilities?.[id] && list.length) {
    id = list[0][0];
    focusAbility(id);
  }
  const a = project.abilities?.[id];
  const side = h('aside', { class: 'side lab-side' },
    h('h3', {}, '🧪 Chọn kỹ năng để thử'),
    ...list.map(([k, ab]) => h('button', { type: 'button', class: `item${k === id ? ' active' : ''}`, 'data-lab-ability': k, onclick: () => (focusAbility(k), redraw()) },
      ab.name, h('small', { class: 'muted' }, ab.owner === 'env' ? ' · 🌋' : `${ab.users?.hero ? ' · 🧍' : ''}${ab.users?.enemies?.length ? ' · 👹' : ''}`))),
    !list.length ? h('p', { class: 'muted small' }, 'Chưa có kỹ năng nào.') : null,
    h('button', { type: 'button', class: 'btn small', onclick: () => go?.('forge') }, '＋ Tạo kỹ năng ở Xưởng kỹ năng'));
  if (!a) {
    frame = null;
    host.replaceChildren(side, h('section', { class: 'main' }, h('div', { class: 'forge-empty' }, h('h2', {}, '🧪 Sàn thử kỹ năng'), h('p', {}, 'Tạo một kỹ năng ở Xưởng kỹ năng (hoặc dùng đồ đóng sẵn) rồi quay lại đây: bấm vào kỹ năng là xem ngay nhân vật tung chiêu vào hình nộm.'), h('button', { type: 'button', class: 'btn primary', onclick: () => go?.('forge') }, '⚗ Mở Xưởng kỹ năng'))));
    return;
  }
  // tóm tắt 3 giai đoạn
  const phases = { 1: 0, 2: 0, 3: 0 };
  eachTool(a.actions, (x) => {
    for (const [k, label] of Object.entries(TOOLS[x.t]?.slots ?? {})) {
      const ph = label.match(/^GĐ(\d)/)?.[1];
      if (ph) phases[ph] += x[k]?.length ?? 0;
    }
  });
  const num = (key, min, max, step) => {
    const i = h('input', { type: 'number', min, max, step, value: opts[key], class: 'num', 'data-lab-opt': key });
    i.addEventListener('change', () => ((opts[key] = Math.max(min, Math.min(max, Number(i.value) || opts[key]))), key === 'dummies' ? reload(project) : labRefresh(project)));
    return i;
  };
  const auto = h('input', { type: 'checkbox', id: 'lab-auto' });
  auto.checked = opts.auto;
  auto.addEventListener('change', () => ((opts.auto = auto.checked), labRefresh(project)));
  frame = h('iframe', { class: 'play-frame lab-frame', id: 'lab-frame', title: 'Sàn thử kỹ năng', allow: 'fullscreen; gamepad; autoplay' });
  host.replaceChildren(side, h('section', { class: 'main lab-main' },
    h('div', { class: 'lab-bar' },
      h('strong', {}, `🧪 ${a.name}`),
      h('span', { class: 'muted small' }, a.owner === 'env' ? 'Kỹ năng môi trường - chạy theo kích hoạt của nó.' : a.users?.hero ? (a.trigger?.type === 'key' ? 'Nhân vật tự bấm K đều đặn.' : 'Nhân vật tự làm động tác kích hoạt (chém / nhảy / lăn...).') : 'Kẻ địch dùng kỹ năng đứng ở sân và tung chiêu vào nhân vật.'),
      h('span', { class: 'spacer' }),
      h('button', { type: 'button', class: 'btn primary small', id: 'lab-cast', onclick: () => frame?.contentWindow?.postMessage({ type: 'tg-lab-cast' }, '*') }, '⚡ Tung chiêu ngay'),
      h('label', { class: 'check small' }, auto, 'Tự tung chiêu'),
      h('label', { class: 'inline small' }, 'mỗi ', num('every', 0.3, 10, 0.1), ' giây'),
      h('label', { class: 'inline small' }, num('dummies', 1, 6, 1), ' hình nộm'),
      h('span', { class: 'seg-group lab-view' },
        ...[['platformer', '🏃 Màn hình ngang'], ['topdown', '🧭 Đi tự do']].map(([v, l]) => h('button', { type: 'button', class: `seg${(opts.view ?? project.genre) === v ? ' active' : ''}`, 'data-lab-view': v, title: 'Xem kỹ năng ở kiểu bản đồ này', onclick: () => { opts.view = v === project.genre ? null : v; redraw(); } }, l))),
      h('button', { type: 'button', class: 'btn small', onclick: () => reload(project) }, '↻ Làm mới'),
      h('button', { type: 'button', class: 'btn small', id: 'lab-edit', onclick: () => go?.('forge') }, '✏ Sửa ở Xưởng kỹ năng')),
    h('div', { class: 'lab-stage' }, frame),
    h('p', { class: 'muted small' }, `3 giai đoạn: GĐ1 trước va chạm (${phases[1]} dụng cụ) · GĐ2 lúc va chạm (${phases[2]}) · GĐ3 sau va chạm / tàn ảnh (${phases[3]}). Mở Xưởng kỹ năng song song (⇆) hoặc sửa xong quay lại - sân thử cập nhật ngay.`)));
  reload(project);
}
