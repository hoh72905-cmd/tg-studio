import { CUSTOM_TILES } from './mapmech.js';
// Xưởng kỹ năng - "hộp đồ nghề": các dụng cụ rời (bắn, vùng nổ, tia, sét, lướt, choáng, đốt, hồi máu, chờ, lặp, nếu...)
// lắp ghép tự do, lồng vào nhau ("khi trúng", "khi đạn biến mất", "lặp lại", "nếu... không thì...") thành kỹ năng / cơ chế mới
// cho nhân vật chính, kẻ địch và môi trường. Mỗi kỹ năng được dịch thành mã (như file ở Xưởng mã) rồi chạy bằng scripting.js.

/** Ai dùng kỹ năng. */
export const OWNERS = {
  hero: { icon: '🧍', name: 'Nhân vật chính', side: 'player' },
  enemy: { icon: '👹', name: 'Kẻ địch / trùm', side: 'enemy' },
  env: { icon: '🌋', name: 'Môi trường', side: 'enemy' },
};

/** Kích hoạt theo người dùng: [tên, tham số]. */
export const TRIGGERS = {
  hero: {
    key: ['Bấm K (thành kỹ năng phím K)', []],
    attack: ['Mỗi lần vung vũ khí (tỉ lệ %)', ['chance']],
    jump: ['Khi nhảy', []],
    hurt: ['Khi bị đánh trúng', []],
    kill: ['Khi hạ một kẻ địch', []],
    timer: ['Tự động mỗi N giây', ['every']],
    lowhp: ['Khi máu dưới 30% (một lần mỗi vùng)', []],
    roll: ['Khi lăn / lướt né', []],
    gold: ['Khi nhặt vàng', []],
    interact: ['Khi bấm E (tương tác)', []],
  },
  enemy: {
    timer: ['Mỗi N giây khi người chơi trong tầm', ['every', 'range']],
    hurt: ['Khi bị đánh (tỉ lệ %)', ['chance']],
    rage: ['Khi còn dưới nửa máu (một lần)', []],
    die: ['Khi gục ngã', []],
  },
  env: {
    timer: ['Mỗi N giây (quanh người chơi)', ['every']],
    start: ['Khi bắt đầu vùng', []],
    touch: ['Khi chạm ô cơ chế tự tạo', []],
    use: ['Khi bấm E ở ô cơ chế tự tạo', []],
  },
};
export const TRIGGER_PARAMS = { every: ['Mỗi (giây)', 1, 60, 0.5, 6], chance: ['Tỉ lệ (%)', 1, 100, 1, 30], range: ['Tầm kích hoạt', 40, 400, 10, 200] };

/** Hình đạn có sẵn (ngoài hình tự vẽ / thư viện). */
export const SPRITES = { fireball: 'Cầu lửa', orb: 'Quả cầu sáng', arrow: 'Mũi tên', knife: 'Dao', bomb: 'Bom' };
/**
 * Hiệu ứng hạt dựng sẵn thêm (ngoài 5 kiểu gốc của game). cfg như Fx.define; texture = hình hạt (fx-star, fx-snow...).
 */
export const FX_PRESETS = {
  fire: ['Lửa cháy', { colors: ['#ff4a1a', '#ff9a3d', '#ffe08a'], speed: [20, 80], angle: [240, 300], life: 600, gravity: -90, size: [1.6, 0], glow: true }],
  ice: ['Băng giá', { colors: ['#bfe6ff', '#7ac8ff', '#ffffff'], speed: [30, 120], life: 520, gravity: 60, size: [1.3, 0.2], texture: 'fx-snow' }],
  poison: ['Độc', { colors: ['#7dff6a', '#3fbf3a', '#c6ff9a'], speed: [10, 50], angle: [240, 300], life: 900, gravity: -30, size: [1.4, 0.4], texture: 'fx-bubble' }],
  electric: ['Điện', { colors: ['#e8f6ff', '#7ae0ff', '#ffe066'], speed: [80, 220], life: 220, size: [1.2, 0], glow: true, texture: 'fx-spark' }],
  holy: ['Thánh quang', { colors: ['#fff4c0', '#ffe08a', '#ffffff'], speed: [10, 60], angle: [250, 290], life: 900, gravity: -40, size: [1.6, 0], glow: true, texture: 'fx-star' }],
  shadow: ['Bóng tối', { colors: ['#2a1640', '#6a3fb0', '#120a1e'], speed: [10, 60], life: 800, gravity: -20, size: [2.2, 0.4], texture: 'fx-puff' }],
  smoke: ['Khói', { colors: ['#9a8fb0', '#6a6278', '#d0c8dc'], speed: [8, 40], angle: [240, 300], life: 1100, gravity: -25, size: [1.8, 3], fade: true, texture: 'fx-puff' }],
  snow: ['Tuyết', { colors: ['#ffffff', '#dfefff'], speed: [10, 40], angle: [60, 120], life: 1400, gravity: 30, size: [1, 0.6], texture: 'fx-snow' }],
  leaf: ['Lá bay', { colors: ['#7ad35a', '#c8e06a', '#e0a040'], speed: [20, 70], life: 1200, gravity: 50, size: [1.2, 0.8], texture: 'fx-leaf' }],
  star: ['Sao lấp lánh', { colors: ['#ffe066', '#ffffff', '#ff9ad9'], speed: [30, 120], life: 700, gravity: 80, size: [1.4, 0], glow: true, texture: 'fx-star' }],
  bubble: ['Bong bóng', { colors: ['#9fe3ff', '#ffffff'], speed: [10, 50], angle: [250, 290], life: 1200, gravity: -50, size: [1, 1.6], texture: 'fx-bubble' }],
  heart: ['Trái tim', { colors: ['#ff5470', '#ff9ab0'], speed: [10, 50], angle: [250, 290], life: 1000, gravity: -40, size: [1.2, 0.4], texture: 'fx-heart' }],
  rainbow: ['Cầu vồng', { colors: ['#ff4a4a', '#ffb03d', '#ffe066', '#5ad1a0', '#4aa8ff', '#b07aff'], speed: [40, 160], life: 650, size: [1.4, 0], glow: true }],
  shock: ['Sóng xung kích', { colors: ['#ffffff', '#bfe6ff'], speed: [150, 260], life: 260, size: [1, 0], glow: true, texture: 'fx-spark' }],
};
/** Mọi hiệu ứng hạt chọn được. */
export const FX_KINDS = { magic: 'Phép (xanh sáng)', embers: 'Tàn lửa', sparks: 'Tia lửa', dust: 'Bụi', blood: 'Máu', ...Object.fromEntries(Object.entries(FX_PRESETS).map(([k, [l]]) => [k, l])) };
/** Hình hiệu ứng vẽ sẵn để "dán" (tô màu được): vòng xung kích, vệt chém, sao... - mã "st:<tên>". */
export const STICKERS = { 'st:ring': 'Vòng xung kích', 'st:flash': 'Quầng sáng', 'st:slash': 'Vệt chém', 'st:cross': 'Chém chữ thập', 'st:bolt': 'Tia sét', 'st:star': 'Ngôi sao', 'st:burst': 'Nổ toé', 'st:puff': 'Đám khói', 'st:heart': 'Trái tim', 'st:snow': 'Bông tuyết', 'st:leaf': 'Chiếc lá', 'st:rune': 'Vòng phép (ấn chú)' };
/** Âm thanh có sẵn cho kỹ năng. */
export const SKILL_SOUNDS = { magic: 'Phép thuật', fire: 'Lửa', ice: 'Băng', zap: 'Sét / điện', laser: 'Laze', whoosh: 'Gió / kiếm khí', charge: 'Tụ lực', explode: 'Nổ', arrow: 'Bắn', swing: 'Vung', heavy: 'Đòn nặng', hit: 'Trúng', crit: 'Chí mạng', heal: 'Hồi máu', roar: 'Gầm', shoot: 'Kẻ địch bắn' };

