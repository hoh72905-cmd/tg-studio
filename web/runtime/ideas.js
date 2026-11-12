// Bộ gợi ý ý tưởng nội dung game (tiếng Việt): tên game, cốt truyện, chương, màn, trùm, lời thoại.
// Chạy hoàn toàn trên trình duyệt, không cần mạng. rng: hàm trả số ngẫu nhiên 0..1 (để tạo lại đúng kết quả theo seed).

const pick = (rng, list) => list[Math.floor(rng() * list.length) % list.length];

/** Kho từ theo bối cảnh. */
export const MOODS = {
  kingdom: {
    name: 'Vương quốc sụp đổ',
    places: ['Thành Cổ', 'Hầm Mộ Hoàng Gia', 'Pháo Đài Đá', 'Thư Viện Cấm', 'Ngai Vàng Đổ Nát', 'Cầu Treo Gió', 'Tháp Canh Phía Bắc', 'Đại Sảnh Tro Tàn', 'Lò Rèn Cổ', 'Nhà Nguyện Bỏ Hoang'],
    villains: ['Vua Bóng Tối', 'Hiệp Sĩ Phản Bội', 'Pháp Sư Tro Tàn', 'Kẻ Gác Lò', 'Nữ Hoàng Xương'],
    artifacts: ['Vương Miện Ánh Sáng', 'Thanh Kiếm Bình Minh', 'Ngọn Lửa Vĩnh Cửu', 'Ấn Rồng', 'Hòn Đá Thề Nguyện'],
    titles: ['Chinh Phục Vương Quốc', 'Lời Thề Hiệp Sĩ', 'Vương Miện Tro Tàn', 'Ngai Vàng Bóng Tối', 'Huyền Thoại Pháo Đài'],
    chapters: ['Khởi Hành', 'Bức Tường Đầu Tiên', 'Lòng Đất', 'Bóng Tối Trỗi Dậy', 'Trận Chiến Cuối'],
  },
  forest: {
    name: 'Khu rừng phép thuật',
    places: ['Bìa Rừng', 'Suối Ngọc', 'Hang Rễ Cây', 'Đồi Nấm', 'Thung Lũng Sương', 'Cây Cổ Thụ', 'Vách Đá Gió', 'Hồ Gương', 'Rừng Ảo Ảnh', 'Đỉnh Hoàng Hôn'],
    villains: ['Ếch Chúa', 'Người Cây Già', 'Phù Thủy Rêu', 'Đại Bàng Đen', 'Mẹ Nhện'],
    artifacts: ['Hạt Giống Sự Sống', 'Chiếc Lá Vàng', 'Giọt Sương Thần', 'Trái Tim Rừng', 'Ngọc Lục Bảo'],
    titles: ['Rừng Xanh Phiêu Lưu', 'Trái Tim Khu Rừng', 'Hành Trình Lá Vàng', 'Bí Mật Cây Cổ Thụ', 'Mùa Hè Phép Thuật'],
    chapters: ['Tiếng Gọi Của Rừng', 'Sâu Trong Tán Lá', 'Dưới Rễ Cây', 'Đỉnh Núi Gió', 'Trái Tim Rừng'],
  },
  night: {
    name: 'Đêm ma quái',
    places: ['Nghĩa Địa Cũ', 'Thị Trấn Bỏ Hoang', 'Đầm Lầy Sương', 'Nhà Thờ Đổ', 'Hầm Mộ Ẩm', 'Cầu Trăng Máu', 'Lăng Mộ Quý Tộc', 'Rừng Cây Khô', 'Giếng Cạn', 'Tháp Chuông'],
    villains: ['Chó Địa Ngục', 'Bá Tước Máu', 'Phù Thủy Đầm Lầy', 'Linh Hồn Lang Thang', 'Pháp Sư Lửa Tím'],
    artifacts: ['Cây Thánh Giá Bạc', 'Ngọn Đèn Linh Hồn', 'Cuốn Sách Phong Ấn', 'Chuông Bạc', 'Mặt Trăng Xanh'],
    titles: ['Đêm Trăng Máu', 'Lời Nguyền Thị Trấn', 'Thợ Săn Bóng Đêm', 'Đầm Lầy Nguyền Rủa', 'Chuông Lúc Nửa Đêm'],
    chapters: ['Đêm Đầu Tiên', 'Tiếng Chuông Xa', 'Sương Mù Dày Đặc', 'Trăng Máu', 'Bình Minh'],
  },
  neon: {
    name: 'Thành phố neon',
    places: ['Khu Chợ Đêm', 'Đường Cao Tốc Trên Không', 'Nhà Máy Bỏ Hoang', 'Tháp Dữ Liệu', 'Cống Ngầm', 'Khu Ổ Chuột Neon', 'Phòng Máy Chủ', 'Sân Thượng Mưa', 'Ga Tàu Đệm Từ', 'Trụ Sở Tập Đoàn'],
    villains: ['Giám Đốc Tập Đoàn', 'Trí Tuệ Nhân Tạo Nổi Loạn', 'Thủ Lĩnh Băng Đảng', 'Robot Chiến Đấu X-9', 'Drone Mẹ'],
    artifacts: ['Lõi Năng Lượng', 'Chìa Khoá Mã Hoá', 'Chip Ký Ức', 'Ổ Dữ Liệu Gốc', 'Mật Mã Bình Minh'],
    titles: ['Thành Phố Neon', 'Giao Thức Bóng Đêm', 'Mưa Trên Tầng 99', 'Kẻ Phá Mã', 'Dòng Điện Cuối Cùng'],
    chapters: ['Đêm Mưa', 'Phố Ngầm', 'Bên Trong Hệ Thống', 'Tháp Tập Đoàn', 'Khởi Động Lại'],
  },
};

