// Hướng dẫn bằng hình: mỗi bước một ảnh chụp thật của giao diện (assets/guide/<id>.jpg) kèm số đánh dấu.
// Vị trí số đánh dấu được đo tự động khi chụp ảnh (scripts/guide-shots.mjs) và lưu ở assets/guide/shots.json.
// prep: đoạn mã chạy trong trình biên tập trước khi chụp (chỉ dùng cho script chụp ảnh).

export const VISUAL_STEPS = [
  {
    id: 'home', tab: 'home', title: 'Bắt đầu: chọn cách làm game',
    intro: 'Trang chủ có 3 cách bắt đầu. Chọn cách hợp với bạn - cách nào cũng sửa tiếp được từng phần.',
    marks: [
      { sel: '[data-path="ai"]', text: 'Tạo bằng AI: gõ một câu ý tưởng rồi bấm "✨ AI tạo game" - có ngay game hoàn chỉnh để sửa.' },
      { sel: '[data-path="template"]', text: 'Sửa từ mẫu: bấm một ảnh mẫu để có bản của riêng bạn.' },
      { sel: '[data-path="blank"]', text: 'Làm từ trống: chọn góc nhìn, rồi đi lần lượt 6 bước.' },
      { sel: '.continue-card', text: 'Tiếp tục game đang làm, kèm việc nên làm tiếp theo.' },
      { sel: '#btn-search', text: 'Tìm nhanh mọi chức năng (Ctrl+K).' },
    ],
  },
  {
    id: 'workspace', tab: 'project', title: 'Giao diện làm việc',
    intro: 'Khi đang làm game, các phần cố định này luôn ở cùng một chỗ.',
    marks: [
      { sel: '#tabs', text: 'Thanh bên: các phần của game, xếp theo thứ tự làm.' },
      { sel: '#stepper', text: 'Thanh 6 bước: bước đang làm sáng màu, bước đã làm có dấu ✓.' },
      { sel: '#btn-test-step', text: '▶ Thử ngay: chơi thử đúng phần vừa làm.' },
      { sel: '#btn-next-step', text: 'Bước tiếp: sang bước sau.' },
      { sel: '#btn-undo', text: 'Hoàn tác (Ctrl+Z) ở mọi bước.' },
      { sel: '#btn-check', text: 'Kiểm tra lỗi logic, bấm vào lỗi để tới chỗ sửa.' },
    ],
  },
  {
    id: 'genre', tab: 'rules', title: 'Bước ① - Thể loại & luật chơi',
    intro: 'Quyết định game chơi như thế nào trước khi làm nhân vật và bản đồ.',
    marks: [
      { sel: '.pane-rules .wz-grid.two', text: 'Chọn góc nhìn: màn hình ngang (nhảy) hoặc nhìn từ trên (đi 8 hướng).' },
      { sel: '.pane-rules .genre-ai', text: 'Mô tả cách chơi bằng lời, AI thiết kế thể loại cho bạn.' },
      { sel: '.pane-rules .card .recipe-grid', text: 'Thể loại mẫu: bấm là áp dụng (đua tốc độ, sinh tồn, săn kho báu...).' },
      { sel: '#genre-test', text: 'Thử cách chơi vừa chọn.' },
    ],
  },
  {
    id: 'hero', tab: 'project', title: 'Bước ② - Nhân vật chính',
    intro: 'Bên trái là hình nhân vật, bên phải là thông số. Kéo thả để thay hình.',
    marks: [
      { sel: '.pane-project .stage', text: 'Sân khấu: kéo một hình (hoặc file ảnh trên máy) thả vào đây để thay nhân vật.' },
      { sel: '.pane-project .studio-visual .tile-picker', text: 'Kho hình: mặc định, thư viện, hình bạn tự vẽ. Bấm hoặc kéo thả.' },
      { sel: '#hero-test', text: 'Thử nhân vật trong sân tập.' },
      { sel: '.pane-project .studio-props', text: 'Thông số: máu, tốc độ, lực nhảy, trang bị - kéo thanh trượt.' },
    ],
  },
  {
    id: 'sprite', tab: 'sprite', title: 'Xưởng nhân vật - tự vẽ pixel, vẽ phụ kiện, AI vẽ giúp',
    after: `document.querySelector('.pane-sprite .px-ai')?.scrollIntoView({ block: 'end' })`,
    intro: 'Vẽ nhân vật hoặc quái vật từng điểm ảnh, hoặc ghép phụ kiện có sẵn.',
    marks: [
      { sel: '.pane-sprite .px-tools', text: 'Công cụ: bút, tẩy, đổ màu, hút màu, đường thẳng, hình chữ nhật.' },
      { sel: '.pane-sprite .px-stage', text: 'Khung vẽ: chuột trái vẽ, chuột phải tẩy.' },
      { sel: '.pane-sprite .px-palette', text: 'Bảng màu.' },
      { sel: '.pane-sprite .px-frame-bar', text: 'Khung hoạt ảnh: thêm, nhân đôi, đổi thứ tự.' },
      { sel: '.pane-sprite .px-ai', text: 'AI vẽ giúp: bấm một mẫu câu, thay chữ trong [ngoặc], bấm ✨ AI vẽ. Hình AI vẽ sửa tay được ngay.' },
      { sel: '.pane-sprite .side.right', text: 'Xem trước, lưu, ghép phụ kiện - và ✏ tự vẽ phụ kiện riêng (mũ, áo, vũ khí...).' },
    ],
  },
  {
    id: 'map', tab: 'rooms', title: 'Bước ③ - Vẽ bản đồ',
    intro: 'Bắt đầu từ bản đồ trắng, bản đồ ngẫu nhiên hoặc nhờ AI dựng - rồi sửa từng ô, đặt cơ chế cho màn chơi.',
    after: `(document.querySelector('[data-map-mode="hand"]')?.click(), document.querySelector('#map-new-random')?.click(), window.confirm = () => true, document.querySelector('[data-map-preset="puzzle"]')?.click(), document.querySelector('[data-map-tool="pick"]')?.click())`,
    marks: [
      { sel: '.pane-rooms .map-side', text: 'Công cụ (bút, chọn & sửa ô, chọn vùng chép / dán) và cọ: địa hình, cơ chế (công tắc, cổng khoá, dịch chuyển, thang, nước...), đồ vật, kẻ địch, hình động.' },
      { sel: '.pane-rooms .map-stage', text: 'Bản đồ: chuột trái vẽ, chuột phải xoá. Đường nét đứt nối công tắc với khối, các cặp cổng dịch chuyển.' },
      { sel: '#map-inspector', text: 'Sửa chi tiết ô đang chọn: kênh công tắc, lời biển báo, loại kẻ địch, hình trang trí... hoặc thao tác với vùng chọn.' },
      { sel: '.pane-rooms .map-presets', text: 'Tạo bản đồ tự động theo kiểu có sẵn (🔐 có sẵn cơ chế), hoặc cuộn xuống mô tả cho AI dựng giúp - rồi sửa tiếp mọi ô.' },
      { sel: '#map-play', text: 'Chơi thử bản đồ này.' },
    ],
  },
  {
    id: 'enemies', tab: 'enemies', title: 'Bước ④ - Kẻ địch',
    intro: 'Chọn kẻ địch ở danh sách, đổi hình bằng kéo thả, chỉnh chỉ số và thử đánh ngay.',
    marks: [
      { sel: '.pane-enemies .side', text: 'Danh sách kẻ địch: thêm mới, chọn để sửa.' },
      { sel: '.pane-enemies .stage.small', text: 'Ô hình: kéo hình thư viện hoặc file ảnh thả vào.' },
      { sel: '.pane-enemies .lib-strip', text: 'Thư viện quái có sẵn.' },
      { sel: '.pane-enemies [data-enemy-test]', text: 'Thử đánh kẻ địch này trong sân tập.' },
    ],
  },
  {
    id: 'campaign', tab: 'campaign', title: 'Bước ⑤ - Nội dung: chiến dịch, màn chơi',
    intro: 'Sắp xếp các màn thành câu chuyện: chương, mục tiêu, sao, lời thoại.',
    marks: [
      { sel: '.pane-campaign .card', text: 'Bật chiến dịch, đặt tên và lời mở đầu.' },
      { sel: '.pane-campaign .stage-card', text: 'Mỗi màn: vùng đất, mục tiêu, thời gian chuẩn, lời thoại.' },
      { sel: '.pane-campaign .stage-card [title="Chơi thử màn này"]', text: 'Chơi thử thẳng màn này.' },
    ],
  },
  {
    id: 'ai', tab: 'ai', title: 'Trợ lý AI (miễn phí)',
    intro: 'Mô tả bằng lời, AI tạo nội dung. Kết quả luôn hiện để xem trước rồi mới áp dụng.',
    marks: [
      { sel: '.pane-ai .ai-status', text: 'Trạng thái AI và số lượt còn lại.' },
      { sel: '.pane-ai .ai-limits', text: 'Giới hạn lượt dùng AI của website.' },
      { sel: '.pane-ai [data-ai="game"]', text: 'Mỗi thẻ là một tính năng: gõ mô tả rồi bấm "✨ Tạo bằng AI".' },
    ],
  },
  {
    id: 'play', tab: 'play', title: 'Bước ⑥ - Chơi thử, chơi trên điện thoại',
    intro: 'Chơi thử cả game ngay trong trình duyệt.',
    marks: [
      { sel: '.play-bar', text: 'Phím điều khiển, chơi lại, toàn màn hình.' },
      { sel: '.play-frame', text: 'Bấm vào khung game rồi dùng bàn phím (hoặc tay cầm).' },
      { sel: '#btn-split', text: 'Chia đôi: vừa sửa vừa xem game chạy.' },
      { sel: '#btn-phone', text: 'Gửi link để chơi trên điện thoại.' },
    ],
  },
  {
    id: 'export', tab: 'export', title: 'Xuất bản game lên mạng',
    intro: 'Tải game thành website (.zip) rồi đưa lên itch.io, GitHub Pages hoặc Vercel.',
    marks: [
      { sel: '.pane-export .card', text: 'Soát lỗi lần cuối trước khi xuất.' },
      { sel: '#export-zip', text: 'Tải game (.zip) - đưa lên mạng là ai cũng chơi được.' },
    ],
  },
];

/** Bước hình ứng với một tab (cho ngăn Trợ giúp). */
export const visualForTab = (tab) => {
  const map = { home: 'home', rules: 'genre', project: 'hero', library: 'hero', sprite: 'sprite', rooms: 'map', biomes: 'map', enemies: 'enemies', campaign: 'campaign', weapons: 'campaign', upgrades: 'campaign', ai: 'ai', play: 'play', export: 'export', projects: 'workspace', wizard: 'home', guide: 'workspace' };
  return VISUAL_STEPS.find((s) => s.id === map[tab]);
};