/** Nhóm dụng cụ. */
export const TOOL_GROUPS = {
  emit: '💥 Tung chiêu',
  target: '🎯 Lên mục tiêu trúng',
  self: '🛡 Lên bản thân',
  show: '🎆 Hình, hạt & âm thanh',
  flow: '🔁 Điều khiển',
  world: '🧱 Môi trường',
};
/**
 * Dụng cụ: params [khoá, nhãn, kiểu, ...]: 'num' → min, max, bước, mặc định; 'select' → lựa chọn, mặc định;
 * 'color' | 'sprite' | 'fx' | 'sound' | 'text' | 'enemy' → mặc định. slots: ô lồng các dụng cụ khác.
 */
export const TOOLS = {
  shoot: { group: 'emit', icon: '➶', name: 'Bắn đạn', desc: 'Bắn đạn theo kiểu: một viên, toả quạt, vòng tròn, mưa từ trời, kiếm khí xuyên.', params: [
    ['pattern', 'Kiểu', 'select', { single: 'Một viên', fan: 'Toả quạt', ring: 'Vòng tròn', rain: 'Mưa từ trời', wave: 'Kiếm khí xuyên' }, 'single'],
    ['count', 'Số viên', 'num', 1, 60, 1, 1], ['spread', 'Độ toả (°)', 'num', 0, 360, 5, 40], ['damage', 'Sát thương', 'num', 0, 9999, 1, 12],
    ['speed', 'Tốc độ', 'num', 60, 1500, 10, 320], ['range', 'Tầm bay', 'num', 30, 2000, 10, 260], ['pierce', 'Xuyên thêm', 'num', 0, 99, 1, 0],
    ['homing', 'Đuổi mục tiêu', 'num', 0, 10, 0.5, 0], ['gravity', 'Rơi vòng cung', 'num', 0, 1200, 50, 0],
    ['sprite', 'Hình', 'sprite', 'fireball'], ['color', 'Màu', 'color', '#ff8a3d'], ['size', 'Độ lớn', 'num', 0.25, 4, 0.25, 1], ['trail', 'Vệt hạt', 'fx', 'embers'],
    ['flyEvery', 'GĐ1 chạy mỗi (giây)', 'num', 0.03, 5, 0.01, 0.08],
  ], slots: { fly: 'GĐ1 · trước va chạm - khi đạn đang bay (lặp lại)', hit: 'GĐ2 · lúc va chạm - trúng mục tiêu', end: 'GĐ3 · sau va chạm - đạn biến mất (tàn ảnh, để lại...)' } },
  area: { group: 'emit', icon: '💥', name: 'Vùng nổ', desc: 'Nổ quanh vị trí hiện tại (người tung chiêu, chỗ trúng, chỗ đạn rơi...).', params: [['radius', 'Bán kính', 'num', 10, 400, 5, 50], ['damage', 'Sát thương', 'num', 0, 9999, 1, 14], ['delay', 'Báo trước (giây)', 'num', 0, 30, 0.1, 0], ['color', 'Màu', 'color', '#ffb060']], slots: { before: 'GĐ1 · trước va chạm - lúc báo trước / tụ lực', hit: 'GĐ2 · lúc va chạm - trúng mục tiêu', end: 'GĐ3 · sau vụ nổ (tàn ảnh, để lại...)' } },
  beam: { group: 'emit', icon: '⚡', name: 'Tia tức thì', desc: 'Một tia thẳng trúng ngay mọi mục tiêu trên đường (laze, chưởng thẳng).', params: [['length', 'Chiều dài', 'num', 20, 1000, 10, 200], ['width', 'Bề rộng', 'num', 2, 120, 2, 10], ['damage', 'Sát thương', 'num', 0, 9999, 1, 14], ['color', 'Màu', 'color', '#7ae0ff']], slots: { hit: 'khi trúng mục tiêu' } },
  chain: { group: 'emit', icon: '🌩', name: 'Sét dây chuyền', desc: 'Đánh mục tiêu gần nhất rồi nảy sang mục tiêu kế tiếp.', params: [['count', 'Số lần nảy', 'num', 1, 60, 1, 3], ['range', 'Tầm nảy', 'num', 30, 2000, 10, 140], ['damage', 'Sát thương', 'num', 0, 9999, 1, 12], ['color', 'Màu', 'color', '#bfe6ff']], slots: { hit: 'khi trúng mục tiêu' } },
  dash: { group: 'emit', icon: '💨', name: 'Lướt chém', desc: 'Người tung chiêu lao về phía trước, gây sát thương trên đường lướt.', params: [['distance', 'Quãng lướt', 'num', 20, 600, 10, 110], ['damage', 'Sát thương', 'num', 0, 9999, 1, 12], ['trail', 'Vệt hạt', 'fx', 'magic']], slots: { hit: 'khi trúng mục tiêu' } },
  orbit: { group: 'emit', icon: '🪐', name: 'Vệ tinh xoay quanh', desc: 'Các quả cầu xoay quanh người tung chiêu, chạm là gây sát thương.', params: [['count', 'Số quả', 'num', 1, 60, 1, 3], ['radius', 'Bán kính xoay', 'num', 10, 400, 2, 28], ['duration', 'Thời gian (giây)', 'num', 0.5, 120, 0.5, 5], ['damage', 'Sát thương', 'num', 0, 9999, 1, 8], ['sprite', 'Hình', 'sprite', 'orb'], ['color', 'Màu', 'color', '#7ae0ff'], ['size', 'Độ lớn', 'num', 0.25, 4, 0.25, 1], ['trail', 'Vệt hạt', 'fx', '']], slots: { hit: 'khi trúng mục tiêu' } },
  trap: { group: 'emit', icon: '⊛', name: 'Đặt bẫy / mìn', desc: 'Đặt xuống, nhấp nháy rồi phát nổ sau một lúc.', params: [['delay', 'Nổ sau (giây)', 'num', 0.2, 30, 0.1, 1.2], ['radius', 'Bán kính nổ', 'num', 10, 400, 5, 48], ['damage', 'Sát thương', 'num', 0, 9999, 1, 30], ['color', 'Màu', 'color', '#ff5050']], slots: { before: 'GĐ1 · trước va chạm - lúc đặt bẫy', hit: 'GĐ2 · lúc va chạm - trúng mục tiêu', end: 'GĐ3 · sau khi nổ (tàn ảnh, để lại...)' } },
  summon: { group: 'emit', icon: '👥', name: 'Triệu hồi', desc: 'Gọi thêm kẻ địch quanh vị trí hiện tại (kẻ địch / môi trường).', params: [['count', 'Số con', 'num', 1, 60, 1, 2], ['enemy', 'Loại', 'enemy', '']] },
  hurt: { group: 'target', icon: '🗡', name: 'Gây thêm sát thương', desc: 'Đánh thêm vào mục tiêu vừa trúng.', params: [['amount', 'Sát thương', 'num', 1, 9999, 1, 10]] },
  knock: { group: 'target', icon: '↗', name: 'Đẩy lùi', desc: 'Hất mục tiêu ra xa.', params: [['power', 'Lực đẩy', 'num', 20, 1500, 10, 160]] },
  pull: { group: 'target', icon: '↙', name: 'Kéo lại gần', desc: 'Kéo mục tiêu về phía chỗ tung chiêu.', params: [['power', 'Lực kéo', 'num', 20, 1500, 10, 140]] },
  stun: { group: 'target', icon: '💫', name: 'Choáng', desc: 'Mục tiêu đứng im.', params: [['sec', 'Giây', 'num', 0.1, 30, 0.1, 0.6]] },
  slow: { group: 'target', icon: '🐌', name: 'Làm chậm', desc: 'Mục tiêu chậm lại.', params: [['pct', 'Chậm (%)', 'num', 5, 95, 5, 50], ['sec', 'Giây', 'num', 0.5, 30, 0.5, 2]] },
  burn: { group: 'target', icon: '🔥', name: 'Đốt / độc', desc: 'Mất máu theo thời gian.', params: [['dps', 'Sát thương / giây', 'num', 1, 999, 1, 6], ['sec', 'Giây', 'num', 0.5, 30, 0.5, 3]] },
  lifesteal: { group: 'target', icon: '🩸', name: 'Hút máu', desc: 'Người tung chiêu hồi máu theo % sát thương vừa gây.', params: [['pct', '% sát thương', 'num', 5, 200, 5, 30]] },
  heal: { group: 'self', icon: '❤', name: 'Hồi máu', desc: 'Người tung chiêu hồi máu.', params: [['amount', 'Lượng máu', 'num', 1, 9999, 1, 15]] },
  shield: { group: 'self', icon: '🛡', name: 'Bất tử', desc: 'Người tung chiêu không mất máu trong vài giây.', params: [['sec', 'Giây', 'num', 0.1, 30, 0.1, 1.5]] },
  haste: { group: 'self', icon: '⚡', name: 'Tăng tốc', desc: 'Chạy nhanh hơn một lúc.', params: [['pct', 'Nhanh thêm (%)', 'num', 5, 200, 5, 50], ['sec', 'Giây', 'num', 0.5, 30, 0.5, 3]] },
  invisible: { group: 'self', icon: '👻', name: 'Tàng hình', desc: 'Người tung chiêu mờ đi, kẻ địch không thấy (không đuổi, không đánh) trong vài giây.', params: [['sec', 'Giây', 'num', 0.5, 30, 0.5, 4]] },
  pose: { group: 'self', icon: '🕺', name: 'Động tác', desc: 'Người tung chiêu làm động tác (vung chém, xoay vòng, bật nhẹ, chớp sáng, phình to, nhún tụ lực).', params: [['kind', 'Động tác', 'select', { attack: 'Vung chém', spin: 'Xoay vòng', hop: 'Bật nhẹ', flash: 'Chớp sáng', grow: 'Phình to', crouch: 'Nhún tụ lực' }, 'attack']] },
  blink: { group: 'self', icon: '✦', name: 'Dịch chuyển tức thời', desc: 'Biến mất rồi hiện ra phía trước (không xuyên tường).', params: [['distance', 'Quãng', 'num', 16, 600, 8, 80]] },
  leap: { group: 'self', icon: '⤒', name: 'Bật nhảy', desc: 'Bật người lên cao.', params: [['power', 'Lực bật', 'num', 100, 1500, 20, 420]] },
  sticker: { group: 'show', icon: '🖼', name: 'Dán hình / hoạt ảnh', desc: 'Dán một hình (vẽ sẵn, tự vẽ, thư viện - có hoạt ảnh) tại vị trí hiện tại; dán chồng nhiều lớp để ra hiệu ứng mới.', params: [
    ['sprite', 'Hình', 'sprite', 'st:ring'], ['size', 'Độ lớn', 'num', 0.1, 12, 0.1, 1.5], ['duration', 'Tồn tại (giây)', 'num', 0.05, 60, 0.05, 0.5],
    ['anim', 'Chuyển động', 'select', { grow: 'Phóng to dần', shrink: 'Thu nhỏ dần', spin: 'Xoay tròn', pulse: 'Nhấp nháy to nhỏ', rise: 'Bay lên', shake: 'Rung', none: 'Đứng yên' }, 'grow'],
    ['color', 'Màu (tô)', 'color', '#ffffff'], ['blend', 'Kiểu', 'select', { add: 'Phát sáng', normal: 'Bình thường' }, 'add'], ['alpha', 'Độ đậm', 'num', 0.05, 1, 0.05, 0.9],
    ['fade', 'Mờ dần', 'select', { yes: 'Có', no: 'Không' }, 'yes'], ['dir', 'Xoay theo hướng chiêu', 'select', { no: 'Không', yes: 'Có' }, 'no'],
    ['ox', 'Lệch ngang', 'num', -200, 200, 1, 0], ['oy', 'Lệch dọc', 'num', -200, 200, 1, 0],
  ] },
  fx: { group: 'show', icon: '✨', name: 'Hạt', desc: 'Toé hạt tại vị trí hiện tại.', params: [['kind', 'Kiểu hạt', 'fx', 'magic'], ['count', 'Số hạt', 'num', 1, 80, 1, 14]] },
  sound: { group: 'show', icon: '🔊', name: 'Âm thanh', desc: 'Phát âm thanh (có sẵn hoặc âm bạn nhập).', params: [['name', 'Âm', 'sound', 'magic']] },
  shake: { group: 'show', icon: '📳', name: 'Rung màn hình', desc: '', params: [['power', 'Độ rung', 'num', 0.002, 1500, 0.002, 0.008]] },
  flash: { group: 'show', icon: '⚪', name: 'Chớp sáng', desc: 'Chớp sáng cả màn hình.', params: [['color', 'Màu', 'color', '#ffffff']] },
  say: { group: 'show', icon: '💬', name: 'Hiện chữ', desc: 'Chữ bay lên tại vị trí hiện tại.', params: [['text', 'Chữ', 'text', 'Hây!'], ['color', 'Màu', 'color', '#ffffff']] },
  wait: { group: 'flow', icon: '⏳', name: 'Chờ', desc: 'Các dụng cụ phía sau chạy sau N giây.', params: [['sec', 'Giây', 'num', 0.05, 30, 0.05, 0.3]] },
  repeat: { group: 'flow', icon: '🔁', name: 'Lặp lại', desc: 'Chạy các dụng cụ bên trong nhiều lần, cách nhau N giây.', params: [['times', 'Số lần', 'num', 2, 100, 1, 3], ['every', 'Cách nhau (giây)', 'num', 0, 5, 0.05, 0.25]], slots: { do: 'mỗi lần' } },
  chance: { group: 'flow', icon: '🎲', name: 'Có tỉ lệ', desc: 'Chỉ chạy bên trong khi may mắn.', params: [['pct', 'Tỉ lệ (%)', 'num', 1, 100, 1, 30]], slots: { do: 'nếu may mắn' } },
  cond: { group: 'flow', icon: '❓', name: 'Nếu ... không thì', desc: 'Kiểm tra điều kiện rồi chọn nhánh.', params: [['test', 'Điều kiện', 'select', { hpBelow: 'Máu người tung chiêu dưới (%)', hpAbove: 'Máu người tung chiêu trên (%)', near: 'Số mục tiêu quanh đây ít nhất', boss: 'Mục tiêu vừa trúng là trùm', grounded: 'Người chơi đang đứng trên đất', varAtLeast: 'Biến (tên bên dưới) ≥ giá trị', varBelow: 'Biến (tên bên dưới) < giá trị' }, 'hpBelow'], ['value', 'Giá trị', 'num', -9999, 9999, 1, 30], ['name', 'Tên biến (nếu kiểm tra biến)', 'text', 'dem']], slots: { do: 'thì', else: 'không thì' } },
  setvar: { group: 'flow', icon: '🔢', name: 'Biến / bộ đếm', desc: 'Đặt hoặc cộng một biến (dùng chung cả lượt chơi) - kết hợp "Nếu biến ≥" để làm combo, tích điểm, đòn thứ N...', params: [['name', 'Tên biến', 'text', 'dem'], ['op', 'Cách', 'select', { add: 'Cộng thêm', set: 'Đặt bằng' }, 'add'], ['value', 'Giá trị', 'num', -9999, 9999, 1, 1]] },
  use: { group: 'flow', icon: '🔗', name: 'Dùng kỹ năng khác', desc: 'Lắp cả một kỹ năng đã làm vào đây (tại vị trí, hướng hiện tại) - ghép kỹ năng nhỏ thành kỹ năng lớn.', params: [['ability', 'Kỹ năng', 'ability', '']] },
  code: { group: 'flow', icon: '✍', name: 'Mã tự viết', desc: 'Gõ mã JavaScript bất kỳ (dùng được tg, caster, c.x, c.y, c.angle, c.target) - khi dụng cụ có sẵn chưa đủ.', params: [['src', 'Mã', 'code', "tg.say(c.x, c.y - 16, 'Xin chào!');"]] },
  turn: { group: 'flow', icon: '↻', name: 'Xoay hướng', desc: 'Đổi hướng cho các dụng cụ phía sau (độ, hoặc quay về mục tiêu gần nhất).', params: [['mode', 'Cách xoay', 'select', { by: 'Xoay thêm (°)', nearest: 'Hướng về mục tiêu gần nhất', up: 'Hướng lên trời', down: 'Hướng xuống đất' }, 'by'], ['deg', 'Độ', 'num', -360, 360, 5, 180]] },
  wall: { group: 'world', icon: '🧱', name: 'Dựng tường tạm', desc: 'Dựng một bức tường (chắn đường, chắn đạn) trước mặt rồi tự biến mất.', params: [['length', 'Dài (ô)', 'num', 1, 1000, 1, 3], ['duration', 'Tồn tại (giây)', 'num', 0.5, 120, 0.5, 4], ['color', 'Màu', 'color', '#9fd8ff']] },
  hazard: { group: 'world', icon: '☠', name: 'Vùng nguy hiểm', desc: 'Để lại một vùng gây sát thương liên tục (lửa cháy, đầm độc...).', params: [['radius', 'Bán kính', 'num', 10, 400, 5, 32], ['dps', 'Sát thương / giây', 'num', 1, 999, 1, 8], ['duration', 'Tồn tại (giây)', 'num', 0.5, 120, 0.5, 4], ['color', 'Màu', 'color', '#7dff6a']] },
};
const SLOT_KEYS = ['fly', 'before', 'hit', 'end', 'do', 'else'];