export const HERO_NAMES = ['Lâm', 'An', 'Minh', 'Vy', 'Khôi', 'Hạ', 'Phong', 'Linh', 'Tùng', 'Mai', 'Bảo', 'Nguyệt'];
const HOOKS = [
  (h, v, a, p) => `${v} đã cướp ${a} và gieo bóng tối khắp ${p}. ${h} là người duy nhất còn đủ dũng khí lên đường.`,
  (h, v, a, p) => `Một đêm, ${p} bị ${v} tấn công. ${h} tỉnh dậy giữa đống đổ nát và thề sẽ tìm lại ${a}.`,
  (h, v, a, p) => `Lời tiên tri nói rằng chỉ ${a} mới đánh bại được ${v}. ${h} bắt đầu hành trình từ ${p}.`,
  (h, v, a, p) => `${h} từng phục vụ ${v} - cho tới khi biết sự thật. Giờ ${h} phải đi qua ${p} để sửa sai lầm.`,
];
const BEFORE = [
  (h, place, foe) => [[h, `Đây là ${place}... nghe nói ${foe} canh giữ nơi này.`], ['', 'Gió lạnh thổi qua. Có tiếng động phía trước.']],
  (h, place) => [['', `${h} đặt chân tới ${place}.`], [h, 'Không được dừng lại. Phải đi tiếp!']],
  (h, place, foe) => [[foe, 'Ngươi không nên tới đây.'], [h, `Ta sẽ đi qua ${place}, dù ngươi muốn hay không.`]],
  (h, place) => [[h, `${place}... im lặng quá. Phải cẩn thận.`]],
];
const AFTER = [
  (h, place) => [[h, `Đã qua được ${place}. Còn xa lắm mới tới đích.`]],
  (h) => [['', `${h} thở dốc, nhưng ánh mắt vẫn rực lửa.`]],
  (h, place, foe) => [[foe, 'Đây... chưa phải là kết thúc...'], [h, 'Với ngươi thì là kết thúc rồi.']],
  (h) => [[h, 'Mình mạnh lên rồi. Tiếp tục thôi!']],
];

export function gameTitle(rng, mood = 'kingdom') {
  return pick(rng, MOODS[mood].titles);
}
export function heroName(rng) {
  return pick(rng, HERO_NAMES);
}
export function premise(rng, mood, hero, villain) {
  const m = MOODS[mood];
  return pick(rng, HOOKS)(hero, villain ?? pick(rng, m.villains), pick(rng, m.artifacts), pick(rng, m.places));
}
export function villainName(rng, mood) {
  return pick(rng, MOODS[mood].villains);
}
export function chapterName(rng, mood, i) {
  return MOODS[mood].chapters[i] ?? `Chương ${i + 1}`;
}
/** Tên màn không trùng trong một lần tạo. */
export function stageNamer(rng, mood) {
  const pool = [...MOODS[mood].places].sort(() => rng() - 0.5);
  let i = 0;
  return () => pool[i++ % pool.length] + (i > pool.length ? ` ${Math.ceil(i / pool.length)}` : '');
}
/** Lời thoại trước / sau màn: mảng { speaker, text }. */
export function dialogue(rng, when, hero, place, foe) {
  const lines = pick(rng, when === 'before' ? BEFORE : AFTER)(hero, place, foe);
  return lines.map(([speaker, text]) => ({ speaker, text }));
}
