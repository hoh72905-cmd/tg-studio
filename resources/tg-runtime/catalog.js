// Danh mục hành vi và vật thể mẫu của TG Studio.
// Dùng chung cho trình thiết kế (giao diện app) và runtime của game (lib/tg/ trong mỗi dự án),
// nên file này không phụ thuộc thư viện nào.
//
// Kiểu tham số: number, text, bool, select, tag, scene, entity, color, sound.
// `default` có thể là một giá trị, hoặc { '2d': ..., '3d': ... } khi khác nhau giữa game 2D và 3D
// (2D tính bằng pixel, 3D tính bằng mét).

export const RUNTIME_VERSION = 1;

export const BEHAVIORS = {
  platformer: {
    dims: ['2d'],
    group: 'Điều khiển',
    icon: '🏃',
    label: 'Đi & nhảy',
    help: 'Người chơi điều khiển: ← → hoặc A D để đi, ↑ W hoặc Space để nhảy. Dùng cho game đi cảnh.',
    params: {
      speed: { type: 'number', label: 'Tốc độ chạy', default: 260, min: 0 },
      jump: { type: 'number', label: 'Lực nhảy', default: 620, min: 0 },
      doubleJump: { type: 'bool', label: 'Nhảy hai lần', default: false },
    },
  },
  topdown: {
    dims: ['2d'],
    group: 'Điều khiển',
    icon: '🕹',
    label: 'Đi 8 hướng',
    help: 'Người chơi điều khiển bằng phím mũi tên hoặc WASD, đi mọi hướng, không chịu trọng lực. Dùng cho game nhìn từ trên xuống, game bắn phi thuyền.',
    params: {
      speed: { type: 'number', label: 'Tốc độ', default: 240, min: 0 },
    },
  },
  player3d: {
    dims: ['3d'],
    group: 'Điều khiển',
    icon: '🏃',
    label: 'Điều khiển nhân vật 3D',
    help: 'WASD hoặc phím mũi tên để đi, Space để nhảy. Camera đi theo sau nhân vật.',
    params: {
      speed: { type: 'number', label: 'Tốc độ', default: 6, min: 0 },
      jump: { type: 'number', label: 'Lực nhảy', default: 7, min: 0 },
      cameraDistance: { type: 'number', label: 'Khoảng cách camera', default: 9, min: 2 },
      cameraHeight: { type: 'number', label: 'Độ cao camera', default: 5, min: 0 },
    },
  },
  patrol: {
    dims: ['2d', '3d'],
    group: 'Di chuyển tự động',
    icon: '↔',
    label: 'Tuần tra qua lại',
    help: 'Tự đi qua đi lại quanh vị trí ban đầu; quay đầu khi đụng tường.',
    params: {
      speed: { type: 'number', label: 'Tốc độ', default: { '2d': 100, '3d': 2 }, min: 0 },
      distance: { type: 'number', label: 'Quãng đường', default: { '2d': 240, '3d': 6 }, min: 0 },
      axis: { type: 'select', label: 'Hướng', default: 'x', options: { x: 'Ngang', y: 'Dọc', z: 'Trước - sau (3D)' } },
    },
  },
  chase: {
    dims: ['2d', '3d'],
    group: 'Di chuyển tự động',
    icon: '🎯',
    label: 'Đuổi theo',
    help: 'Đuổi theo vật thể gần nhất có thẻ đã chọn khi nó ở trong tầm.',
    params: {
      target: { type: 'tag', label: 'Đuổi theo thẻ', default: 'player' },
      speed: { type: 'number', label: 'Tốc độ', default: { '2d': 120, '3d': 2.5 }, min: 0 },
      range: { type: 'number', label: 'Tầm phát hiện', default: { '2d': 450, '3d': 12 }, min: 0 },
    },
  },
  move: {
    dims: ['2d', '3d'],
    group: 'Di chuyển tự động',
    icon: '➜',
    label: 'Bay thẳng',
    help: 'Di chuyển liên tục theo một hướng (đạn, thiên thạch rơi, xe chạy qua).',
    params: {
      vx: { type: 'number', label: 'Tốc độ ngang', default: 0 },
      vy: { type: 'number', label: 'Tốc độ dọc', default: { '2d': 150, '3d': 0 } },
      vz: { type: 'number', label: 'Tốc độ trước-sau (3D)', default: 0 },
      destroyOutside: { type: 'bool', label: 'Biến mất khi ra khỏi màn', default: true },
    },
  },
  rotate: {
    dims: ['2d', '3d'],
    group: 'Hiệu ứng',
    icon: '⟳',
    label: 'Xoay tròn',
    help: 'Xoay liên tục (chỉ hình ảnh, không ảnh hưởng va chạm).',
    params: {
      speed: { type: 'number', label: 'Độ mỗi giây', default: 90 },
    },
  },
  float: {
    dims: ['2d', '3d'],
    group: 'Hiệu ứng',
    icon: '〰',
    label: 'Nhấp nhô',
    help: 'Lên xuống nhẹ nhàng tại chỗ, hợp với xu và vật phẩm.',
    params: {
      distance: { type: 'number', label: 'Biên độ', default: { '2d': 8, '3d': 0.3 }, min: 0 },
      duration: { type: 'number', label: 'Thời gian (ms)', default: 900, min: 100 },
    },
  },
  collectible: {
    dims: ['2d', '3d'],
    group: 'Tương tác',
    icon: '🪙',
    label: 'Nhặt được (cộng điểm)',
    help: 'Khi vật thể có thẻ đã chọn chạm vào: cộng điểm rồi biến mất.',
    params: {
      by: { type: 'tag', label: 'Ai nhặt được', default: 'player' },
      score: { type: 'number', label: 'Điểm', default: 10 },
      sound: { type: 'sound', label: 'Âm thanh', default: '' },
    },
  },
  hazard: {
    dims: ['2d', '3d'],
    group: 'Tương tác',
    icon: '☠',
    label: 'Gây sát thương',
    help: 'Khi vật thể có thẻ đã chọn chạm vào: người chơi mất một mạng (vật thể khác thì bị tiêu diệt).',
    params: {
      by: { type: 'tag', label: 'Gây hại cho thẻ', default: 'player' },
      stompable: { type: 'bool', label: 'Dẫm lên đầu để diệt (2D)', default: false },
      stompScore: { type: 'number', label: 'Điểm khi dẫm diệt', default: 50 },
    },
  },
  goal: {
    dims: ['2d', '3d'],
    group: 'Tương tác',
    icon: '🏁',
    label: 'Đích / cửa qua màn',
    help: 'Khi người chơi chạm vào: sang màn tiếp theo, tới một màn chọn sẵn, hoặc thắng game.',
    params: {
      by: { type: 'tag', label: 'Ai kích hoạt', default: 'player' },
      action: { type: 'select', label: 'Khi chạm', default: 'next', options: { next: 'Sang màn tiếp theo', scene: 'Tới màn đã chọn', win: 'Thắng game' } },
      scene: { type: 'scene', label: 'Màn đích', default: '' },
    },
  },
  shooter: {
    dims: ['2d'],
    group: 'Tương tác',
    icon: '🔫',
    label: 'Bắn đạn',
    help: 'Bấm phím để bắn. Đạn tiêu diệt vật thể có thẻ mục tiêu và cộng điểm.',
    params: {
      key: { type: 'select', label: 'Phím bắn', default: 'SPACE', options: { SPACE: 'Space', X: 'X', Z: 'Z', J: 'J', ENTER: 'Enter' } },
      direction: { type: 'select', label: 'Hướng bắn', default: 'facing', options: { facing: 'Hướng đang nhìn', up: 'Lên trên', down: 'Xuống dưới', left: 'Sang trái', right: 'Sang phải' } },
      speed: { type: 'number', label: 'Tốc độ đạn', default: 650, min: 0 },
      cooldown: { type: 'number', label: 'Thời gian giữa 2 phát (ms)', default: 250, min: 0 },
      target: { type: 'tag', label: 'Bắn trúng thẻ', default: 'enemy' },
      score: { type: 'number', label: 'Điểm mỗi lần trúng', default: 10 },
      color: { type: 'color', label: 'Màu đạn', default: '#ffd166' },
    },
  },
  spawner: {
    dims: ['2d', '3d'],
    group: 'Tương tác',
    icon: '✳',
    label: 'Sinh vật thể',
    help: 'Cứ sau một khoảng thời gian lại tạo bản sao của một vật thể mẫu tại vị trí này (ví dụ kẻ địch, thiên thạch).',
    params: {
      template: { type: 'entity', label: 'Vật thể mẫu', default: '' },
      interval: { type: 'number', label: 'Mỗi (ms)', default: 1500, min: 100 },
      spread: { type: 'number', label: 'Rải ngẫu nhiên trong khoảng', default: { '2d': 0, '3d': 0 }, min: 0 },
      max: { type: 'number', label: 'Tối đa cùng lúc', default: 20, min: 1 },
    },
  },
  script: {
    dims: ['2d', '3d'],
    group: 'Nâng cao',
    icon: '⌨',
    label: 'Hành vi viết bằng code',
    help: 'Gọi hành vi tự viết trong src/scripts.js (có thể nhờ Trợ lý AI viết).',
    params: {
      name: { type: 'text', label: 'Tên hành vi', default: '' },
    },
  },
};