const num = (v, d, min = -Infinity, max = Infinity) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : d;
};
const str = (v) => JSON.stringify(String(v ?? ''));
const idOk = (s) => /^[\w-]{1,48}$/.test(String(s));
const isHex = (c) => /^#[0-9a-f]{6}$/i.test(String(c ?? ''));

/** Một dụng cụ mới với giá trị mặc định. */
export function newTool(t, extra = {}) {
  const spec = TOOLS[t] ?? TOOLS.fx;
  const a = { t: TOOLS[t] ? t : 'fx' };
  for (const p of spec.params) a[p[0]] = p[2] === 'num' ? p[6] : p[2] === 'select' ? p[4] : p[3];
  for (const k of Object.keys(spec.slots ?? {})) a[k] = [];
  return { ...a, ...extra };
}
/** Làm sạch một dụng cụ (đệ quy, sâu tối đa 6 tầng, tối đa 40 dụng cụ mỗi ô). */
export function cleanTool(x, depth = 0) {
  if (!x || typeof x !== 'object' || !TOOLS[x.t]) return null;
  const spec = TOOLS[x.t];
  const out = { t: x.t };
  for (const p of spec.params) {
    const [k, , type] = p;
    const v = x[k];
    if (type === 'num') out[k] = num(v, p[6], p[3], p[4]);
    else if (type === 'select') out[k] = Object.hasOwn(p[3], v) ? v : p[4];
    else if (type === 'color') out[k] = isHex(v) ? v : p[3];
    else if (type === 'fx') out[k] = v === '' || FX_KINDS[v] ? v ?? p[3] : p[3];
    else if (type === 'sound') out[k] = typeof v === 'string' && (v === '' || SKILL_SOUNDS[v] || v.startsWith('asset:')) ? v : p[3];
    else if (type === 'sprite') out[k] = typeof v === 'string' && v ? v.slice(0, 80) : p[3];
    else if (type === 'enemy' || type === 'ability') out[k] = typeof v === 'string' && (v === '' || idOk(v)) ? v : '';
    else if (type === 'code') out[k] = String(v ?? p[3]).slice(0, 4000);
    else out[k] = String(v ?? p[3]).slice(0, 60);
  }
  for (const k of Object.keys(spec.slots ?? {})) out[k] = depth < 6 && Array.isArray(x[k]) ? x[k].slice(0, 40).map((y) => cleanTool(y, depth + 1)).filter(Boolean) : [];
  return out;
}

