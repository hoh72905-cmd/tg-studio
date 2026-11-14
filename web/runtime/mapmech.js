// Cơ chế bản đồ (dùng chung cho trình biên tập và game, không cần Phaser).
// Mỗi cơ chế là một ký hiệu trong lưới bản đồ vẽ tay; thông số riêng của từng ô lưu ở biome.map.props["x,y"].

/**
 * genre: 'both' | 'platformer' | 'topdown'
 * props: danh sách thông số chỉnh được [khoá, nhãn, kiểu, mặc định, tuỳ chọn]
 */
export const MECHANICS = {
  s: { name: 'Công tắc', icon: '🔀', color: '#5ad1a0', genre: 'both', desc: 'Bấm E để gạt. Mở / đóng các khối công tắc cùng số kênh.', props: [['ch', 'Kênh (nối với khối cùng số)', 'number', 1, { min: 1, max: 9 }]] },
  I: { name: 'Khối công tắc', icon: '🧱', color: '#3fae86', genre: 'both', solid: true, desc: 'Khối chắn đường, biến mất khi gạt công tắc cùng kênh.', props: [['ch', 'Kênh', 'number', 1, { min: 1, max: 9 }], ['invert', 'Ngược lại: ban đầu mở, gạt thì đóng', 'checkbox', false]] },
  K: { name: 'Chìa khoá', icon: '🗝', color: '#ffd84a', genre: 'both', desc: 'Nhặt để mở một cổng khoá.' },
  G: { name: 'Cổng khoá', icon: '🚪', color: '#c9902c', genre: 'both', solid: true, desc: 'Chắn đường tới khi dùng một chìa khoá (bấm E).' },
  T: { name: 'Cổng dịch chuyển', icon: '🌀', color: '#b07aff', genre: 'both', desc: 'Bấm E để tới cổng khác cùng kênh.', props: [['ch', 'Kênh (cặp cổng cùng số)', 'number', 1, { min: 1, max: 9 }]] },
  J: { name: 'Bệ nhún', icon: '⏫', color: '#ff7ad9', genre: 'both', desc: 'Màn hình ngang: bật nhảy thật cao. Nhìn từ trên: tăng tốc vài giây.', props: [['power', 'Độ cao bật (màn hình ngang)', 'number', 560, { min: 300, max: 900, step: 20 }]] },
  M: { name: 'Bục di chuyển', icon: '↔', color: '#e0a060', genre: 'platformer', desc: 'Bục tự đi qua lại, đứng lên để đi cùng.', props: [['dir', 'Hướng', 'select', 'h', { h: 'Ngang', v: 'Dọc' }], ['dist', 'Quãng đường (ô)', 'number', 4, { min: 1, max: 20 }], ['speed', 'Tốc độ', 'number', 50, { min: 10, max: 160, step: 5 }]] },
  x: { name: 'Gạch vỡ', icon: '🟫', color: '#9b6b43', genre: 'platformer', solid: true, desc: 'Đứng lên một lúc thì vỡ, vài giây sau hiện lại.', props: [['delay', 'Vỡ sau (giây)', 'number', 0.5, { min: 0.1, max: 3, step: 0.1 }]] },
  H: { name: 'Thang', icon: '🪜', color: '#c8a26a', genre: 'platformer', desc: 'Đứng trên thang bấm ↑ / ↓ để leo, Space để nhảy ra.' },
  '~': { name: 'Nước', icon: '🌊', color: '#3a8de0', genre: 'both', desc: 'Màn hình ngang: rơi chậm, bấm nhảy liên tục để bơi. Nhìn từ trên: đi chậm.' },
  L: { name: 'Dung nham', icon: '🔥', color: '#ff6a1a', genre: 'both', desc: 'Chạm vào bị bỏng mất máu.', props: [['dmg', 'Sát thương', 'number', 20, { min: 1, max: 100 }]] },
  N: { name: 'Biển báo', icon: '🪧', color: '#d8c39a', genre: 'both', desc: 'Lại gần bấm E để đọc lời nhắn.', props: [['text', 'Lời nhắn', 'text', 'Chào mừng tới vùng đất này!']] },
  h: { name: 'Tim hồi máu', icon: '❤', color: '#ff5470', genre: 'both', desc: 'Nhặt để hồi máu.' },
  A: { name: 'Trang trí hình động', icon: '✨', color: '#8affc1', genre: 'both', desc: 'Hình động trang trí (người dân, cây, đuốc...), không va chạm. Kéo hình từ thư viện thả vào bản đồ.', props: [['sprite', 'Hình', 'sprite', ''], ['size', 'Chiều cao (px)', 'number', 0, { min: 0, max: 96 }], ['flip', 'Quay sang trái', 'checkbox', false]] },
};
/** Ô cơ chế tự tạo (Xưởng mã): tên, màu, ô đặc đặt trong project.code.tiles, hành vi viết bằng mã tile/<số>.js. */
export const CUSTOM_TILES = '123456789CEFOQRUVXYZdgijlmnpqrtuwyz'; // 35 loại ô tự tạo
/** Thông số chung của ô tự tạo (mã đọc bằng cell.props.value / cell.props.text). */
export const CUSTOM_TILE_PROPS = [['value', 'Giá trị (số)', 'number', 0, { min: -9999, max: 9999 }], ['text', 'Chữ', 'text', '']];
export const MECH_CHARS = Object.keys(MECHANICS).join('') + CUSTOM_TILES;
/** Mọi ký hiệu hợp lệ của bản đồ vẽ tay. */
export const MAP_CHARS = `#.=^vebafBcWkoPDS${MECH_CHARS}`;
/** Ký hiệu kẻ địch có thể chọn loại cụ thể (props.kind). */
export const ENEMY_MARKS = 'ebaf';

export const mechFor = (genre) => Object.entries(MECHANICS).filter(([, m]) => m.genre === 'both' || m.genre === genre);
export const propsKey = (x, y) => `${x},${y}`;
/** Thông số của một ô (có giá trị mặc định). */
export function cellProps(map, x, y, ch) {
  const own = map?.props?.[propsKey(x, y)] ?? {};
  const def = Object.fromEntries((MECHANICS[ch]?.props ?? (CUSTOM_TILES.includes(ch) ? CUSTOM_TILE_PROPS : [])).map(([k, , , d]) => [k, d]));
  return { ...def, ...own };
}
/** Làm sạch thông số: chỉ giữ ô có ký hiệu cần thông số, giá trị hợp lệ. */
export function cleanProps(rows, props) {
  const out = {};
  if (!props || typeof props !== 'object') return out;
  for (const [key, val] of Object.entries(props)) {
    const [x, y] = key.split(',').map(Number);
    const ch = rows[y]?.[x];
    if (!ch || !val || typeof val !== 'object') continue;
    const allowed = new Set([...(MECHANICS[ch]?.props ?? (CUSTOM_TILES.includes(ch) ? CUSTOM_TILE_PROPS : [])).map((p) => p[0]), ...(ENEMY_MARKS.includes(ch) || ch === 'B' ? ['kind'] : [])]);
    const keep = Object.fromEntries(Object.entries(val).filter(([k, v]) => allowed.has(k) && ['string', 'number', 'boolean'].includes(typeof v)).map(([k, v]) => [k, typeof v === 'string' ? v.slice(0, 300) : v]));
    if (Object.keys(keep).length) out[key] = keep;
  }
  return out;
}
