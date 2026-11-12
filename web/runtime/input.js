// Điều khiển hợp nhất: bàn phím, chuột, tay cầm (gamepad) và nút cảm ứng trên điện thoại.
// Game chỉ hỏi theo hành động: input.down('jump'), input.pressed('attack')...

const KEYMAP = {
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  Space: 'jump', KeyZ: 'jump',
  KeyJ: 'attack', KeyX: 'attack',
  KeyK: 'skill', KeyC: 'skill',
  KeyL: 'roll', ShiftLeft: 'roll', ShiftRight: 'roll', KeyV: 'roll',
  KeyQ: 'heal', KeyH: 'heal',
  KeyE: 'interact', KeyF: 'interact',
  Escape: 'pause', KeyP: 'pause',
};
// W / ↑ cũng là nhảy (thói quen của nhiều người chơi)
const ALSO = { up: 'jump' };

// Tay cầm chuẩn: A nhảy, B lăn, X chém, Y kỹ năng, LB tương tác, RB bình máu, Start tạm dừng
const PAD = { 0: 'jump', 1: 'roll', 2: 'attack', 3: 'skill', 4: 'interact', 5: 'heal', 9: 'pause', 12: 'up', 13: 'down', 14: 'left', 15: 'right' };

class Input {
  constructor() {
    this.keys = new Set(); // hành động đang giữ từ bàn phím/chuột
    this.virtual = new Set(); // từ nút cảm ứng
    this.pad = new Set();
    this.tapped = new Set(); // bấm giữa hai khung hình (không bỏ lỡ cú bấm nhanh)
    this.justPressed = new Set();
    this.prev = new Set();
    this.enabled = true;
    this.lastDevice = 'keyboard';

    window.addEventListener('keydown', (e) => {
      const action = KEYMAP[e.code];
      if (!action) return;
      if (e.target instanceof HTMLElement && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
      if (action !== 'pause' || document.activeElement === document.body || document.activeElement?.closest?.('#game-wrap')) e.preventDefault();
      this.lastDevice = 'keyboard';
      if (!e.repeat) this.tap(action);
      this.keys.add(action);
      if (ALSO[action]) this.keys.add(ALSO[action]);
    });
    window.addEventListener('keyup', (e) => {
      const action = KEYMAP[e.code];
      if (!action) return;
      this.keys.delete(action);
      if (ALSO[action]) this.keys.delete(ALSO[action]);
    });
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.virtual.clear();
    });
  }

  tap(action) {
    this.tapped.add(action);
    if (ALSO[action]) this.tapped.add(ALSO[action]);
  }

  /** Gắn chuột trái = chém, chuột phải = kỹ năng trên vùng game. */
  bindMouse(el) {
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('mousedown', (e) => {
      const action = e.button === 0 ? 'attack' : e.button === 2 ? 'skill' : null;
      if (!action) return;
      this.lastDevice = 'keyboard';
      this.tap(action);
      this.keys.add(action);
    });
    window.addEventListener('mouseup', (e) => this.keys.delete(e.button === 0 ? 'attack' : 'skill'));
  }

  setVirtual(action, on) {
    this.lastDevice = 'touch';
    if (on) {
      if (!this.virtual.has(action)) this.tap(action);
      this.virtual.add(action);
    } else this.virtual.delete(action);
  }

  pollPad() {
    this.pad.clear();
    const pads = navigator.getGamepads?.() ?? [];
    for (const gp of pads) {
      if (!gp) continue;
      gp.buttons.forEach((b, i) => {
        if (b.pressed && PAD[i]) this.pad.add(PAD[i]);
      });
      const [ax = 0, ay = 0] = gp.axes;
      if (ax < -0.4) this.pad.add('left');
      if (ax > 0.4) this.pad.add('right');
      if (ay < -0.6) this.pad.add('up');
      if (ay > 0.6) this.pad.add('down');
    }
    if (this.pad.size) this.lastDevice = 'gamepad';
  }

  /** Gọi một lần mỗi khung hình, trước khi game đọc input. */
  update() {
    this.pollPad();
    const now = new Set([...this.keys, ...this.virtual, ...this.pad]);
    this.justPressed = new Set(this.tapped);
    for (const action of now) if (!this.prev.has(action)) this.justPressed.add(action);
    this.tapped.clear();
    this.prev = now;
    this.current = now;
  }

  down(action) {
    return this.enabled && Boolean(this.current?.has(action));
  }
  pressed(action) {
    return this.enabled && this.justPressed.has(action);
  }
  /** Xoá trạng thái bấm (ví dụ sau khi đóng menu) để cú bấm cũ không lọt vào game. */
  flush() {
    this.tapped.clear();
    this.justPressed.clear();
    this.keys.clear();
    this.virtual.clear();
  }
}

export const input = new Input();