/**
 * Kỹ năng mới. owner: 'hero' | 'enemy' (kỹ năng nhân vật, gán cho nhân vật chính / kẻ địch) hoặc 'env' (môi trường).
 * Kỹ năng nhân vật: users = { hero, enemies: [mã kẻ địch] } - một kỹ năng gán được cho nhiều nhân vật;
 * trigger = cách nhân vật chính dùng, etrigger = cách kẻ địch dùng.
 */
export function newAbility(owner = 'hero', extra = {}) {
  const { trigger, enemy, ...rest } = extra;
  const env = owner === 'env';
  return {
    name: 'Kỹ năng mới', desc: '', icon: 'bow', owner: env ? 'env' : 'char',
    users: { hero: owner === 'hero', enemies: owner === 'enemy' && enemy ? [enemy] : [] },
    biome: 'all', tile: null,
    trigger: { type: env ? 'timer' : 'key', every: 6, chance: 30, range: 200, ...(owner !== 'enemy' ? trigger ?? {} : {}) },
    etrigger: { type: 'timer', every: 5, chance: 30, range: 200, ...(owner === 'enemy' ? trigger ?? {} : {}) },
    cooldown: 1.2,
    actions: [newTool('sound', { name: 'magic' }), newTool('shoot')],
    ...rest,
  };
}

