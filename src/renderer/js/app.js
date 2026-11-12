// Điểm vào của giao diện: màn hình chính (danh sách game, tạo game mới) và chuyển sang màn hình làm game.
import { initEditor } from './editor.js';
import { initSettings, openSettings } from './settings-ui.js';
import { activeProvider, onSettings, refreshSettings } from './state.js';
import { $, api, attempt, h, timeAgo, toast } from './util.js';

const TYPE_HINTS = {
  '2d': 'Game 2D (engine Phaser 3): đi cảnh, bắn phi thuyền, nhìn từ trên xuống… Tự vẽ được nhân vật pixel.',
  '3d': 'Game 3D (Three.js + vật lý cannon-es): chạy nhảy, nhặt đồ, né bẫy trong thế giới 3D…',
};

const home = $('#home');
const editorView = $('#editor');
let newType = '2d';

function showView(name) {
  home.hidden = name !== 'home';
  editorView.hidden = name !== 'editor';
}

async function renderProjects() {
  const projects = (await attempt(() => api.projects.list())) ?? [];
  const grid = $('#project-grid');
  if (!projects.length) {
    grid.replaceChildren(h('div', { class: 'empty' }, 'Chưa có game nào. Đặt tên và bấm "Tạo game" ở trên để bắt đầu.'));
    return;
  }
  grid.replaceChildren(
    ...projects.map((project) =>
      h('div', { class: 'project', onclick: () => openProject(project.id) },
        h('div', { class: 'name', title: project.name }, project.name),
        h('div', { class: 'meta' }, h('span', { class: 'badge' }, project.type === '3d' ? '3D' : '2D'), project.mode !== 'visual' && h('span', { class: 'badge paid', title: 'Tạo bằng bản cũ - mở ra để chuyển sang trình thiết kế' }, 'bản cũ'), h('span', {}, `Sửa ${timeAgo(project.updatedAt)}`)),
        h('button', {
          class: 'icon-btn trash',
          type: 'button',
          title: 'Xoá game này (chuyển vào thùng rác)',
          onclick: async (event) => {
            event.stopPropagation();
            const result = await attempt(() => api.projects.trash(project.id));
            if (result?.trashed) renderProjects();
          },
        }, '🗑'),
      ),
    ),
  );
}

function renderAiStatus() {
  const banner = $('#home-ai-status');
  const provider = activeProvider();
  if (provider?.ready) {
    banner.hidden = true;
    return;
  }
  banner.replaceChildren(
    h('span', {}, 'Chưa kết nối AI. Bạn vẫn tạo và chạy được game mẫu, nhưng cần một AI (miễn phí hoặc trả phí) để nhờ nó làm game.'),
    h('div', { class: 'spacer' }),
    h('button', { class: 'btn primary small', type: 'button', onclick: openSettings }, 'Kết nối AI'),
  );
  banner.hidden = false;
}

let editor = null;
async function openProject(id, options) {
  try {
    await editor.open(id, options);
    showView('editor');
  } catch (err) {
    toast(err.message, { bad: true });
  }
}

async function boot() {
  const appInfo = await api.app.info();
  initSettings({ onClose: () => editor?.refreshModels() });
  editor = initEditor({
    appInfo,
    onExit: () => {
      showView('home');
      renderProjects();
    },
  });
  onSettings(renderAiStatus);
  await refreshSettings();

  $('#home-settings').addEventListener('click', openSettings);
  $('#new-type-hint').textContent = TYPE_HINTS[newType];
  for (const button of $('#new-type').querySelectorAll('button')) {
    button.addEventListener('click', () => {
      newType = button.dataset.type;
      for (const other of $('#new-type').querySelectorAll('button')) other.classList.toggle('active', other === button);
      $('#new-type-hint').textContent = TYPE_HINTS[newType];
    });
  }
  $('#new-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const submit = $('#new-submit');
    submit.disabled = true;
    const project = await attempt(() => api.projects.create({ name: $('#new-name').value, type: newType }));
    submit.disabled = false;
    if (!project) return;
    $('#new-name').value = '';
    await openProject(project.id);
  });
  $('#home-foot').textContent = `TG Studio ${appInfo.version} · Dự án lưu tại ${appInfo.projectsDir}`;

  await renderProjects();
  showView('home');
  document.body.dataset.ready = 'true';
}

boot().catch((err) => {
  document.body.textContent = `Không khởi động được TG Studio: ${err.message}`;
});