export const SHAPES = {
  '2d': { rect: 'Chữ nhật', roundrect: 'Bo góc', ellipse: 'Tròn / bầu dục', triangle: 'Tam giác', star: 'Ngôi sao' },
  '3d': { box: 'Hộp', sphere: 'Cầu', cylinder: 'Trụ', cone: 'Nón', capsule: 'Viên nhộng', torus: 'Vòng xuyến', gem: 'Viên ngọc' },
};

export const BODIES = {
  none: 'Không (chỉ để trang trí)',
  static: 'Đứng yên, chặn đường (nền, tường)',
  dynamic: 'Di chuyển, chịu trọng lực (nhân vật, kẻ địch)',
  sensor: 'Vùng chạm, không chặn (xu, bẫy, đích)',
};

export function paramDefault(spec, dim) {
  const value = spec.default;
  return value !== null && typeof value === 'object' ? value[dim] : value;
}

/** Tham số đầy đủ của một hành vi: giá trị mặc định + giá trị người dùng đặt. */
export function behaviorParams(behavior, dim) {
  const spec = BEHAVIORS[behavior.type];
  const params = {};
  if (!spec) return { ...behavior };
  for (const [key, paramSpec] of Object.entries(spec.params)) {
    params[key] = behavior[key] !== undefined ? behavior[key] : paramDefault(paramSpec, dim);
  }
  return params;
}