/** Kỹ năng kiểu cũ (dây chuyền: deliveries / effects / self / fx / sound) → chương trình dụng cụ. */
function fromLegacy(a) {
  const map = { bolt: 'single', fan: 'fan', ring: 'ring', rain: 'rain', wave: 'wave' };
  const hit = [];
  const e = a.effects ?? {};
  if (e.knock) hit.push(newTool('knock', { power: e.knock }));
  if (e.pull) hit.push(newTool('pull', { power: e.pull }));
  if (e.stun) hit.push(newTool('stun', { sec: e.stun }));
  if (e.slow) hit.push(newTool('slow', { pct: e.slow, sec: e.slowTime ?? 2 }));
  if (e.burn) hit.push(newTool('burn', { dps: e.burn, sec: e.burnTime ?? 3 }));
  if (e.lifesteal) hit.push(newTool('lifesteal', { pct: e.lifesteal }));
  if (a.fx?.hit) hit.push(newTool('fx', { kind: a.fx.hit, count: 8 }));
  if (a.sound?.hit) hit.push(newTool('sound', { name: a.sound.hit }));
  const out = [];
  if (a.sound?.cast) out.push(newTool('sound', { name: a.sound.cast }));
  if (a.fx?.cast) out.push(newTool('fx', { kind: a.fx.cast }));
  if (a.fx?.shake) out.push(newTool('shake', { power: a.fx.shake }));
  if (a.fx?.flash) out.push(newTool('flash', { color: a.fx.flash }));
  const dmg = a.damage ?? 12;
  for (const d of a.deliveries ?? []) {
    const vis = { color: d.color, sprite: d.sprite, size: d.size, trail: d.trail ?? '', damage: dmg };
    if (map[d.type]) out.push(newTool('shoot', { ...vis, pattern: d.type === 'bolt' && d.count > 1 ? 'fan' : map[d.type], count: d.count ?? 1, spread: d.spread ?? (d.count > 1 ? 7 * d.count : 0), speed: d.speed, pierce: d.pierce ?? 0, homing: d.homing ?? 0, range: d.range ?? 260, hit: structuredClone(hit) }));
    else if (d.type === 'nova') out.push(newTool('area', { radius: d.radius, delay: d.delay, color: d.color, damage: dmg, hit: structuredClone(hit) }));
    else if (d.type === 'beam') out.push(newTool('beam', { length: d.length, width: d.width, color: d.color, damage: dmg, hit: structuredClone(hit) }));
    else if (d.type === 'chain') out.push(newTool('chain', { count: d.count, range: d.range, color: d.color, damage: dmg, hit: structuredClone(hit) }));
    else if (d.type === 'dash') out.push(newTool('dash', { distance: d.distance, damage: dmg, trail: d.trail ?? 'magic', hit: structuredClone(hit) }));
    else if (d.type === 'orbit') out.push(newTool('orbit', { ...vis, count: d.count, radius: d.radius, duration: d.duration, hit: structuredClone(hit) }));
    else if (d.type === 'trap') out.push(newTool('trap', { delay: d.delay, radius: d.radius, color: d.color, damage: dmg, hit: structuredClone(hit) }));
    else if (d.type === 'summon') out.push(newTool('summon', { count: d.count }));
  }
  const s = a.self ?? {};
  if (s.heal) out.push(newTool('heal', { amount: s.heal }));
  if (s.shield) out.push(newTool('shield', { sec: s.shield }));
  if (s.haste) out.push(newTool('haste', { pct: s.haste, sec: s.hasteTime ?? 3 }));
  return out;
}

