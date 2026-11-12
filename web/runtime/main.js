// Khởi chạy game. Dự án lấy từ: trình biên tập (chơi thử, ?embed) → game.json (bản xuất) → game mẫu mặc định.
import { BootScene } from './boot.js';
import { GRAVITY, VIEW_H, VIEW_W } from './defaults.js';
import { GameScene } from './game.js';
import { TopdownScene } from './topdown.js';
import { input } from './input.js';
import { setProject } from './project.js';
import { loadSave } from './save.js';
import { createUI } from './ui.js';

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

async function loadProject() {
  if (embedded) return fromEditor();
  try {
    const response = await fetch('game.json', { cache: 'no-store' });
    if (response.ok) return await response.json();
  } catch {
    // không có game.json: dùng game mẫu
  }
  return null;
}

const data = await loadProject();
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
  scene: [BootScene, project.genre === 'topdown' ? TopdownScene : GameScene],
});
createUI(document.getElementById('ui'), game, { embedded });
input.bindMouse(document.getElementById('game'));
window.TG_GAME = game; // để kiểm thử tự động và gỡ lỗi
