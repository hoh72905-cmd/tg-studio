// Hướng dẫn nhanh tương tác (làm sáng từng vùng giao diện + giải thích) và ô tìm nhanh Ctrl+K.
import { h } from './ui.js';

const TOUR_KEY = 'tg-web.tourDone';
/** Các bước hướng dẫn: vùng cần làm sáng + lời giải thích. */
const STEPS = [
  { sel: null, title: 'Chào mừng tới TG Studio 👋', text: 'Xưởng làm game pixel ngay trên trình duyệt - không cần lập trình. Hướng dẫn nhanh này chỉ cho bạn các phần chính trong 1 phút.' },
  { sel: '.paths', title: 'Chọn cách bắt đầu', text: 'Để AI tạo cả game từ một câu ý tưởng, sửa từ một mẫu có sẵn, hoặc làm từ trống theo từng bước.' },
  { sel: '#tabs', title: '7 bước làm game', text: 'Cột trái xếp đúng thứ tự: Thể loại → Nhân vật → Bản đồ → Kẻ địch → Kỹ năng & cơ chế → Nội dung → Chơi & xuất bản. Dấu ✓ là bước đã làm.' },
  { sel: '#subtabs', title: 'Trang con của mỗi bước', text: 'Mỗi bước có vài trang con ở đây (ví dụ Nhân vật: Nhân vật chính · Xưởng vẽ · Thư viện · Tài nguyên).' },
  { sel: '#btn-test-step', title: 'Tạo tới đâu, thử tới đó', text: 'Nút này luôn chơi thử ĐÚNG phần đang làm: phòng vừa vẽ, bản đồ, kẻ địch, kỹ năng, màn chiến dịch...' },
  { sel: '.rail-progress', title: 'Tiến độ hoàn thiện', text: 'Bấm để xem game còn thiếu gì (tên, nhân vật, trùm, chơi thử...) và đi tới làm ngay.' },
  { sel: '#btn-undo', title: 'Hoàn tác', text: 'Lỡ tay? Bấm ↶ Hoàn tác (hoặc Ctrl+Z) - dùng được ở mọi bước.' },
  { sel: '#btn-check', title: 'Kiểm tra logic', text: 'Tự soát lỗi làm game hỏng hay khó chơi (thiếu cổng ra, quái quá trâu...). Bấm vào lỗi để tới đúng chỗ sửa.' },
  { sel: '[data-tab="ai"]', title: 'Trợ lý AI (miễn phí)', text: 'Mô tả bằng lời: AI tạo game, nhân vật, bản đồ, luật chơi, cốt truyện và góp ý thiết kế.' },
  { sel: '#btn-search', title: 'Tìm nhanh', text: 'Bấm 🔍 hoặc Ctrl+K rồi gõ tên chức năng (ví dụ "bản đồ", "chơi thử") để tới ngay.' },
  { sel: '#btn-tour', title: 'Xong rồi!', text: 'Xem lại hướng dẫn này bất cứ lúc nào ở nút 🎓. Hướng dẫn chi tiết có hình ở tab 📖 Hướng dẫn. Chúc bạn làm game vui!' },
];

let tourEl = null;
export function endTour() {
  tourEl?.remove();
  tourEl = null;
  try {
    localStorage.setItem(TOUR_KEY, '1');
  } catch {
    // bị chặn lưu trữ
  }
}
export const tourDone = () => {
  try {
    return localStorage.getItem(TOUR_KEY) === '1';
  } catch {
    return true;
  }
};