/** Làm sạch một kỹ năng (dữ liệu từ AI / file / người dùng). */
export function cleanAbility(a) {
  const src = a && typeof a === 'object' ? a : {};
  const env = src.owner === 'env';
  // kiểu cũ: owner 'hero' / 'enemy' (+ enemy) → kỹ năng nhân vật có danh sách người dùng
  const legacyEnemy = src.owner === 'enemy';
  const base = newAbility(env ? 'env' : 'hero');
  const out = { ...base, ...src, owner: env ? 'env' : 'char' };
  const users = src.users && typeof src.users === 'object' ? src.users : { hero: !legacyEnemy, enemies: legacyEnemy && src.enemy ? [src.enemy] : [] };
  out.users = { hero: Boolean(users.hero), enemies: [...new Set((Array.isArray(users.enemies) ? users.enemies : []).filter(idOk))].slice(0, 50) };
  out.name = String(out.name || 'Kỹ năng').slice(0, 40);
  out.desc = String(out.desc ?? '').slice(0, 200);
  out.icon = ['bow', 'knives', 'bomb'].includes(out.icon) ? out.icon : 'bow';
  out.trigger = { ...base.trigger, ...(legacyEnemy && !src.users ? {} : src.trigger ?? {}) };
  out.etrigger = { ...base.etrigger, ...(src.etrigger ?? (legacyEnemy ? src.trigger : {}) ?? {}) };
  const fam = env ? 'env' : 'hero';
  if (!TRIGGERS[fam][out.trigger.type]) out.trigger.type = Object.keys(TRIGGERS[fam])[0];
  if (!TRIGGERS.enemy[out.etrigger.type]) out.etrigger.type = 'timer';
  delete out.enemy;
  out.cooldown = num(out.cooldown, 1.2, 0.1, 30);
  const actions = Array.isArray(src.actions) ? src.actions : src.deliveries ? fromLegacy(src) : base.actions;
  out.actions = actions.slice(0, 40).map((x) => cleanTool(x)).filter(Boolean);
  for (const k of ['deliveries', 'effects', 'self', 'fx', 'sound', 'damage']) delete out[k];
  if (out.biome !== 'all' && !idOk(out.biome)) out.biome = 'all';
  if (out.tile && !CUSTOM_TILES.includes(out.tile)) out.tile = null;
  out.ejected = Boolean(out.ejected);
  return out;
}

/** Duyệt mọi dụng cụ (cả trong ô lồng). */
export function eachTool(list, fn) {
  for (const x of list ?? []) {
    fn(x);
    for (const k of SLOT_KEYS) if (Array.isArray(x[k])) eachTool(x[k], fn);
  }
}
/** Sát thương lớn nhất của kỹ năng (hiện ở thẻ kỹ năng). */
export const abilityDamage = (a) => {
  let m = 0;
  eachTool(a.actions, (x) => { if (x.damage > m) m = x.damage; if (x.t === 'hurt' && x.amount > m) m = x.amount; });
  return m;
};

// ---------------------------------------------------------------- dịch thành mã
/**
 * Mã cho một danh sách dụng cụ. c = tên biến ngữ cảnh { x, y, angle, target, dmg, ox, oy } (vị trí, hướng hiện tại,
 * mục tiêu vừa trúng nếu ở trong ô "khi trúng"). "Chờ" bọc phần còn lại trong tg.after.
 */
