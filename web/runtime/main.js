// Khởi chạy game. Dự án lấy từ: trình biên tập (chơi thử, ?embed) → game.json (bản xuất) → game mẫu mặc định.
import { BootScene } from './boot.js';
import { GRAVITY, VIEW_H, VIEW_W } from './defaults.js';
import { GameScene } from './game.js';
import { TopdownScene } from './topdown.js';
import { input } from './input.js';
import { biomeGenre, setProject } from './project.js';
import { loadSave, save } from './save.js';
import { createUI } from './ui.js';
import { inflateSync, strFromU8 } from '../vendor/fflate.js';

const params = new URLSearchParams(location.search);
const embedded = params.has('embed');

function fromEditor() {
  return new Promise((resolve) => {
    window.addEventListener('message', function onMessage(e) {
      if (e.source !== window.parent || e.data?.type !== 'tg-project') return;
      window.removeEventListener('message', onMessage);
      resolve(e.data.project);
    });
    window.parent.postMessage({ type: 'tg-ready' }, '*');
  });
}

/** Game gửi qua link (play.html#p=...): dự án nén deflate + base64url ngay trong link, không cần máy chủ. */
function fromLink() {
  const m = location.hash.match(/^#p=([\w-]+)/);
  if (!m) return null;
  try {
    const b64 = m[1].replace(/-/g, '+').replace(/_/g, '/');
    const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    return JSON.parse(strFromU8(inflateSync(bytes)));
  } catch (err) {
    console.error('Link game hỏng', err);
    return null;
  }
}

async function loadProject() {
  if (embedded) return fromEditor();
  const linked = fromLink();
  if (linked) return linked;
  try {
    const response = await fetch('game.json', { cache: 'no-store' });
    if (response.ok) return await response.json();
  } catch {
    // không có game.json: dùng game mẫu
  }
  return null;
}

const data = await loadProject();
// game mở từ link người khác gửi có mã tự viết: hỏi trước khi chạy (mã chạy cùng trang với dự án của người xem)
if (!embedded && location.hash.startsWith('#p=') && Object.keys(data?.code?.files ?? {}).length
  && !confirm('Game này có mã tự viết (Xưởng mã). Chỉ chạy mã nếu bạn tin người gửi link.\n\nOK = chạy cả mã · Huỷ = chơi không chạy mã')) data.code = { ...data.code, files: {} };
const project = setProject(data);
document.title = project.name;
loadSave();

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: VIEW_W,
  height: VIEW_H,
  backgroundColor: '#000000',
  pixelArt: true,
  roundPixels: true,
  banner: false,
  input: { keyboard: false },
  physics: { default: 'arcade', arcade: { gravity: { y: GRAVITY }, debug: params.has('debug') } },
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: [BootScene, biomeGenre(project, 0) === 'topdown' ? TopdownScene : GameScene],
});
// vùng đất khác kiểu bản đồ: thay cảnh "game" bằng cảnh của kiểu kia, giữ lượt chơi (nhân vật, máu, đồ, kỹ năng)
const SCENES = { platformer: GameScene, topdown: TopdownScene };
game.events.on('swap-genre', ({ genre, data }) => {
  const go = () => {
    if (game.scene.isProcessing) return setTimeout(go, 0);
    game.scene.remove('game');
    game.scene.add('game', SCENES[genre], true, data);
  };
  setTimeout(go, 0);
});
createUI(document.getElementById('ui'), game, { embedded });
// xem song song trong trình biên tập: nhận dữ liệu mới và chơi lại ngay màn đó (không tải lại trang)
if (embedded) {
  window.addEventListener('message', (e) => {
    if (e.source !== window.parent || e.data?.type !== 'tg-hot') return;
    window.TG_PROJECT = setProject(e.data.project);
    const s = game.scene.getScene('game');
    if (!s?.run || s.arena) return; // đang đấu trường: không làm lại trận
    input.flush();
    game.events.emit('hot');
    if (s.scene.isPaused()) s.scene.resume();
    // kiểu bản đồ của vùng đầu đổi: cảnh tự chuyển khi bắt đầu lại
    s.startRun(s.run.stage?.id ?? null);
  });
}

// Phóng to theo bội số nguyên (×2, ×3, ×4…) để mỗi điểm ảnh vuông đều, sắc nét.
// Màn hình nhỏ hơn 480×270 hoặc khi bật "Lấp đầy màn hình" thì co giãn tự do.
function fitStage() {
  const stage = document.getElementById('stage');
  const z = Math.min(window.innerWidth / VIEW_W, window.innerHeight / VIEW_H);
  // bội số nguyên chỉ khi không làm game nhỏ đi quá 15% (khung 900px không bị co về 1× = 480px)
  const n = Math.floor(z);
  const k = n >= 1 && n / z >= 0.85 && !save.settings.fill ? n : z;
  stage.style.width = `${Math.floor(VIEW_W * k)}px`;
}
window.addEventListener('resize', fitStage);
fitStage();
input.bindMouse(document.getElementById('game'));
window.TG_GAME = game; // để kiểm thử tự động và gỡ lỗi
window.TG_PROJECT = project;