export function newBehavior(type, dim) {
  const behavior = { type };
  for (const [key, spec] of Object.entries(BEHAVIORS[type].params)) behavior[key] = paramDefault(spec, dim);
  return behavior;
}

// ---------------- Vật thể mẫu (kho kéo thả) ----------------
// Kích thước 2D tính bằng pixel; 3D tính bằng mét.

const b = (type, extra = {}) => ({ type, ...extra });

export const PRESETS = [
  // 2D
  { key: 'player-platformer', dim: '2d', group: 'Nhân vật', label: 'Nhân vật đi cảnh', entity: { name: 'Người chơi', width: 40, height: 56, look: { kind: 'shape', shape: 'roundrect', color: '#4cc9f0' }, body: 'dynamic', tags: ['player'], behaviors: [b('platformer')] } },
  { key: 'player-topdown', dim: '2d', group: 'Nhân vật', label: 'Nhân vật nhìn từ trên', entity: { name: 'Người chơi', width: 44, height: 44, look: { kind: 'shape', shape: 'ellipse', color: '#4cc9f0' }, body: 'dynamic', gravity: false, tags: ['player'], behaviors: [b('topdown')] } },
  { key: 'player-ship', dim: '2d', group: 'Nhân vật', label: 'Phi thuyền bắn đạn', entity: { name: 'Phi thuyền', width: 48, height: 48, look: { kind: 'shape', shape: 'triangle', color: '#4cc9f0' }, body: 'dynamic', gravity: false, tags: ['player'], behaviors: [b('topdown'), b('shooter', { direction: 'up' })] } },
  { key: 'enemy-patrol', dim: '2d', group: 'Kẻ địch & bẫy', label: 'Kẻ địch tuần tra', entity: { name: 'Kẻ địch', width: 44, height: 36, look: { kind: 'shape', shape: 'roundrect', color: '#ef476f' }, body: 'dynamic', tags: ['enemy'], behaviors: [b('patrol'), b('hazard', { stompable: true })] } },
  { key: 'enemy-chase', dim: '2d', group: 'Kẻ địch & bẫy', label: 'Kẻ địch đuổi theo', entity: { name: 'Kẻ đuổi theo', width: 40, height: 40, look: { kind: 'shape', shape: 'ellipse', color: '#ff7b54' }, body: 'dynamic', tags: ['enemy'], behaviors: [b('chase'), b('hazard')] } },
  { key: 'enemy-falling', dim: '2d', group: 'Kẻ địch & bẫy', label: 'Thiên thạch rơi', entity: { name: 'Thiên thạch', width: 40, height: 40, look: { kind: 'shape', shape: 'star', color: '#b5838d' }, body: 'dynamic', gravity: false, stayInWorld: false, tags: ['enemy'], behaviors: [b('move', { vy: 160 }), b('rotate'), b('hazard')] } },
  { key: 'spikes', dim: '2d', group: 'Kẻ địch & bẫy', label: 'Gai / bẫy', entity: { name: 'Bẫy gai', width: 48, height: 32, look: { kind: 'shape', shape: 'triangle', color: '#e63946' }, body: 'sensor', tags: ['trap'], behaviors: [b('hazard')] } },
  { key: 'spawner', dim: '2d', group: 'Kẻ địch & bẫy', label: 'Bộ sinh kẻ địch', entity: { name: 'Bộ sinh', width: 48, height: 48, look: { kind: 'shape', shape: 'rect', color: '#9d4edd', opacity: 0.5 }, body: 'none', hidden: true, behaviors: [b('spawner', { spread: 600 })] } },
  { key: 'ground', dim: '2d', group: 'Địa hình', label: 'Nền đất', entity: { name: 'Nền', width: 480, height: 48, look: { kind: 'shape', shape: 'rect', color: '#3a506b' }, body: 'static', tags: ['ground'] } },
  { key: 'platform', dim: '2d', group: 'Địa hình', label: 'Bục nhảy', entity: { name: 'Bục', width: 160, height: 24, look: { kind: 'shape', shape: 'roundrect', color: '#5c7aa8' }, body: 'static', tags: ['ground'] } },
  { key: 'wall', dim: '2d', group: 'Địa hình', label: 'Khối / tường', entity: { name: 'Khối', width: 64, height: 64, look: { kind: 'shape', shape: 'rect', color: '#6c757d' }, body: 'static', tags: ['ground'] } },
  { key: 'moving-platform', dim: '2d', group: 'Địa hình', label: 'Bục di chuyển', entity: { name: 'Bục di chuyển', width: 140, height: 24, look: { kind: 'shape', shape: 'roundrect', color: '#80a1d4' }, body: 'static', tags: ['ground'], behaviors: [b('patrol', { distance: 200, speed: 80 })] } },
  { key: 'coin', dim: '2d', group: 'Vật phẩm', label: 'Đồng xu', entity: { name: 'Xu', width: 26, height: 26, look: { kind: 'shape', shape: 'ellipse', color: '#ffd166' }, body: 'sensor', tags: ['coin'], behaviors: [b('collectible'), b('float')] } },
  { key: 'star', dim: '2d', group: 'Vật phẩm', label: 'Ngôi sao', entity: { name: 'Sao', width: 34, height: 34, look: { kind: 'shape', shape: 'star', color: '#ffe066' }, body: 'sensor', tags: ['coin'], behaviors: [b('collectible', { score: 50 }), b('rotate')] } },
  { key: 'goal', dim: '2d', group: 'Vật phẩm', label: 'Cờ đích / cửa', entity: { name: 'Đích', width: 44, height: 88, look: { kind: 'shape', shape: 'rect', color: '#06d6a0' }, body: 'sensor', tags: ['goal'], behaviors: [b('goal')] } },
  { key: 'text', dim: '2d', group: 'Khác', label: 'Chữ', entity: { name: 'Chữ', width: 200, height: 40, look: { kind: 'text', text: 'Chữ mới', fontSize: 28, color: '#ffffff' }, body: 'none' } },
  { key: 'decor', dim: '2d', group: 'Khác', label: 'Trang trí', entity: { name: 'Trang trí', width: 120, height: 80, look: { kind: 'shape', shape: 'ellipse', color: '#2a3a5e' }, body: 'none' } },
  { key: 'ball', dim: '2d', group: 'Khác', label: 'Quả bóng nảy', entity: { name: 'Bóng', width: 36, height: 36, look: { kind: 'shape', shape: 'ellipse', color: '#f72585' }, body: 'dynamic', bounce: 0.8 } },

  // 3D
  { key: 'player-3d', dim: '3d', group: 'Nhân vật', label: 'Nhân vật 3D', entity: { name: 'Người chơi', width: 0.8, height: 1.6, depth: 0.8, look: { kind: 'shape', shape: 'capsule', color: '#4cc9f0' }, body: 'dynamic', tags: ['player'], behaviors: [b('player3d')] } },
  { key: 'enemy-patrol-3d', dim: '3d', group: 'Kẻ địch & bẫy', label: 'Kẻ địch tuần tra', entity: { name: 'Kẻ địch', width: 1, height: 1, depth: 1, look: { kind: 'shape', shape: 'box', color: '#ef476f' }, body: 'dynamic', tags: ['enemy'], behaviors: [b('patrol'), b('hazard')] } },
  { key: 'enemy-chase-3d', dim: '3d', group: 'Kẻ địch & bẫy', label: 'Kẻ địch đuổi theo', entity: { name: 'Kẻ đuổi theo', width: 1, height: 1, depth: 1, look: { kind: 'shape', shape: 'sphere', color: '#ff7b54' }, body: 'dynamic', tags: ['enemy'], behaviors: [b('chase'), b('hazard')] } },
  { key: 'spikes-3d', dim: '3d', group: 'Kẻ địch & bẫy', label: 'Bẫy gai', entity: { name: 'Bẫy', width: 1, height: 1, depth: 1, look: { kind: 'shape', shape: 'cone', color: '#e63946' }, body: 'sensor', tags: ['trap'], behaviors: [b('hazard')] } },
  { key: 'spawner-3d', dim: '3d', group: 'Kẻ địch & bẫy', label: 'Bộ sinh', entity: { name: 'Bộ sinh', width: 1, height: 1, depth: 1, look: { kind: 'shape', shape: 'box', color: '#9d4edd', opacity: 0.4 }, body: 'none', hidden: true, behaviors: [b('spawner', { spread: 8 })] } },
  { key: 'ground-3d', dim: '3d', group: 'Địa hình', label: 'Nền đất', entity: { name: 'Nền', width: 20, height: 1, depth: 20, look: { kind: 'shape', shape: 'box', color: '#3a506b' }, body: 'static', tags: ['ground'] } },
  { key: 'platform-3d', dim: '3d', group: 'Địa hình', label: 'Bục', entity: { name: 'Bục', width: 4, height: 0.5, depth: 4, look: { kind: 'shape', shape: 'box', color: '#5c7aa8' }, body: 'static', tags: ['ground'] } },
  { key: 'box-3d', dim: '3d', group: 'Địa hình', label: 'Khối hộp', entity: { name: 'Khối', width: 2, height: 2, depth: 2, look: { kind: 'shape', shape: 'box', color: '#6c757d' }, body: 'static', tags: ['ground'] } },
  { key: 'pillar-3d', dim: '3d', group: 'Địa hình', label: 'Cột', entity: { name: 'Cột', width: 1, height: 4, depth: 1, look: { kind: 'shape', shape: 'cylinder', color: '#adb5bd' }, body: 'static', tags: ['ground'] } },
  { key: 'coin-3d', dim: '3d', group: 'Vật phẩm', label: 'Đồng xu', entity: { name: 'Xu', width: 0.8, height: 0.8, depth: 0.15, look: { kind: 'shape', shape: 'cylinder', color: '#ffd166' }, rx: 90, body: 'sensor', tags: ['coin'], behaviors: [b('collectible'), b('rotate')] } },
  { key: 'gem-3d', dim: '3d', group: 'Vật phẩm', label: 'Viên ngọc', entity: { name: 'Ngọc', width: 0.8, height: 0.8, depth: 0.8, look: { kind: 'shape', shape: 'gem', color: '#72efdd' }, body: 'sensor', tags: ['coin'], behaviors: [b('collectible', { score: 50 }), b('rotate'), b('float')] } },
  { key: 'goal-3d', dim: '3d', group: 'Vật phẩm', label: 'Cổng đích', entity: { name: 'Đích', width: 2, height: 2, depth: 0.5, look: { kind: 'shape', shape: 'torus', color: '#06d6a0' }, body: 'sensor', tags: ['goal'], behaviors: [b('goal'), b('rotate', { speed: 45 })] } },
  { key: 'ball-3d', dim: '3d', group: 'Khác', label: 'Quả bóng', entity: { name: 'Bóng', width: 1, height: 1, depth: 1, look: { kind: 'shape', shape: 'sphere', color: '#f72585' }, body: 'dynamic', bounce: 0.6 } },
  { key: 'decor-3d', dim: '3d', group: 'Khác', label: 'Trang trí', entity: { name: 'Trang trí', width: 1.5, height: 1.5, depth: 1.5, look: { kind: 'shape', shape: 'gem', color: '#2a9d8f' }, body: 'none' } },
];