function genList(list, c, ind, side, n) {
  const pad = '  '.repeat(ind);
  const out = [];
  for (let i = 0; i < list.length; i++) {
    const x = list[i];
    if (x.t === 'wait') {
      const rest = genList(list.slice(i + 1), c, ind + 1, side, n);
      out.push(`${pad}tg.after(${x.sec}, () => {\n${rest}\n${pad}});`);
      break;
    }
    out.push(genTool(x, c, ind, side, n));
  }
  return out.filter(Boolean).join('\n');
}
function genTool(x, c, ind, side, n) {
  const pad = '  '.repeat(ind);
  const sub = (list, cc, extraInd = 1) => (list?.length ? genList(list, cc, ind + extraInd, side, n) : '');
  const slot = (key, vars) => {
    if (!x[key]?.length) return 'null';
    const cc = `c${++n.v}`;
    const head = key === 'end' || key === 'fly' ? `(x, y, a) => {\n${pad}  const ${cc} = { ...${c}, x, y, angle: a ?? ${c}.angle, target: null, ox: ${c}.x, oy: ${c}.y };` : `(t) => {\n${pad}  const ${cc} = { ...${c}, x: t.x, y: t.y - 4, target: t, dmg: ${vars}, ox: ${c}.x, oy: ${c}.y };`;
    return `${head}\n${sub(x[key], cc)}\n${pad}}`;
  };
  const base = `side: ${str(side)}, caster, x: ${c}.x, y: ${c}.y, angle: ${c}.angle`;
  const T = `${c}.target`;
  switch (x.t) {
    case 'shoot':
      return `${pad}tg.shot({ ${base}, pattern: ${str(x.pattern)}, count: ${x.count}, spread: ${(x.spread * Math.PI / 180).toFixed(3)}, damage: ${x.damage}, speed: ${x.speed}, range: ${x.range}, pierce: ${x.pierce}, homing: ${x.homing}, gravity: ${x.gravity}, sprite: ${str(x.sprite)}, color: ${str(x.color)}, size: ${x.size}, trail: ${str(x.trail)}, flyEvery: ${x.flyEvery},\n${pad}  onFly: ${slot('fly')},\n${pad}  onHit: ${slot('hit', x.damage)},\n${pad}  onEnd: ${slot('end')} });`;
    case 'area': {
      const before = x.before?.length ? `${sub(x.before, c, 0)}\n` : '';
      const after = x.end?.length ? `\n${pad}tg.after(${x.delay}, () => {\n${sub(x.end, c)}\n${pad}});` : '';
      return `${before}${pad}tg.nova({ ${base}, radius: ${x.radius}, damage: ${x.damage}, delay: ${x.delay}, color: ${str(x.color)},\n${pad}  onHit: ${slot('hit', x.damage)} });${after}`;
    }
    case 'beam': return `${pad}tg.beam({ ${base}, length: ${x.length}, width: ${x.width}, damage: ${x.damage}, color: ${str(x.color)},\n${pad}  onHit: ${slot('hit', x.damage)} });`;
    case 'chain': return `${pad}tg.chain({ ${base}, count: ${x.count}, range: ${x.range}, damage: ${x.damage}, color: ${str(x.color)},\n${pad}  onHit: ${slot('hit', x.damage)} });`;
    case 'dash': return `${pad}tg.dash({ ${base}, distance: ${x.distance}, damage: ${x.damage}, trail: ${str(x.trail)},\n${pad}  onHit: ${slot('hit', x.damage)} });`;
    case 'orbit': return `${pad}tg.orbit({ ${base}, count: ${x.count}, radius: ${x.radius}, duration: ${x.duration}, damage: ${x.damage}, sprite: ${str(x.sprite)}, color: ${str(x.color)}, size: ${x.size}, trail: ${str(x.trail)},\n${pad}  onHit: ${slot('hit', x.damage)} });`;
    case 'trap': return `${pad}tg.trap({ ${base}, delay: ${x.delay}, radius: ${x.radius}, damage: ${x.damage}, color: ${str(x.color)},\n${pad}  onPlace: ${slot('before')},\n${pad}  onHit: ${slot('hit', x.damage)},\n${pad}  onEnd: ${slot('end')} });`;
    case 'summon': return side === 'player' ? `${pad}// (triệu hồi dùng cho kẻ địch / môi trường)` : `${pad}tg.summon({ ${base}, count: ${x.count}${x.enemy ? `, enemy: ${str(x.enemy)}` : ''} });`;
    case 'hurt': return `${pad}if (${T}) tg.damageTarget(${str(side)}, ${T}, ${x.amount}, ${c}.ox ?? ${c}.x, ${c}.oy ?? ${c}.y);`;
    case 'knock': return `${pad}${T}?.knock(${x.power}, ${c}.ox ?? ${c}.x, ${c}.oy ?? ${c}.y);`;
    case 'pull': return `${pad}${T}?.knock(-${x.power}, ${c}.ox ?? ${c}.x, ${c}.oy ?? ${c}.y);`;
    case 'stun': return `${pad}${T}?.stun(${x.sec});`;
    case 'slow': return `${pad}${T}?.slow(${(1 - x.pct / 100).toFixed(2)}, ${x.sec});`;
    case 'burn': return `${pad}${T}?.burn(${x.dps}, ${x.sec});`;
    case 'lifesteal': return `${pad}if (${T}) caster?.heal(Math.max(1, Math.round((${c}.dmg ?? 0) * ${x.pct / 100})));`;
    case 'heal': return `${pad}caster?.heal(${x.amount});`;
    case 'shield': return `${pad}caster?.invincible(${x.sec});`;
    case 'haste': return `${pad}caster?.haste(${(1 + x.pct / 100).toFixed(2)}, ${x.sec});`;
    case 'blink': return `${pad}if (caster) tg.blink(caster, ${x.distance}, ${c}.angle);`;
    case 'invisible': return side === 'player' ? `${pad}tg.player.invisible(${x.sec});` : `${pad}caster?.tint?.('#6a5a8a'); tg.after(${x.sec}, () => caster?.tint?.(null));`;
    case 'pose': return `${pad}if (caster) tg.pose(caster, ${str(x.kind)});`;
    case 'leap': return `${pad}if (caster) tg.leap(caster, ${x.power});`;
    case 'fx': return x.kind ? `${pad}tg.fx(${str(x.kind)}, ${c}.x, ${c}.y, ${x.count});` : '';
    case 'sticker': return `${pad}tg.sticker({ sprite: ${str(x.sprite)}, x: ${c}.x + ${x.ox}, y: ${c}.y + ${x.oy}, angle: ${x.dir === 'yes' ? `${c}.angle` : 0}, size: ${x.size}, duration: ${x.duration}, anim: ${str(x.anim)}, color: ${str(x.color)}, blend: ${str(x.blend)}, alpha: ${x.alpha}, fade: ${x.fade !== 'no'} });`;
    case 'sound': return x.name ? `${pad}tg.sound(${str(x.name)});` : '';
    case 'shake': return `${pad}tg.shake(${x.power}, 180);`;
    case 'flash': return `${pad}tg.flash(${str(x.color)}, 90);`;
    case 'say': return `${pad}tg.say(${c}.x, ${c}.y - 14, ${str(x.text)}, 1000, ${str(x.color)});`;
    case 'repeat': {
      if (!x.do?.length) return '';
      return `${pad}for (let i = 0; i < ${x.times}; i++) tg.after(i * ${x.every}, () => {\n${sub(x.do, c)}\n${pad}});`;
    }
    case 'chance': return x.do?.length ? `${pad}if (tg.chance(${x.pct / 100})) {\n${sub(x.do, c)}\n${pad}}` : '';
    case 'cond': {
      const test = {
        hpBelow: `(caster ? caster.hp / Math.max(1, caster.maxHp) * 100 : 100) < ${x.value}`,
        hpAbove: `(caster ? caster.hp / Math.max(1, caster.maxHp) * 100 : 0) > ${x.value}`,
        near: `tg.countNear(${str(side)}, ${c}.x, ${c}.y, 120) >= ${x.value}`,
        boss: `Boolean(${T}?.boss)`,
        grounded: 'tg.player.grounded',
        varAtLeast: `(tg.vars[${str(x.name || 'dem')}] ?? 0) >= ${x.value}`,
        varBelow: `(tg.vars[${str(x.name || 'dem')}] ?? 0) < ${x.value}`,
      }[x.test];
      return `${pad}if (${test}) {\n${sub(x.do, c)}\n${pad}}${x.else?.length ? ` else {\n${sub(x.else, c)}\n${pad}}` : ''}`;
    }
    case 'turn': {
      const v = x.mode === 'nearest' ? `tg.aimAt(${str(side)}, ${c})` : x.mode === 'up' ? '-Math.PI / 2' : x.mode === 'down' ? 'Math.PI / 2' : `${c}.angle + ${(x.deg * Math.PI / 180).toFixed(3)}`;
      return `${pad}${c}.angle = ${v};`;
    }
    case 'setvar': {
      const key = str(String(x.name || 'dem').slice(0, 30));
      return x.op === 'set' ? `${pad}tg.vars[${key}] = ${x.value};` : `${pad}tg.vars[${key}] = (tg.vars[${key}] ?? 0) + ${x.value};`;
    }
    case 'use': {
      const other = n.p?.abilities?.[x.ability];
      if (!other || n.stack.includes(x.ability) || n.stack.length > 3) return `${pad}// (không lắp được kỹ năng "${x.ability}" - không có hoặc lắp vòng)`;
      n.stack.push(x.ability);
      const body = genList(cleanAbility(other).actions, c, ind, side, n);
      n.stack.pop();
      return `${pad}// ↓ kỹ năng "${String(other.name).replace(/\n/g, ' ')}"\n${body}`;
    }
    case 'code': return `${pad}{ // mã tự viết\n${String(x.src).split('\n').map((l) => `${pad}  ${l}`).join('\n')}\n${pad}}`;
    case 'wall': return `${pad}tg.wall(${c}.x, ${c}.y, ${c}.angle, ${x.length}, ${x.duration}, ${str(x.color)});`;
    case 'hazard': return `${pad}tg.hazard({ side: ${str(side)}, caster, x: ${c}.x, y: ${c}.y, radius: ${x.radius}, dps: ${x.dps}, duration: ${x.duration}, color: ${str(x.color)} });`;
    default: return '';
  }
}

/** Dịch kỹ năng thành mã chạy được: một mô-đun cho mỗi người dùng (nhân vật chính, từng kẻ địch) hoặc cho môi trường.
 * Trả về danh sách { kind, id, path, code } (kind / id như file ở Xưởng mã). */