/** Bắt đầu hướng dẫn nhanh. beforeStep(i) cho phép chuyển tab trước khi làm sáng (ví dụ về Trang chủ). */
export function startTour({ beforeStep } = {}) {
  endTour();
  let i = 0;
  const spot = h('div', { class: 'tour-spot' });
  const box = h('div', { class: 'tour-box', role: 'dialog' });
  tourEl = h('div', { class: 'tour', id: 'tour' }, spot, box);
  document.body.append(tourEl);
  const show = () => {
    const st = STEPS[i];
    beforeStep?.(st);
    const target = st.sel ? document.querySelector(st.sel) : null;
    const r = target && target.offsetParent !== null ? target.getBoundingClientRect() : null;
    if (r) {
      Object.assign(spot.style, { display: 'block', left: `${r.left - 6}px`, top: `${r.top - 6}px`, width: `${r.width + 12}px`, height: `${Math.min(r.height, innerHeight - 40) + 12}px` });
      target.scrollIntoView?.({ block: 'nearest' });
    } else spot.style.display = 'none';
    box.replaceChildren(
      h('small', { class: 'muted' }, `${i + 1} / ${STEPS.length}`),
      h('h3', {}, st.title),
      h('p', {}, st.text),
      h('div', { class: 'row tight-row' },
        h('button', { type: 'button', class: 'btn small', onclick: endTour }, 'Bỏ qua'),
        h('span', { class: 'spacer' }),
        i > 0 ? h('button', { type: 'button', class: 'btn small', onclick: () => ((i -= 1), show()) }, '← Trước') : null,
        h('button', { type: 'button', class: 'btn primary small', id: 'tour-next', onclick: () => (i < STEPS.length - 1 ? ((i += 1), show()) : endTour()) }, i < STEPS.length - 1 ? 'Tiếp →' : 'Bắt đầu làm game'),
      ),
    );
    // đặt hộp giải thích cạnh vùng được làm sáng
    const bw = 340;
    let left = innerWidth / 2 - bw / 2;
    let top = innerHeight / 2 - 90;
    if (r) {
      left = r.right + 16 + bw < innerWidth ? r.right + 16 : r.left - bw - 16 > 0 ? r.left - bw - 16 : Math.min(innerWidth - bw - 12, Math.max(12, r.left));
      top = r.right + 16 + bw < innerWidth || r.left - bw - 16 > 0 ? Math.min(innerHeight - 220, Math.max(12, r.top)) : Math.min(innerHeight - 220, r.bottom + 14);
    }
    Object.assign(box.style, { left: `${left}px`, top: `${top}px`, width: `${bw}px` });
  };
  addEventListener('resize', () => tourEl && show(), { once: true });
  show();
}

// ---------------------------------------------------------------- tìm nhanh (Ctrl+K)
const plain = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase();
/** items: [{ label, hint, run }] */
export function openPalette(items) {
  document.querySelector('#palette')?.remove();
  const input = h('input', { type: 'search', placeholder: 'Gõ để tìm chức năng… (ví dụ: bản đồ, chơi thử, AI)', id: 'palette-input' });
  const list = h('div', { class: 'palette-list' });
  let sel = 0;
  let shown = items;
  const close = () => wrap.remove();
  const run = (it) => {
    close();
    it?.run();
  };
  const draw = () => {
    const q = plain(input.value.trim());
    shown = q ? items.filter((it) => plain(`${it.label} ${it.hint ?? ''}`).includes(q)) : items;
    sel = Math.min(sel, Math.max(0, shown.length - 1));
    list.replaceChildren(...(shown.length ? shown.slice(0, 12).map((it, k) => h('button', { type: 'button', class: `palette-item${k === sel ? ' active' : ''}`, onclick: () => run(it) }, h('span', {}, it.label), it.hint ? h('small', { class: 'muted' }, it.hint) : null)) : [h('p', { class: 'muted small' }, 'Không tìm thấy.')]));
  };
  input.addEventListener('input', () => ((sel = 0), draw()));
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') (sel = Math.min(shown.length - 1, sel + 1)), draw(), e.preventDefault();
    else if (e.key === 'ArrowUp') (sel = Math.max(0, sel - 1)), draw(), e.preventDefault();
    else if (e.key === 'Enter') run(shown[sel]);
    else if (e.key === 'Escape') close();
  });
  const wrap = h('div', { class: 'palette-wrap', id: 'palette', onclick: (e) => e.target === wrap && close() }, h('div', { class: 'palette' }, input, list, h('small', { class: 'muted' }, '↑ ↓ chọn · Enter mở · Esc đóng')));
  document.body.append(wrap);
  draw();
  input.focus();
}
