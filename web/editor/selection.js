// Mục đang chọn ở từng trang (phòng, vùng đất, kẻ địch, vũ khí, màn...) - để nút "▶ Thử phần này" chơi thử đúng thứ đang sửa.
export const selection = {};

/** Ghi mục đang chọn: key = 'room' | 'mapBiome' | 'biome' | 'enemy' | 'weapon' | 'skill' | 'stage'. */
export function setSelection(key, value) {
  if (selection[key] === value) return;
  selection[key] = value;
  window.dispatchEvent(new CustomEvent('tg-selection', { detail: key }));
}