export function compileAbility(a, aid, p) {
  a = cleanAbility(a);
  const out = [];
  const key = aid.replace(/\W/g, '_');
  const make = (side) => {
    const n = { v: 0, p, stack: [aid] };
    return `/** Tung chiêu "${a.name.replace(/\*\//g, '')}". caster = người tung (nhân vật / kẻ địch / null nếu môi trường). */
function cast(tg, caster, x, y, angle) {
  const c = { x, y, angle, target: null };
${genList(a.actions, 'c', 1, side, n)}
}
`;
  };
  const head = (who) => `// Kỹ năng "${a.name.replace(/\n/g, ' ')}" - lắp ghép ở Xưởng kỹ năng (${who}).${a.desc ? `\n// ${a.desc.replace(/\n/g, ' ')}` : ''}\n`;
  if (a.owner === 'env') {
    const T = a.trigger;
    const cast = make('enemy');
    const near = 'tg.player.x + tg.random(-60, 60), tg.player.y - 4';
    const inBiome = a.biome && a.biome !== 'all' ? `if (tg.level.biomeId !== ${str(a.biome)}) return;\n  ` : '';
    if ((T.type === 'touch' || T.type === 'use') && a.tile) {
      const trig = `function ${T.type}(tg, cell) {\n  if (tg.time - (cell.data.cd ?? -99) < ${a.cooldown}) return;\n  cell.data.cd = tg.time;\n  cast(tg, null, cell.px, cell.py, tg.angle({ x: cell.px, y: cell.py }, tg.player));\n}\n`;
      out.push({ kind: 'tile', id: a.tile, path: `ability/${aid}.js`, code: `${head('môi trường')}${cast}\n${trig}` });
    } else {
      const trig = T.type === 'start'
        ? `function start(tg) {\n  ${inBiome}cast(tg, null, ${near}, Math.PI / 2);\n}\n`
        : `function start(tg) {\n  ${inBiome}tg.every(${num(T.every, 6, 1, 60)}, () => cast(tg, null, ${near}, Math.PI / 2));\n}\n`;
      out.push({ kind: 'game', id: aid, path: `ability/${aid}.js`, code: `${head('môi trường')}${cast}\n${trig}` });
    }
    return out;
  }
  if (a.users.hero) {
    const T = a.trigger;
    const cast = make('player');
    const heroCaster = 'tg.player, tg.player.x, tg.player.y - 4, tg.player.aim';
    // luôn có hàm use: kỹ năng gắn được vào bất kỳ nút nào / tổ hợp phím
    out.push({ kind: 'skill', id: aid, path: `skill/${aid}.js`, code: `${head('nhân vật chính')}${cast}\nfunction use(tg, skill) {\n  cast(tg, ${heroCaster});\n}\n` });
    if (T.type !== 'key') {
      const hook = { attack: 'attack(tg)', jump: 'jump(tg)', hurt: 'hurt(tg, amount)', kill: 'kill(tg, enemy)', lowhp: 'lowhp(tg)', roll: 'roll(tg)', gold: 'gold(tg)', interact: 'interact(tg, label)' }[T.type];
      const trig = T.type === 'timer'
        ? `function start(tg) {\n  tg.every(${num(T.every, 6, 1, 60)}, () => cast(tg, ${heroCaster}));\n}\n`
        : `function ${hook} {\n  ${T.type === 'attack' ? `if (!tg.chance(${num(T.chance, 30, 1, 100) / 100})) return;\n  ` : ''}if (tg.time - (tg.vars.cd_${key} ?? -99) < ${a.cooldown}) return;\n  tg.vars.cd_${key} = tg.time;\n  cast(tg, ${heroCaster});\n}\n`;
      out.push({ kind: 'hero', id: aid, path: `ability/${aid}.js`, code: `${head('nhân vật chính')}${cast}\n${trig}` });
    }
  }
  const enemies = a.users.enemies.filter((id) => !p?.enemies || p.enemies[id]);
  if (enemies.length) {
    const T = a.etrigger;
    const cast = make('enemy');
    const fire = `cast(tg, e, e.x, e.y - 6, tg.angle(e, tg.player))`;
    const k = `k_${key}`;
    let trig;
    if (T.type === 'timer') trig = `function update(tg, e, dt) {\n  e.data.${k} = (e.data.${k} ?? tg.random(0.6, ${num(T.every, 5, 1, 60)})) - dt;\n  if (e.data.${k} > 0 || !e.active || tg.distance(e, tg.player) > ${num(T.range, 200, 40, 400)}) return;\n  e.data.${k} = ${num(T.every, 5, 1, 60)};\n  ${fire};\n}\n`;
    else if (T.type === 'hurt') trig = `function hit(tg, e, dmg) {\n  if (tg.chance(${num(T.chance, 30, 1, 100) / 100}) && tg.time - (e.data.${k} ?? -99) > ${a.cooldown}) {\n    e.data.${k} = tg.time;\n    tg.after(0.05, () => !e.dead && ${fire});\n  }\n  return dmg;\n}\n`;
    else if (T.type === 'rage') trig = `function update(tg, e, dt) {\n  if (e.data.${k} || e.hp > e.maxHp / 2) return;\n  e.data.${k} = true;\n  tg.say(e.x, e.y - 20, '!!', 900, '#ff6a6a');\n  ${fire};\n}\n`;
    else trig = `function die(tg, e) {\n  ${fire};\n}\n`;
    for (const eid of enemies) out.push({ kind: 'enemy', id: eid, path: `ability/${aid}@${eid}.js`, code: `${head(`kẻ địch "${p?.enemies?.[eid]?.name ?? eid}"`)}${cast}\n${trig}` });
  }
  return out;
}

/** Các kỹ năng đã dịch (bỏ kỹ năng đã "chuyển thành mã" - lúc đó file mã chạy thay). */
export function compiledAbilities(p) {
  return Object.entries(p?.abilities ?? {}).filter(([id, a]) => idOk(id) && a && !a.ejected && a.on !== false).flatMap(([id, a]) => compileAbility(a, id, p));
}

/** Trộn nhiều kỹ năng: giữ người dùng / kích hoạt của kỹ năng đầu, nối chương trình của mọi kỹ năng thành một combo. */
export function mixAbilities(list) {
  const items = list.map(cleanAbility);
  const out = cleanAbility(structuredClone(items[0]));
  const w0 = items[0].name.split(/\s+/);
  const w1 = items.at(-1).name.split(/\s+/);
  const joined = `${w0.slice(0, Math.max(1, w0.length - 1)).join(' ')} ${w1.at(-1)}`.trim();
  out.name = (joined === items[0].name || joined === items.at(-1).name ? `${items[0].name} Hợp Nhất` : joined).slice(0, 40);
  out.desc = `Trộn từ: ${items.map((a) => a.name).join(' + ')}.`;
  out.actions = items.flatMap((a, i) => (i ? [newTool('wait', { sec: 0.15 }), ...structuredClone(a.actions)] : structuredClone(a.actions))).slice(0, 40);
  out.cooldown = Math.round(Math.max(...items.map((a) => a.cooldown)) * 1.2 * 10) / 10;
  if (out.owner === 'char') out.users = { hero: items.some((a) => a.users?.hero), enemies: [...new Set(items.flatMap((a) => a.users?.enemies ?? []))] };
  out.ejected = false;
  return cleanAbility(out);
}
