// Hướng dẫn sử dụng chi tiết: tab "📖 Hướng dẫn" và ngăn "❓ Trợ giúp" theo tab đang mở.
import { ARCHETYPES, BOONS, GENRES } from '../runtime/defaults.js';
import { LIBRARY } from '../runtime/library.js';
import { GAME_TEMPLATES } from '../runtime/templates.js';
import { THEMES } from '../runtime/themes.js';
import { SOURCES } from './assets.js';
import { BRUSHES } from './rooms.js';
import { h } from './ui.js';
import { VISUAL_STEPS } from './guide-steps.js';

const p = (...c) => h('p', {}, ...c);
const b = (t) => h('strong', {}, t);
const ul = (...items) => h('ul', {}, ...items.map((i) => h('li', {}, ...[].concat(i))));
const ol = (...items) => h('ol', {}, ...items.map((i) => h('li', {}, ...[].concat(i))));
const kbd = (t) => h('kbd', {}, t);
const table = (head, rows) => h('table', { class: 'guide-table' }, h('thead', {}, h('tr', {}, ...head.map((x) => h('th', {}, x)))), h('tbody', {}, ...rows.map((r) => h('tr', {}, ...r.map((x) => h('td', {}, x))))));
const tip = (...c) => h('div', { class: 'guide-tip' }, '💡 ', ...c);
const go = (tab, label) => h('button', { type: 'button', class: 'btn small', 'data-go': tab }, label ?? 'Mở tab này →');

/** Các phần hướng dẫn. tab: tab trình biên tập mà phần này giải thích. */
export const SECTIONS = [
  {
    id: 'start', title: '1. Làm game đầu tiên trong 5 phút', tab: 'home',
    body: () => [
      p('TG Studio là xưởng làm game ngay trên trình duyệt: không cần cài đặt, không cần biết lập trình. Bạn chỉnh nội dung bằng chuột, bấm Chơi thử để thử ngay, rồi xuất ra một website game để chia sẻ.'),
      p('Trang chủ có 3 cách bắt đầu: ', b('🤖 Tạo bằng AI'), ' (gõ một câu ý tưởng), ', b('📚 Sửa từ mẫu'), ' (', String(GAME_TEMPLATES.length), ' mẫu) và ', b('＋ Làm từ trống'), ' (chọn góc nhìn rồi đi 6 bước). Nút 🎓 trên cùng chạy hướng dẫn nhanh chỉ từng phần giao diện; 🔍 hoặc Ctrl+K để tìm nhanh chức năng.'),
      ol(
        [b('Nhanh nhất: '), 'gõ ý tưởng vào ô "Tạo bằng AI" ở trang chủ, hoặc tab ✨ Trợ lý tạo game (không cần AI) - chọn thể loại, bối cảnh, số chương / màn → "Tạo game ngay".'],
        [b('Hoặc chọn mẫu: '), 'ở trang chủ, chọn một mẫu (game hoàn chỉnh để sửa) hoặc "Làm từ trống" để làm từ con số 0.'],
        [b('Vẽ nhân vật: '), 'tab 🎨 Xưởng nhân vật - vẽ pixel từng khung hoạt ảnh hoặc ghép phụ kiện (thân, áo, tóc, mũ, khiên, vũ khí).'],
        [b('Đặt tên và chọn nhân vật: '), 'tab 🧍 Nhân vật chính - đổi tên game, mô tả, hình nhân vật (kéo thả), máu, tốc độ, vũ khí ban đầu.'],
        [b('Vẽ bản đồ: '), 'tab 🧱 Bản đồ (vẽ phòng bằng chuột) và 🌋 Vùng đất (bộ chủ đề, độ dài, màu sắc, kẻ địch, trùm).'],
        [b('Thêm kẻ địch, vũ khí: '), 'tab 👹 Kẻ địch và ⚔ Vũ khí & kỹ năng. Muốn dùng hình của riêng bạn: tab 🖼 Tài nguyên.'],
        [b('Kiểm tra và chơi thử: '), 'nút ✅ trên thanh trên cùng liệt kê lỗi logic, bấm vào lỗi để tới đúng chỗ sửa. Tab ▶ Chơi thử để chơi ngay.'],
        [b('Xuất bản: '), 'tab ⬇ Xuất game tải về file .zip, đưa lên itch.io hoặc GitHub Pages là ai cũng chơi được.'],
      ),
      h('h4', {}, 'Làm game từng bước'),
      p('Thanh bước ① → ⑥ luôn ở trên cùng: ① Thể loại & luật → ② Nhân vật → ③ Bản đồ → ④ Kẻ địch → ⑤ Nội dung → ⑥ Chơi thử & xuất bản. Bước nào cũng có nút ▶ Thử ngay để chơi thử đúng phần vừa làm (sân tập nhân vật, thử một kẻ địch, thử bản đồ…) và nút "Bước tiếp →". Game trống bắt đầu từ bước ①.'),
      h('h4', {}, 'Kéo thả'),
      ul(
        'Kéo một hình trong kho (hoặc file ảnh từ máy tính) thả vào sân khấu ở bước ② để thay nhân vật chính.',
        'Kéo hình thư viện / file ảnh thả vào ô hình của kẻ địch.',
        'Bản đồ: kéo cọ (quái, rương, trùm…) thả vào ô bất kỳ; công cụ ✋ Di chuyển để nắm vật thể kéo sang chỗ khác.',
        'Xưởng nhân vật: kéo phụ kiện thả vào khung vẽ để mặc lên nhân vật.',
      ),
      tip('Mọi thay đổi được tự lưu. Lỡ tay? Bấm ↶ Hoàn tác (Ctrl+Z) trên thanh trên cùng - hoàn tác được ở mọi tab. Nút 🧭 Đơn giản / 🛠 Nâng cao ẩn / hiện các tab nâng cao.'),
    ],
  },
  {
    id: 'genres', title: '2. Các thể loại game', tab: 'home',
    body: () => [
      p('Mỗi dự án có một thể loại, chọn lúc tạo. Thể loại quyết định cách chơi, điều khiển và cách tạo màn chơi; các phần còn lại (nhân vật, kẻ địch, vũ khí, vùng đất, lò rèn, tài nguyên) chỉnh giống nhau.'),
      table(['Thể loại', 'Cách chơi', 'Màn chơi'], [
        [GENRES.platformer, 'Chạy, nhảy, lăn né, chém combo, bắn kỹ năng. Kiểu Dead Cells: mỗi lượt chơi một bản đồ mới, chết thì về đầu nhưng giữ Tro để nâng cấp.', 'Bạn tự vẽ các mẫu phòng; game ghép ngẫu nhiên thành bản đồ.'],
        [GENRES.topdown, 'Đi 8 hướng, ngắm bằng chuột, chém vòng cung, lướt né. Xuống từng tầng hầm ngục, hạ trùm tầng cuối.', 'Hầm ngục tạo tự động (rot.js) mỗi lần chơi: phòng, hành lang, quái, rương.'],
      ]),
      tip('Chưa biết chọn gì? Mở hai game mẫu ở trang chủ và chơi thử mỗi game vài phút.'),
    ],
  },
  {
    id: 'project', title: '3. Bước ② - Nhân vật chính (đổi hình, kéo thả, thông số)', tab: 'project',
    body: () => [
      ul(
        [b('Tên game, mô tả: '), 'hiện ở màn hình chính của game và tên file khi xuất.'],
        [b('Hình nhân vật: '), 'đổi được ở mọi game, mọi mẫu: bấm hoặc kéo thả một hình trong kho (⭐ mặc định / 📚 thư viện 31 nhân vật / 🎨 hình của bạn), kéo file ảnh từ máy tính vào, hoặc nhờ 🤖 AI tạo. Màn hình ngang: hiệp sĩ có sẵn 11 động tác; hình khác tự có vệt chém, vũ khí trên tay và lộn khi lăn né.'],
        [b('Bố cục hai bên: '), 'trái là sân khấu xem nhân vật chuyển động + kho hình + ▶ Thử nhân vật này; phải là thông số (máu, bình máu, tốc độ, nhảy, lăn, trang bị) có thanh kéo và giải thích.'],
        [b('Máu: '), 'mặc định 100. Kẻ địch thường gây 8-20 sát thương, nên 100 máu chịu được khoảng 6-10 đòn.'],
        [b('Số bình máu: '), 'mỗi bình hồi phần lớn máu (phím Q). Nạp lại ở trạm nghỉ giữa các vùng.'],
        [b('Tốc độ chạy / lực nhảy / tốc độ lăn: '), 'tăng tốc độ làm game nhanh và dễ né hơn. Lực nhảy 360 ≈ nhảy cao 4 ô.'],
        [b('Vũ khí, kỹ năng ban đầu: '), 'thứ người chơi cầm khi bắt đầu mỗi lượt. Vũ khí khác tìm thấy trong rương, bệ vũ khí.'],
      ),
      go('project'),
    ],
  },
  {
    id: 'sprite', title: '3b. Xưởng nhân vật: vẽ pixel và ghép phụ kiện', tab: 'sprite',
    body: () => [
      p('Tự tạo hình nhân vật, quái vật ngay trên web, rồi dùng cho nhân vật chính hoặc kẻ địch.'),
      h('h4', {}, 'Vẽ pixel'),
      ul(
        [b('Bắt đầu: '), 'chọn cỡ khung (16×16 đến 64×64) rồi bấm "＋ Trống", hoặc mở lại một hình đã có ở danh sách bên trái.'],
        [b('Công cụ: '), 'Bút (B), Tẩy (E), Đổ màu (G), Hút màu (I), Đường thẳng (L), Hình chữ nhật (R), ☀ Tô sáng / tối để đánh bóng (S), 🔁 Thay màu (H). Chuột phải = tẩy (hoặc tô tối với ☀). ⇋ (M) vẽ đối xứng trái-phải. Cỡ bút 1-3, phóng to ×4 tới ×24.'],
        [b('Tự sửa: '), '◌ Thêm viền (viền tối giúp nhân vật nổi bật), ⤓ Căn đáy (chân chạm đất), ✂ Cắt viền thừa (nhân vật hiện to hơn).'],
        [b('Màu: '), 'bảng 32 màu Endesga hoặc ô chọn màu tuỳ ý.'],
        [b('Hoàn tác / làm lại: '), 'nút ↶ Hoàn tác, ↷ Làm lại hoặc ', kbd('Ctrl'), '+', kbd('Z'), ' / ', kbd('Ctrl'), '+', kbd('Y'), ' - hoàn tác được cả nét vẽ lẫn thêm / xoá / đổi khung.'],
        [b('Khung hoạt ảnh: '), '"＋ Khung trống", "⧉ Nhân đôi" (vẽ khung sau dựa trên khung trước), ◀ ▶ đổi thứ tự. Bật "Bóng khung trước" để thấy mờ khung trước khi vẽ. "🚶 Tự tạo dáng đi" tạo 2 khung nhún lên xuống.'],
        [b('Xem trước: '), 'hoạt ảnh chạy ở góc phải, chỉnh tốc độ khung/giây.'],
      ),
      h('h4', {}, 'Ghép phụ kiện'),
      p('Chọn thân (8 màu da), quần, giày, áo / giáp (120 kiểu), râu, tóc, mũ, khiên, vũ khí (110 kiểu) - 434 mảnh của Kenney (CC0). Bấm 🎲 để ghép ngẫu nhiên. Ghép xong vẫn vẽ sửa tay từng điểm ảnh được.'),
      h('h4', {}, 'Tự vẽ phụ kiện'),
      p('Trong "Ghép phụ kiện" chọn mục (mũ, áo, vũ khí...) rồi bấm "✏ Vẽ … mới": khung 16×16 mở ra, nhân vật hiện mờ phía sau để căn chỗ. Vẽ xong bấm "✓ Xong, mặc lên nhân vật". Phụ kiện của bạn có dấu ★, bấm đúp để sửa lại. "⧉ Sửa phụ kiện đang mặc" lấy phụ kiện có sẵn làm mẫu để vẽ đè.'),
      h('h4', {}, 'AI vẽ giúp'),
      p('Ô "🤖 AI vẽ giúp" có mẫu câu sẵn (nhân vật, quái vật, phụ kiện, đồ vật, sửa hình đang vẽ): bấm mẫu, thay chữ trong [ngoặc vuông] (phím Tab nhảy tới chỗ tiếp theo), chọn kết quả là hình mới / khung mới / sửa hình đang vẽ rồi bấm ✨ AI vẽ. Hình AI vẽ là hình bình thường: vẽ đè, tẩy, thêm khung thoải mái. Nhân vật chính do AI tạo cũng mở được bằng nút "✏ Sửa tay hình này".'),
      h('h4', {}, 'Kiểm tra thiết kế nhân vật'),
      p('Ô "Kiểm tra thiết kế" tự soát: khung trống, nhân vật lơ lửng (chân không chạm đáy), chân lệch giữa các khung (hoạt ảnh giật), nhân vật quá nhỏ trong khung, thiếu viền tối, quá tối, quá nhiều màu, điểm ảnh lẻ, chưa lưu / chưa gán. Mỗi lỗi có nút sửa nhanh.'),
      p(b('Bí quyết vẽ đẹp: '), 'chọn 8-16 màu; mỗi màu có 1 sắc sáng + 1 sắc tối (☀) để đánh bóng (ánh sáng chiếu từ trên-trái); viền tối quanh nhân vật; đầu to, thân nhỏ cho dễ nhận ra; khung đi bộ: chân bước - trụ - bước chân kia.'),
      h('h4', {}, 'Lưu và dùng'),
      ul(
        '"💾 Lưu vào tài nguyên": hình được lưu cùng dự án (xem ở tab 🖼 Tài nguyên). "⧉ Lưu bản sao" giữ hình cũ. "⬇ Tải PNG" tải về máy. "📂 Mở ảnh" mở ảnh trên máy để vẽ sửa.',
        '"Lưu & gán": chọn nhân vật chính (thể loại nhìn từ trên) hoặc một kẻ địch để dùng hình ngay. Bấm ▶ Chơi thử để xem.',
      ),
      h('h4', {}, 'Thư viện nhân vật có sẵn'),
      p(LIBRARY.map((e) => e.name).join(', '), '. Chọn trong ô "Hình chi tiết" ở tab 👹 Kẻ địch hoặc 🧍 Nhân vật chính.'),
      go('sprite'),
    ],
  },
  {
    id: 'wizard', title: '0. Trợ lý tạo game (nhanh nhất)', tab: 'wizard',
    body: () => [
      p('Trả lời 4 câu, trợ lý dựng sẵn một game hoàn chỉnh có chiến dịch chinh phục. Không cần mạng, không cần tài khoản AI.'),
      ol(
        [b('Thể loại: '), 'màn hình ngang hoặc nhập vai nhìn từ trên.'],
        [b('Bối cảnh: '), 'vương quốc sụp đổ, khu rừng phép thuật, đêm ma quái, thành phố neon - mỗi bối cảnh có bộ chủ đề, kẻ địch và trùm riêng.'],
        [b('Ý tưởng: '), 'tên game, nhân vật chính, cốt truyện. Bấm 🎲 để nhận gợi ý, sửa tuỳ ý.'],
        [b('Quy mô: '), '1-5 chương × 2-5 màn, độ khó Dễ / Vừa / Khó.'],
      ),
      p('Kết quả: mỗi màn một vùng đất khó dần, màn cuối chương là trận đánh trùm, có mục tiêu, 3 sao, phần thưởng, lời thoại trước / sau màn và hệ thống lên cấp. Sau đó chỉnh tiếp ở tab 🗺 Chiến dịch.'),
      go('wizard'),
    ],
  },
  {
    id: 'ai', title: '0b. Trợ lý AI (Google Gemini)', tab: 'ai',
    body: () => [
      p('Mô tả bằng lời, AI làm phần còn lại. Website đã có sẵn AI (khoá đặt trên máy chủ); bạn cũng có thể dán khoá Gemini miễn phí của riêng mình trong "Cài đặt AI" để có nhiều lượt hơn.'),
      ul(
        [b('🎮 Tạo cả game từ ý tưởng: '), 'một câu → game có chiến dịch 3 chương × 3 màn, kẻ địch, trùm, lời thoại (dự án mới).'],
        [b('🧍 Tạo nhân vật: '), 'mô tả ngoại hình → AI ghép phụ kiện theo màu (đẹp, chắc chắn) hoặc vẽ pixel mới (thêm "vẽ pixel" vào mô tả). Thêm làm kẻ địch, làm nhân vật chính hoặc mở trong Xưởng để sửa.'],
        [b('🌄 Tạo vùng đất: '), 'AI chọn bộ chủ đề, màu, nhạc, kẻ địch, độ khó; thêm vào game (kèm một màn chiến dịch).'],
        [b('🧪 Nghĩ luật chơi mới: '), 'mô tả cảm giác muốn có → kiểu chơi + chỉnh luật + quy tắc "Khi … thì …".'],
        [b('📜 Viết cốt truyện: '), 'viết lại lời mở đầu và lời thoại mọi màn thành câu chuyện liền mạch.'],
        [b('🩺 Cố vấn thiết kế: '), 'chấm điểm game và chỉ ra việc nên làm, bấm để mở đúng tab.'],
        [b('💬 Hỏi trợ lý: '), 'hỏi cách làm bất cứ điều gì trong TG Studio.'],
      ),
      tip('Kết quả AI luôn hiện để xem trước - bạn chọn có dùng hay không. Gói miễn phí giới hạn số lượt mỗi phút; nếu báo hết lượt, đợi một chút rồi thử lại.'),
      go('ai'),
    ],
  },
  {
    id: 'rules', title: '1b. Bước ① - Thể loại & luật chơi (tự tạo thể loại, có AI)', tab: 'rules',
    body: () => [
      p('Bước đầu tiên khi làm game: game của bạn chơi như thế nào?'),
      ul(
        [b('Góc nhìn: '), 'màn hình ngang (nhảy, trọng lực) hoặc nhìn từ trên (đi 8 hướng). Đổi được bất cứ lúc nào - kẻ địch tự đổi hành vi theo vai trò; hoàn tác được.'],
        [b('🤖 AI thiết kế thể loại: '), 'mô tả cách chơi bằng lời, AI chọn góc nhìn, kiểu chơi, luật, quy tắc và chỉ số nhân vật - xem trước rồi áp dụng.'],
        [b('Thể loại mẫu: '), 'Hành động đi cảnh, Đua tốc độ, Săn kho báu, Phiêu lưu mặt trăng, Đấu trường sinh tồn, Hầm ngục kinh dị, Săn quái dây chuyền, Thử thách một mạng.'],
      ),
      ul(
        [b('Bộ luật dựng sẵn: '), 'Sinh tồn, Đua tốc độ, Săn vàng, Bóng đêm, Mặt trăng, Một mạng, Phản ứng dây chuyền, Ma cà rồng - bấm là áp dụng.'],
        [b('Kiểu chơi mỗi vùng: '), 'Tìm cổng ra / Săn quái / Sinh tồn (trụ qua các đợt quái) / Thu thập vàng / Đua thời gian. Màn chiến dịch chọn kiểu chơi riêng ở tab 🗺 Chiến dịch.'],
        [b('Chỉnh luật: '), 'trọng lực, tốc độ nhân vật và kẻ địch, máu / sát thương kẻ địch, vàng rơi, hút máu, tự hồi máu, một mạng, kẻ địch nổ khi chết, bóng tối.'],
        [b('Quy tắc "Khi … thì …": '), 'khi (hạ kẻ địch / hạ trùm / nhặt vàng / bị đánh / máu thấp / mỗi N giây / vào vùng mới) thì (hồi máu / nhận vàng / gọi thêm kẻ địch / chạy nhanh / bất tử / chậm thời gian / nổ / mất máu / thông báo / hoàn thành vùng).'],
      ),
      tip('Kết hợp quy tắc để tạo cơ chế mới, ví dụ "mỗi 15 giây gọi 2 kẻ địch" + "hạ 3 kẻ địch thì hồi 10 máu" = chế độ đấu trường.'),
      go('rules'),
    ],
  },
  {
    id: 'workspace', title: '0c. Quản lý dự án, chia đôi màn hình, chơi trên điện thoại', tab: 'projects',
    body: () => [
      ul(
        [b('📁 Dự án của tôi: '), 'mọi game với ảnh thu nhỏ; tìm, sắp xếp, lọc thể loại, mở, đổi tên, nhân bản, tải .json, xoá.'],
        [b('Thanh "Đang làm game": '), 'luôn hiện game đang mở và thanh "Hoàn thiện x/8" - bấm để xem việc còn thiếu, bấm từng bước để làm ngay.'],
        [b('⇆ Chia đôi: '), 'game chạy cạnh trình biên tập, tự cập nhật sau mỗi lần sửa - vừa chỉnh vừa thấy kết quả.'],
        [b('📱 Điện thoại: '), 'chép link chứa cả game, gửi qua Zalo / Messenger, mở trên điện thoại là chơi (cần chạy website trên mạng). Game có cần điều khiển cảm ứng 8 hướng và tự nhắc xoay ngang.'],
        [b('↶ Hoàn tác / ✅ Kiểm tra / 🔍 Tìm / 🎓 Hướng dẫn nhanh / ❓ Trợ giúp: '), 'ở thanh trên cùng, dùng được ở mọi tab. Nút ⋯ cạnh tên dự án: nhân bản, lưu / mở file .json, xoá.'],
        [b('👤 Đăng nhập Google: '), 'nút ở góc phải thanh trên cùng. Đăng nhập rồi "☁↑ Lưu mọi dự án lên Drive" (thư mục ẩn riêng của ứng dụng trên Google Drive của bạn) - sang máy khác đăng nhập, bấm "☁↓ Tải dự án từ Drive". Bật "Tự đồng bộ" để dự án đang mở tự lưu lên Drive sau khi sửa.'],
      ),
      go('projects'),
    ],
  },
  {
    id: 'campaign', title: '5b. Chiến dịch chinh phục: chương, màn, sao, cốt truyện', tab: 'campaign',
    body: () => [
      p('Bật chiến dịch để game có bản đồ chinh phục: người chơi chọn màn trên bản đồ, màn sau mở khoá khi qua màn trước.'),
      ul(
        [b('Chương / màn: '), 'thêm, xoá, đổi thứ tự. Mỗi màn dùng một vùng đất (bản đồ, kẻ địch, chủ đề). "＋ Thêm màn (kèm vùng đất mới)" tạo luôn vùng khó hơn.'],
        [b('Mục tiêu: '), 'Tìm cổng ra / Hạ đủ N kẻ địch (cổng khoá tới khi đạt) / Hạ trùm của vùng.'],
        [b('3 sao: '), '★ qua màn, ★ dùng tối đa 1 bình máu, ★ xong trong "thời gian chuẩn".'],
        [b('Phần thưởng: '), 'Tro cho lần đầu qua màn (dùng ở Lò Rèn).'],
        [b('Lời thoại: '), 'mỗi dòng "Tên: lời thoại"; dòng không có tên là lời dẫn chuyện. Tên trùng nhân vật chính / kẻ địch sẽ hiện chân dung. Bấm 💡 để lấy gợi ý.'],
        [b('Lên cấp: '), 'hạ quái nhận kinh nghiệm (thua cũng giữ), mỗi cấp thêm máu và sát thương - người chơi mạnh dần qua các lần thử.'],
        [b('Chơi thử màn: '), 'nút ▶ Chơi thử cạnh mỗi màn để vào thẳng màn đó.'],
      ),
      go('campaign'),
    ],
  },
  {
    id: 'rooms', title: '4. Bản đồ: vẽ phòng chơi bằng chuột', tab: 'rooms',
    body: () => [
      p('Tab có hai cách làm bản đồ (chọn ở thanh trên cùng của tab):'),
      ul(
        [b('🧩 Phòng ghép ngẫu nhiên '), '(màn hình ngang): vẽ các mẫu phòng 24×14, game ghép thành bản đồ mới mỗi lần chơi.'],
        [b('🗺 Vẽ cả bản đồ '), '(cả hai thể loại): tự vẽ toàn bộ màn chơi của một vùng đất, tới 240×120 ô. Bắt đầu từ "🎲 Bản đồ ngẫu nhiên để sửa tiếp" hoặc "Khung trống"; công cụ bút, đường thẳng, tô hình chữ nhật, đổ đầy; phóng to; hoàn tác. Bật "Dùng bản đồ vẽ tay khi chơi vùng này" để game dùng bản đồ của bạn. Ô kiểm tra báo thiếu điểm xuất phát / cổng ra / trùm và kiểm tra có đường đi từ P tới D.'],
      ),
      h('h4', {}, 'Cơ chế bản đồ (vẽ cả bản đồ)'),
      ul(
        [b('🔀 Công tắc + 🧱 Khối công tắc: '), 'gạt công tắc (E) để mở / đóng mọi khối cùng số kênh. Khối "ngược lại" ban đầu mở, gạt thì đóng.'],
        [b('🗝 Chìa khoá + 🚪 Cổng khoá: '), 'nhặt chìa để mở cổng. Các ô cổng liền nhau là một cổng, một chìa mở cả cổng.'],
        [b('🌀 Cổng dịch chuyển: '), 'bấm E để tới cổng khác cùng kênh.'],
        [b('⏫ Bệ nhún, ↔ Bục di chuyển, 🟫 Gạch vỡ, 🪜 Thang: '), 'bật cao, bục tự đi qua lại (chỉnh hướng, quãng đường, tốc độ), gạch vỡ khi đứng lên rồi hiện lại, giữ ↑ để leo thang.'],
        [b('🌊 Nước, 🔥 Dung nham: '), 'nước làm rơi chậm / đi chậm, bấm nhảy liên tục để bơi; dung nham gây bỏng (chỉnh sát thương).'],
        [b('🪧 Biển báo, ❤ Tim, ✨ Trang trí hình động: '), 'lời nhắn khi lại gần, hồi máu, hình động trang trí (kéo hình từ thư viện thả vào bản đồ).'],
        [b('⏪ ⏩ Băng chuyền, 🧊 Băng trơn: '), 'mặt đất đẩy nhân vật sang trái / phải (chỉnh tốc độ); mặt băng trơn trượt, chạy đà khó dừng.'],
        [b('⚠ Gai bật thụt, 🎯 Pháo bắn: '), 'gai trồi lên theo nhịp (chỉnh chu kỳ, lệch nhịp để làm "hành lang gai" lần lượt); pháo gắn tường bắn đạn lửa theo hướng chọn.'],
        [b('🌬 Vùng gió: '), 'đẩy nhân vật theo hướng gió - gió thổi lên giúp bay qua vực.'],
        [b('🚩 Cờ hồi sinh: '), 'chạm để cắm cờ: gục ngã trong vùng thì đứng dậy tại cờ với nửa máu (một lần).'],
        [b('❓ Khối bí ẩn, 🧱 Tường nứt: '), 'chém hoặc bấm E ở khối bí ẩn để rơi ra vàng / tim / Tro / vũ khí - kỹ năng; tường nứt chém vài nhát là vỡ - làm lối đi bí mật.'],
        [b('📍 Thử từ ô đang chọn: '), 'bật nút này trên thanh công cụ, chọn một ô - Chơi thử và khung xem song song đặt nhân vật ngay ô đó để thử nhanh đoạn đang vẽ.'],
        [b('Quy tắc: '), 'ở bước ① có thêm sự kiện "Gạt công tắc" và "Nhặt chìa khoá" cho quy tắc "Khi … thì …".'],
      ),
      h('h4', {}, 'Sửa chi tiết mọi thứ'),
      ul(
        [b('👆 Chọn & sửa ô: '), 'bấm một vật / cơ chế để đổi thông số ở cột phải (kênh, lời nhắn, loại kẻ địch cụ thể, hình trang trí...), xoá ô.'],
        [b('⬚ Chọn vùng: '), 'kéo chọn một vùng rồi Chép / Cắt / Xoá / Lật ngang / Tô bằng cọ; Dán ở chỗ khác (Ctrl+C, Ctrl+X, Ctrl+V, Delete). Chép cả thông số.'],
        [b('Kéo thả: '), 'kéo cọ, hình động trong thư viện, hoặc một kẻ địch của game thả thẳng vào bản đồ.'],
        [b('AI dựng bản đồ: '), 'mô tả (ví dụ "lâu đài cơ quan có cổng khoá"), AI chọn địa hình và cơ chế rồi dựng bản đồ - bạn sửa tiếp mọi ô như bản đồ tự vẽ.'],
      ),
      p('Phòng ghép: mỗi phòng là lưới 24×14 ô. Game ghép nhiều phòng thành một bản đồ ngẫu nhiên và tự khoét lối đi giữa các phòng (khung vàng nét đứt).'),
      ul(
        [b('Chuột trái: '), 'vẽ bằng cọ đang chọn (kéo để vẽ liên tục).'],
        [b('Chuột phải: '), 'xoá ô về trống.'],
        [b('Phím 1-5: '), 'đổi nhanh cọ địa hình.'],
        [b('Hoàn tác: '), kbd('Ctrl'), '+', kbd('Z'), '.'],
        [b('Chơi thử phòng này: '), 'chạy một màn rút gọn chỉ dùng phòng đang vẽ để thử nhanh.'],
      ),
      table(['Ký hiệu', 'Ý nghĩa', 'Nhóm'], BRUSHES.map((x) => [h('code', {}, x.ch), x.label, x.group])),
      h('h4', {}, 'Các loại phòng'),
      ul(
        [b('Xuất phát: '), 'cần đúng 1 ô P. Mỗi vùng đất bắt đầu ở đây.'],
        [b('Chiến đấu: '), 'phần lớn bản đồ. Đặt chỗ kẻ địch e / b / a / f; game chọn loại kẻ địch theo vùng đất.'],
        [b('Kho báu: '), 'phòng nhánh có rương, bệ vũ khí.'],
        [b('Cổng ra: '), 'cuối vùng, cần ô D.'],
        [b('Trùm: '), 'thay cổng ra khi vùng có trùm, cần ô B (trùm) và D (cổng mở sau khi hạ trùm).'],
      ),
      tip('Chừa ít nhất 3 ô trống ở giữa mép trái/phải và 4 ô ở giữa mép trên/dưới để lối nối không bị chặn. Đặt bục gỗ (=) để người chơi leo lên giếng dọc.'),
      go('rooms'),
    ],
  },
  {
    id: 'biomes', title: '5. Vùng đất', tab: 'biomes',
    body: () => [
      p('Một lượt chơi đi qua lần lượt các vùng đất từ trên xuống dưới danh sách. Hết vùng cuối (và hạ trùm nếu có) là thắng.'),
      p(b('🗺 Kiểu bản đồ riêng từng vùng: '), 'game màn hình ngang có thể có vùng đi tự do (nhìn từ trên) và ngược lại. Tới vùng đó game tự đổi cách chơi; nhân vật giữ máu, vàng, vũ khí, bộ kỹ năng; kẻ địch tự đổi hành vi cho hợp. Trang Bản đồ tự đổi bộ cọ theo kiểu của vùng.'),
      h('h4', {}, 'Bộ chủ đề (thể loại màn hình ngang)'),
      table(['Chủ đề', 'Mô tả', 'Nguồn'], Object.values(THEMES).map((t) => [t.name, t.desc, t.credit])),
      ul(
        [b('Chủ đề: '), 'đổi bộ ô đất (có mặt cỏ, đá, đất mộ…) và cảnh nền nhiều lớp cuộn lệch tốc độ (trời, núi, cây, thị trấn, nội thất nhà thờ). Mỗi vùng chọn một chủ đề riêng.'],
        [b('Màu: '), 'xoay màu / độ đậm / độ sáng bộ hình nền để mỗi vùng có không khí riêng; màu bầu trời là màu nền phía sau.'],
        [b('Độ dài: '), 'số phòng (màn hình ngang) hoặc độ rộng hầm ngục (nhìn từ trên).'],
        [b('Mật độ kẻ địch: '), '0 = không có, 1 = mọi chỗ đặt đều có kẻ địch.'],
        [b('Độ khó: '), 'nhân máu kẻ địch (sát thương tăng nhẹ theo). Nên tăng dần: 1 → 1.35 → 1.75.'],
        [b('Kẻ địch xuất hiện: '), 'tỉ lệ gặp từng loại. Số 0 = không xuất hiện ở vùng này.'],
        [b('Trùm cuối vùng: '), 'chọn một kẻ địch kiểu "Trùm". Trùm ngủ cho tới khi người chơi vào phòng trùm.'],
        [b('Nhạc nền: '), 'nhạc tự sinh theo điệu thức (u buồn / bí ẩn / căng thẳng) và cao độ.'],
      ),
      p(b('Phúc lành ở trạm nghỉ: '), 'giữa hai vùng người chơi chọn 1 trong 3 phúc lành: ', BOONS.map((x) => x.name).join(', '), '.'),
      go('biomes'),
    ],
  },
  {
    id: 'enemies', title: '6. Kẻ địch', tab: 'enemies',
    body: () => [
      p('Mỗi kẻ địch có một "kiểu hành vi" quyết định cách nó di chuyển và tấn công. Mọi đòn đánh đều có báo trước (dấu ! và chớp đỏ) để người chơi kịp né - game công bằng.'),
      table(['Kiểu hành vi', 'Thể loại', 'Vai trò'], Object.values(ARCHETYPES).map((a) => [a.label, a.genre === 'topdown' ? 'Nhìn từ trên' : 'Màn hình ngang', { ground: 'Mặt đất', heavy: 'Nặng', ranged: 'Bắn xa', flying: 'Bay', boss: 'Trùm' }[a.role]])),
      ul(
        [b('Máu, sát thương, tốc độ: '), 'chỉ số gốc; máu còn nhân theo độ khó của vùng đất.'],
        [b('Tầm phát hiện: '), 'khoảng cách (px) kẻ địch bắt đầu đuổi theo. 1 ô = 16px.'],
        [b('Tro, vàng: '), 'phần thưởng khi hạ. Tro giữ lại sau khi chết (để mua nâng cấp), vàng chỉ dùng trong lượt.'],
        [b('Hình: '), 'chọn hình có sẵn, đổi màu tô, hoặc dùng hình nhập ở tab 🖼 Tài nguyên.'],
      ),
      tip('Cân bằng nhanh: kẻ địch thường nên chết sau 2-5 nhát, trùm sau 30-60 nhát. Nút ✅ Kiểm tra sẽ cảnh báo nếu quá trâu hoặc đánh quá đau.'),
      go('enemies'),
    ],
  },
  {
    id: 'weapons', title: '7. Vũ khí & kỹ năng', tab: 'weapons',
    body: () => [
      ul(
        [b('Vũ khí (phím J / chuột trái): '), 'một chuỗi tối đa 5 đòn khi bấm liên tục. Mỗi đòn có động tác, sát thương, tốc độ, tầm đánh, lực đẩy lùi và hệ số chí mạng khi đánh sau lưng.'],
        [b('Kỹ năng (phím K / chuột phải): '), 'bắn tên, ném 3 dao, hoặc ném bom nổ lan; có thời gian hồi chiêu.'],
        [b('Mở khoá: '), 'vũ khí / kỹ năng gắn với nâng cấp "mở khoá" ở Lò Rèn chỉ xuất hiện sau khi người chơi mua nâng cấp đó - tạo cảm giác tiến bộ qua nhiều lượt chơi.'],
      ),
      tip('Đòn cuối chuỗi nên mạnh hơn và đẩy xa hơn để thưởng cho người chơi đánh trọn combo.'),
      go('weapons'),
    ],
  },
  {
    id: 'upgrades', title: '8. Lò Rèn, Tro và vàng', tab: 'upgrades',
    body: () => [
      p('Đây là phần "roguelite": mỗi lần thua người chơi mất vàng nhưng vẫn giữ Tro đã gửi ở trạm nghỉ, và dùng Tro mua nâng cấp vĩnh viễn ở Lò Rèn (màn hình chính của game).'),
      ul(
        [b('Giá: '), 'giá cấp n = giá gốc + tăng giá × n.'],
        [b('Tác dụng có sẵn: '), 'Sinh Lực (+20 máu/cấp), Bình Hồi Máu (+1 bình/cấp), Lửa Rèn (+8% sát thương/cấp).'],
        [b('Mở khoá: '), 'cho vũ khí / kỹ năng mới xuất hiện trong rương.'],
      ),
      h('h4', {}, 'Cơ chế trong game khác (bật / tắt ở đầu trang)'),
      ul(
        [b('⚒ Lò Rèn'), ', ', b('🛒 Cửa hàng trạm nghỉ'), ' (có sẵn).'],
        [b('⛩ Đền ước nguyện'), ': dâng Tro nhận phúc lành ngẫu nhiên cho lượt tới.'],
        [b('📜 Thư viện kỹ năng'), ': chọn kỹ năng phím K và vũ khí mang theo khi bắt đầu lượt.'],
        [b('📋 Bảng nhiệm vụ'), ': nhận nhiệm vụ (hạ N kẻ địch, tới vùng X, thắng không dùng bình máu...) - xong thưởng Tro.'],
        [b('🎲 Rương may rủi'), ': ở trạm nghỉ, trả vàng mở rương ngẫu nhiên.'],
      ),
      go('upgrades'),
    ],
  },
  {
    id: 'assets', title: '9. Nhập hình và âm thanh từ bên ngoài', tab: 'assets',
    body: () => [
      p('Khi bộ hình có sẵn chưa đủ, bạn nhập hình / âm thanh của riêng mình ở tab 🖼 Tài nguyên (kéo thả file vào). Tài nguyên được lưu cùng dự án, đi theo file .json và game xuất ra.'),
      h('h4', {}, 'Hình hoạt ảnh (sprite sheet)'),
      ul(
        'Các khung hình cùng kích thước xếp liền nhau theo hàng ngang (có thể nhiều hàng). Ví dụ 6 khung 32×32 → ảnh 192×32.',
        'TG Studio tự đoán khung khi ảnh là một dải khung vuông. Nếu sai, nhập "Rộng 1 khung" và "Cao 1 khung" đúng với ảnh.',
        '"Bắt đầu từ khung số" + "Số khung" chọn một đoạn hoạt ảnh trong ảnh nhiều hàng (ví dụ chỉ lấy hàng "đi bộ"). Khung đếm từ 0, trái → phải, trên → dưới.',
        '"Cao trong game": hình được phóng to / thu nhỏ cho vừa. Nhân vật nhìn từ trên cao 16px, kẻ địch màn hình ngang 12-50px.',
        'Hình gốc quay mặt sang trái? Đánh dấu ô tương ứng để nhân vật quay đúng hướng.',
        'Bấm "Gán" để dùng cho nhân vật chính / kẻ địch, hoặc chọn trong tab Kẻ địch.',
      ),
      h('h4', {}, 'Âm thanh'),
      p('Nhập MP3 / WAV / OGG rồi chọn âm cần thay (đánh trúng, mở rương, nhảy…). Âm ngắn dưới 1 giây nghe tự nhiên nhất.'),
      h('h4', {}, 'Lấy tài nguyên miễn phí'),
      ul(...SOURCES.map(([name, url, desc]) => [h('a', { href: url, target: '_blank', rel: 'noopener' }, name), ' - ', desc])),
      p(b('Công cụ tự vẽ pixel miễn phí: '), 'Piskel (chạy trên web), LibreSprite, hoặc Aseprite (trả phí, có bản tự build). Xuất ra "sprite sheet PNG".'),
      tip('Luôn đọc giấy phép. CC0 dùng tự do. CC-BY phải ghi tên tác giả. CC-BY-SA / GPL (như bộ nhân vật LPC) phải ghi tên và chia sẻ cùng giấy phép.'),
      go('assets'),
    ],
  },
  {
    id: 'code', title: '9b. Xưởng mã: lập trình cơ chế bằng mã (AI viết giúp)', tab: 'code',
    body: () => [
      p('Tab 💻 Xưởng mã cho bạn can thiệp sâu bằng mã JavaScript: mỗi phần của game có một file mã riêng - toàn game, nhân vật chính, từng vùng đất, từng kẻ địch, từng kỹ năng, từng ô cơ chế bản đồ, hiệu ứng hạt và thông số lõi (trọng lực, nhảy, lăn...).'),
      h('h4', {}, 'Cách viết'),
      ul(
        ['Khai báo các ', b('hàm sự kiện'), ' - game tự gọi đúng lúc: start (đầu màn), update (mỗi khung hình), kill (hạ quái), hurt (bị đánh - trả về số mới để đổi sát thương), jump, attack, skill...'],
        ['Mọi điều khiển đi qua đối tượng ', b('tg'), ': tg.player.hp, tg.shoot({...}), tg.spawn(...), tg.explode(...), tg.fx(...), tg.toast(...), tg.every(10, ...). Danh sách đầy đủ ở cột phải (bấm để chèn), gõ "tg." để hiện gợi ý.'],
        ['Kẻ địch: trả về ', b('true'), ' trong update để tự điều khiển hoàn toàn (tắt hành vi có sẵn).'],
        ['Kỹ năng: hàm use chạy khi bấm K. "＋ Kỹ năng mới bằng mã" tạo kỹ năng hoàn toàn mới.'],
        ['Ô cơ chế: "＋ Ô cơ chế mới" tạo ô cơ chế mới (tới 35 loại; tên, màu, ô đặc) - vẽ lên bản đồ ở nhóm cọ "🧩 Ô tự tạo", hành vi viết ở touch / use / update.'],
        ['Cơ chế có sẵn (bệ nhún, dung nham, nước, biển báo, tim, dịch chuyển) và kỹ năng có sẵn viết lại được: bắt đầu từ mã tương đương chạy y hệt rồi sửa. Nút "📄 Mã gốc" mở mã thật của engine để xem.'],
      ),
      h('h4', {}, 'AI hỗ trợ & gỡ lỗi'),
      ul(
        ['✨ AI viết mã: mô tả cơ chế bằng tiếng Việt, AI viết đúng lệnh của game; xem lại rồi "✔ Dùng mã này", sửa tay tiếp.'],
        ['🩺 AI sửa lỗi: gửi mã + lỗi cho AI sửa. 💡 AI giải thích: đọc mã cho người mới.'],
        ['Lỗi cú pháp báo ngay theo dòng (kèm giải thích tiếng Việt). Lỗi khi chơi hiện trong khung chơi thử và bảng "⚠ Lỗi khi chơi" (bấm để tới dòng). tg.log(...) in giá trị ra bảng "🖨 In ra".'],
        ['Mã lỗi không làm game đứng: chỉ hàm lỗi bị bỏ qua. Vòng lặp vô hạn tự bị dừng.'],
      ),
      tip('Game gửi qua link có mã tự viết sẽ hỏi người chơi trước khi chạy mã. Mã đi theo file .json và game xuất ra.'),
      go('code'),
    ],
  },
  {
    id: 'forge', title: '9c. Xưởng kỹ năng: hộp đồ nghề làm kỹ năng', tab: 'forge',
    body: () => [
      p('Bước ⑤ "Kỹ năng & cơ chế" → ', b('Xưởng kỹ năng'), ': giống đưa bạn bộ đồ nghề làm mộc - Xưởng không làm sẵn "cái bàn", mà cho các dụng cụ rời để bạn tự đóng ra kỹ năng: chưởng phép, ma thuật, kiếm khí, chiêu của trùm, bẫy môi trường...'),
      p('Màn hình chia 3 cột: ', b('🧰 Hộp đồ nghề'), ' (trái - bấm hoặc kéo thả thẻ dụng cụ), ', b('🛠 Chương trình kỹ năng'), ' (giữa) và ', b('▶ Xem trực tiếp'), ' (phải - nhân vật tự tung chiêu vào hình nộm). Kéo thanh trượt (sát thương, tốc độ, bán kính...) là khung bên phải đổi ngay và tung chiêu luôn - như có bảng vẽ đặt cạnh. Khối thu gọn được (▾) để chương trình dài vẫn gọn.'),
      h('h4', {}, 'Cách lắp'),
      ul(
        [b('Ai dùng'), ': nhân vật chính, một loại kẻ địch / trùm, hoặc môi trường (một vùng, mọi vùng, hay một ô cơ chế tự tạo).'],
        [b('Khi nào'), ': bấm K, mỗi lần chém, khi nhảy, khi bị đánh, mỗi N giây; kẻ địch: khi người chơi trong tầm, khi nổi giận, khi chết; môi trường: mỗi N giây, khi chạm / bấm E ở ô.'],
        [b('Làm gì'), ': bấm dụng cụ ở 🧰 Hộp đồ nghề để lắp vào ô đang chọn. Dụng cụ chạy từ trên xuống; dụng cụ có ô ↳ lồng được dụng cụ khác bên trong.'],
      ),
      h('h4', {}, 'Các nhóm dụng cụ'),
      ul(
        [b('💥 Tung chiêu'), ': bắn đạn (một viên, quạt, vòng, mưa, kiếm khí), vùng nổ, tia tức thì, sét dây chuyền, lướt chém, vệ tinh xoay, bẫy / mìn, triệu hồi, ☄ thiên thạch, 🌩 sét giáng từ trời, 🌀 hố đen hút, 🪃 phi tiêu hồi, 🦶 sóng dậm đất, 🔺 gai mọc từ đất, 🔦 tia quét.'],
        [b('🎯 Lên mục tiêu trúng'), ' (đặt trong ô "khi trúng"): thêm sát thương, đẩy lùi, kéo lại, choáng, làm chậm, đốt, hút máu, 🧊 đóng băng, 🧪 trúng độc, 🎯 đánh dấu (nhận thêm sát thương), ☠ kết liễu.'],
        [b('🛡 Lên bản thân'), ': hồi máu, hồi máu dần, bất tử, tăng tốc, tàng hình, 😡 cuồng nộ, 👥 phân thân mồi nhử, dịch chuyển tức thời, bật nhảy, 🕺 19 động tác (lộn nhào, dậm đất, bóng mờ, biến mất... hoặc ✏ tự vẽ / 📥 nhập ảnh động tác phủ lên người).'],
        [b('🎆 Hình, hạt & âm thanh'), ': hạt, âm thanh (có sẵn hoặc âm bạn nhập, 🔊 nghe thử), rung, chớp sáng, hiện chữ. Hình đạn có thể là hình tự vẽ nhiều khung.'],
        [b('🔁 Điều khiển'), ': chờ, lặp lại, có tỉ lệ, nếu ... không thì ..., xoay hướng.'],
        [b('🧱 Môi trường'), ': dựng tường tạm, dựng cầu / bục, vùng nguy hiểm (lửa cháy, đầm độc), ⏱ làm chậm thời gian.'],
        [b('⭐ Đồ nghề của tôi'), ': gom một khối / cả chương trình thành đồ nghề (nút ⭐), lắp vào kỹ năng khác với Sức mạnh ×, Độ lớn ×, Đổi màu; 💾 lưu vào kho để game khác dùng.'],
        [b('🧬 Xây cơ chế mới'), ': cơ chế mới hoàn toàn viết bằng mã, có thanh trượt riêng (P.khoá) - gõ mô tả để 🤖 AI viết mã giúp, xem chạy ngay ở khung bên phải, rồi lắp vào mọi kỹ năng như một dụng cụ.'],
      ),
      tip('Ví dụ tự lắp: Bắn quạt 5 viên → ↳ khi trúng: Choáng → ↳ khi đạn biến mất: Vùng nổ → ↳ khi trúng: Sét dây chuyền; sau đó Chờ 0.3s → Hồi máu.'),
      h('h4', {}, '3 giai đoạn & dán hình (sticker)'),
      ul(
        [b('GĐ1 · trước va chạm'), ': chạy lặp lại khi đạn đang bay (vệt tàn ảnh, hạt, hình kéo theo) hoặc lúc tụ lực / đặt bẫy.'],
        [b('GĐ2 · lúc va chạm'), ': khi trúng mục tiêu - hiệu ứng nổ, choáng, đốt...'],
        [b('GĐ3 · sau va chạm'), ': khi đạn biến mất / sau vụ nổ - tàn ảnh, ấn phép, vùng nguy hiểm để lại.'],
        ['Mỗi giai đoạn có nút ＋🖼 dán hình, ＋✨ hạt, ＋🔊 âm thanh. ', b('🖼 Dán hình / hoạt ảnh'), ' dán chồng bao nhiêu lớp tuỳ ý: hình vẽ sẵn (vòng xung kích, vệt chém, tia sét, sao, ấn phép...), hình tự vẽ có hoạt ảnh, hình thư viện; chỉnh cỡ, màu, phát sáng, phóng to / xoay / nhấp nháy / bay lên, tồn tại bao lâu.'],
        ['Nút ', b('✏ Vẽ mới / ✏ Sửa'), ' cạnh mọi chỗ chọn hình mở Xưởng vẽ (4 khung hoạt ảnh); vẽ xong lưu rồi bấm "← Xong, quay lại".'],
        ['19 kiểu hạt: lửa, băng, độc, điện, thánh quang, bóng tối, khói, tuyết, lá, sao, bong bóng, tim, cầu vồng, sóng xung kích...'],
        ['Hình chọn bằng lưới ảnh xem trước: 32 hình vẽ sẵn (vệt cào, trăng, lửa, đầu lâu, đôi cánh, pha lê...), gần 100 emoji, hình đạn, hình thư viện, hình bạn vẽ; nút 📥 Nhập để đưa ảnh từ máy vào (dải nhiều khung tự thành hoạt ảnh).'],
        [b('Biểu tượng kỹ năng'), ' (ô hình cạnh tên kỹ năng): chọn emoji / hình vẽ sẵn, ✏ vẽ hoặc 📥 nhập - hiện trên thanh kỹ năng trong game.'],
      ),
      h('h4', {}, 'Không gò bó'),
      ul(
        [b('🔢 Biến / bộ đếm'), ' + "Nếu biến ≥": đòn thứ N, tích điểm, combo.'],
        [b('🔗 Dùng kỹ năng khác'), ': lắp cả một kỹ năng đã làm vào kỹ năng mới.'],
        [b('✍ Mã tự viết'), ': gõ mã bất kỳ ngay trong chương trình khi dụng cụ có sẵn chưa đủ.'],
        [b('🧪 Sàn thử kỹ năng'), ' (thẻ cạnh Xưởng kỹ năng): bấm một kỹ năng là xem ngay - nhân vật bất tử tự tung chiêu vào hình nộm, sửa tới đâu cập nhật tới đó; chuyển "🏃 Màn hình ngang / 🧭 Đi tự do" để xem kỹ năng ở cả hai kiểu bản đồ.'],
        [b('⌨ Bàn phím kỹ năng'), ' (trang 🧍 Nhân vật chính): 6 nút J K L U I O, mỗi nút một kỹ năng (chém, lăn, kỹ năng có sẵn hoặc tự tạo). ', b('Tổ hợp phím'), ': giữ một nút rồi bấm nút kia (J+K, J+K+L...) ra chiêu tổ hợp. Mỗi vùng đất bật / tắt được từng nút và chế độ tổ hợp.'],
        [b('👻 Tàng hình'), ', ', b('🕺 Động tác'), ' và mọi dụng cụ khác; ý tưởng chưa có dụng cụ? Ô "🤖 AI tạo / sửa kỹ năng này theo mô tả" - AI lắp dụng cụ và tự viết mã cho phần còn thiếu. Mục "🔍 Kiểm tra kỹ năng" nhắc thêm âm thanh, hình, hiệu ứng va chạm, tàn ảnh, động tác.'],
        [b('📚 Kho kỹ năng'), ': "💾 Lưu vào kho" để dùng kỹ năng ở mọi game (mang theo hình tự vẽ); game khác mở Xưởng kỹ năng → Kho → ＋.'],
      ),
      h('h4', {}, 'AI, trộn & mã'),
      ul(
        ['🤖 AI tổng hợp: mô tả phong cách - AI liệt kê kỹ năng lắp từ đúng các dụng cụ; bấm "＋ Thêm" rồi tháo lắp tiếp.'],
        ['🔀 Bàn trộn kỹ năng: bấm "🔀 Trộn kỹ năng", chọn 2-4 thẻ kỹ năng theo thứ tự - khung bên phải chạy thử bản trộn ngay; "Trộn nhanh" nối thành combo, "🤖 AI trộn sáng tạo" lồng các dụng cụ thành kỹ năng mới.'],
        ['🪑 Đồ đóng sẵn: vài kỹ năng mẫu lắp từ chính các dụng cụ - để xem cách lắp, tháo ra sửa tuỳ ý.'],
        ['</> Mã sinh ra: mỗi kỹ năng được dịch thành mã; "Chuyển thành mã" để sửa sâu ở Xưởng mã.'],
      ),
      go('forge'),
    ],
  },
  {
    id: 'heroes', title: '9d. Thư viện tướng & ⚔ Đấu trường (đấu với máy / online 2 người)', tab: 'heroes',
    body: () => [
      p('Bước ⑤ → ', b('Thư viện tướng'), ': 126 bộ kỹ năng có sẵn (21 hệ: lửa, băng, sét, gió, đất, nước, bóng tối, ánh sáng, rừng, độc, máu, hư không, thời gian, thép, âm thanh, tinh tú, thú, rồng, linh hồn, pha lê, cơ khí × 6 vai trò: pháp sư, sát thủ, xạ thủ, hộ vệ, đấu sĩ, trợ thủ). Mỗi tướng có 4 chiêu (K, U, I, O - O là chiêu cuối) và 1 nội tại, đều lắp từ dụng cụ của Xưởng kỹ năng.'),
      ul(
        [b('▶ Xem: '), 'khung bên phải chạy chiêu ngay (chuyển 🏃 / 🧭 để xem ở hai kiểu bản đồ).'],
        [b('⚡ Dùng cả bộ: '), 'nhân vật chính có ngay 4 chiêu ở K U I O và nội tại. "+ chỉ số vai trò" đổi luôn máu, tốc độ, vũ khí.'],
        [b('➕ Lấy về Xưởng: '), 'chiêu thành kỹ năng của bạn - tháo ra sửa, đổi hình, màu, ghép thêm dụng cụ.'],
        [b('🧩 Tướng tự ghép: '), 'chọn chiêu của bất kỳ tướng nào cho từng ô (630+ chiêu) - "Dùng bộ này cho nhân vật chính" hoặc "Lưu thành tướng" để có trong Đấu trường.'],
      ),
      h('h4', {}, '⚔ Đấu trường trong game'),
      ul(
        [b('Bật / tắt: '), 'trang Lò Rèn → "Cơ chế trong game" → Đấu trường (mặc định bật). Menu chính của game có nút ⚔ Đấu trường; trang Chơi thử có nút "⚔ Thử Đấu trường".'],
        [b('Chọn tướng: '), 'tướng của game (đội hình tự ghép) + 126 tướng có sẵn. Bấm từng ô K / U / I / O / Nội tại để đổi sang chiêu bất kỳ - người chơi tự tạo bộ chiêu yêu thích.'],
        [b('Chọn bản đồ: '), 'Đấu trường ngang (có trọng lực), Đấu trường đi tự do, hoặc một vùng đất của game.'],
        [b('🤖 Đấu với máy: '), 'máy cầm một tướng ngẫu nhiên, tự tung chiêu. Ai hạ đối thủ 3 lần trước thắng.'],
        [b('🌐 Online 2 người: '), 'một người bấm "Tạo phòng" và gửi mã 5 ký tự; người kia bấm "Vào phòng" và nhập mã. Hai máy nối thẳng với nhau (WebRTC); mỗi máy tự chạy nhân vật của mình, đòn trúng thì báo sang máy kia. Mạng công ty / trường học chặn WebRTC thì có thể không nối được.'],
      ),
      go('heroes'),
    ],
  },
  {
    id: 'advisor', title: '10b. Xem song song, điều hướng bản đồ & Cố vấn AI', tab: 'advisor',
    body: () => [
      h('h4', {}, 'Vừa chỉnh vừa thấy kết quả'),
      ul(
        ['Bấm ', b('⇆ Xem song song'), ' ở đầu trang: khung game chạy ngay bên cạnh và luôn hiện ĐÚNG phần đang chỉnh (bản đồ đang vẽ, nhân vật, kỹ năng, kẻ địch...). Sửa xong là khung cập nhật ngay, không cần bấm chơi thử.'],
        ['Kéo các thanh dọc giữa các cột (và cạnh trái khung xem song song) để chia màn hình theo ý; bấm đúp để về mặc định. "« Thu gọn" ở cột trái để chỉ còn biểu tượng.'],
        ['Chơi thử xong bấm ', b('← Quay lại'), ' để về đúng trang đang chỉnh.'],
      ),
      h('h4', {}, 'Game nhiều chương, nhiều bản đồ'),
      ul(
        ['Trang Bản đồ có thanh ', b('◀ Chương › Màn ▾ ▶'), ': ◀ ▶ đi lần lượt, bấm tên để mở danh sách mọi bản đồ (nhóm theo chương, có ô tìm, 🗺 vẽ tay / 🎲 tự tạo / ☠ trùm).'],
        ['Ở trang Chiến dịch, mỗi màn có nút ', b('🧱 Bản đồ'), ' để mở thẳng bản đồ của màn đó.'],
      ),
      h('h4', {}, 'Cố vấn AI (bước ⑦)'),
      ul(
        [b('📊 Độ khó theo màn'), ': số đòn để hạ quái, số đòn quái cần để hạ bạn, trùm, chỉ số khó; ⚠ đánh dấu màn tăng vọt.'],
        [b('🤖 Bot phá đảo thử'), ': bot tự chơi thật các màn (đánh, kỹ năng, né, uống máu) - ghi qua / gục / hết giờ, máu còn, thời gian.'],
        [b('🧠 AI phân tích'), ': nhận xét độ khó, có phá đảo được không, và đề xuất chỉnh cụ thể - bấm "Áp dụng" để sửa ngay.'],
      ),
      go('advisor'),
    ],
  },
  {
    id: 'check', title: '10. Kiểm tra logic và cân bằng', tab: 'play',
    body: () => [
      p('Nút ✅ trên thanh trên cùng tự kiểm tra dự án mỗi khi bạn sửa, chia ba mức:'),
      ul(
        [b('Lỗi (đỏ): '), 'làm game hỏng hoặc không thể thắng - ví dụ phòng trùm không có cổng ra, vũ khí không gây sát thương, kẻ địch dùng kiểu hành vi của thể loại khác. Nên sửa hết trước khi xuất.'],
        [b('Cảnh báo (vàng): '), 'chơi được nhưng dễ gây khó chịu - kẻ địch quá trâu, đánh quá đau, vùng không có kẻ địch.'],
        [b('Gợi ý (xanh): '), 'ý tưởng làm game hay hơn - thêm trùm cuối, độ khó tăng dần.'],
      ),
      p('Bấm vào một dòng để mở đúng tab cần sửa.'),
      h('h4', {}, 'Mẹo để game hợp lý với người chơi'),
      ul(
        'Vùng đầu dễ để người chơi làm quen; tăng độ khó và thêm kiểu kẻ địch mới ở mỗi vùng sau.',
        'Mỗi kiểu kẻ địch nên buộc người chơi làm một việc khác: né, áp sát, nhảy, giữ khoảng cách.',
        'Đặt rương / bình máu sau những đoạn khó để thưởng.',
        'Chơi thử lại toàn bộ game sau mỗi thay đổi lớn; nhờ bạn bè chơi thử và quan sát chỗ họ bị kẹt.',
      ),
    ],
  },
  {
    id: 'play', title: '11. Chơi thử và điều khiển', tab: 'play',
    body: () => [
      table(['Hành động', 'Màn hình ngang', 'Nhìn từ trên'], [
        ['Di chuyển', 'A / D hoặc ← →', 'W A S D'],
        ['Nhảy', 'Space / W', '-'],
        ['Lăn / lướt né', 'L hoặc Shift', 'Space, L hoặc Shift'],
        ['Đánh', 'J', 'J hoặc chuột trái (ngắm theo chuột)'],
        ['Kỹ năng', 'K', 'K hoặc chuột phải'],
        ['Bình máu', 'Q', 'Q'],
        ['Tương tác (rương, cổng)', 'E', 'E'],
        ['Tạm dừng', 'Esc', 'Esc'],
      ]),
      p('Tay cầm chơi game và màn hình cảm ứng (điện thoại) cũng dùng được. Bấm vào khung game trước khi dùng bàn phím.'),
      go('play'),
    ],
  },
  {
    id: 'export', title: '12. Xuất bản game lên mạng', tab: 'export',
    body: () => [
      p('Tab ⬇ Xuất game tạo một file .zip là một website hoàn chỉnh (engine + hình + âm thanh + dữ liệu). Không cần máy chủ đặc biệt:'),
      ul(
        [b('itch.io: '), 'Tạo dự án → Kind of project: HTML → tải file .zip lên → đánh dấu "This file will be played in the browser" → đặt kích thước khung 960×540.'],
        [b('GitHub Pages: '), 'tạo repo, giải nén zip vào repo, Settings → Pages → chọn nhánh main.'],
        [b('Vercel / Netlify: '), 'kéo thả thư mục đã giải nén vào trang deploy của họ.'],
      ),
      p('Mở thẳng file index.html bằng cách bấm đúp sẽ không chạy (trình duyệt chặn). Muốn chơi trên máy, chạy ', h('code', {}, 'npx serve'), ' trong thư mục game.'),
      p(b('© Dấu bản quyền: '), 'điền tên tác giả / studio, năm (hoặc chữ tự đặt) ở mục "2. © Dấu bản quyền". Game xuất ra hiện dòng bản quyền ở góc màn hình khi chơi và ở màn hình chính, kèm file LICENSE.txt và thẻ tác giả trong index.html.'),
      go('export'),
    ],
  },
  {
    id: 'faq', title: '13. Lưu trữ và câu hỏi thường gặp', tab: 'home',
    body: () => [
      ul(
        [b('Dự án lưu ở đâu? '), 'Trong trình duyệt bạn đang dùng (IndexedDB). Xoá dữ liệu trình duyệt hoặc dùng chế độ ẩn danh sẽ mất. Hãy lưu file .json định kỳ.'],
        [b('Chuyển sang máy khác? '), 'Tab Xuất game → "Lưu dự án (.json)", rồi ở máy kia bấm "⤓ Mở file dự án" (tab Bắt đầu hoặc ô chọn dự án).'],
        [b('Lỡ tay sửa hỏng? '), 'Dùng "Nhân bản" trước khi thử nghiệm lớn; phòng chơi có Hoàn tác (Ctrl+Z).'],
        [b('Có dùng được hình có bản quyền? '), 'Chỉ dùng hình bạn có quyền. Hình có sẵn trong TG Studio đều CC0.'],
        [b('Game có chạy trên điện thoại? '), 'Có, game xuất ra tự hiện nút cảm ứng.'],
      ),
    ],
  },
];

/** Phần hướng dẫn ứng với tab. */
export const sectionsForTab = (tab) => SECTIONS.filter((s) => s.tab === tab || (tab === 'export' && s.id === 'check'));

// ---------------------------------------------------------------- hướng dẫn bằng hình
let shotsPromise = null;
// ảnh đang phóng to: bấm ra ngoài hoặc Esc để thu nhỏ
const unzoom = () => document.querySelectorAll('.shot.zoomed').forEach((f) => f.classList.remove('zoomed'));
document.addEventListener('click', (e) => !e.target.closest?.('.shot') && unzoom());
document.addEventListener('keydown', (e) => e.key === 'Escape' && unzoom());
/** Vị trí số đánh dấu trên ảnh (đo lúc chụp), tính theo % kích thước ảnh. */
export const loadShots = () => (shotsPromise ??= fetch('assets/guide/shots.json').then((r) => (r.ok ? r.json() : {})).catch(() => ({})));

/** Ảnh chụp giao diện kèm các số đánh dấu. */
export function shotFigure(step, { compact = false } = {}) {
  const fig = h('figure', { class: `shot${compact ? ' compact' : ''}`, 'data-shot': step.id });
  const img = h('img', { src: `assets/guide/${step.id}.jpg`, alt: `Ảnh giao diện: ${step.title}`, loading: 'lazy' });
  img.addEventListener('error', () => fig.classList.add('missing'));
  fig.title = 'Bấm để phóng to';
  fig.addEventListener('click', () => {
    fig.classList.toggle('zoomed');
    fig.title = fig.classList.contains('zoomed') ? 'Bấm để thu nhỏ' : 'Bấm để phóng to';
  });
  const layer = h('div', { class: 'shot-marks' });
  fig.append(img, layer, h('figcaption', { class: 'shot-missing muted small' }, 'Chưa có ảnh minh hoạ.'));
  loadShots().then((all) => {
    const marks = all[step.id]?.marks ?? [];
    layer.replaceChildren(...marks.map((m, i) => (m ? h('span', { class: 'shot-mark', 'data-n': i + 1, style: `left:${m.x}%;top:${m.y}%;width:${m.w}%;height:${m.h}%` }, h('b', {}, String(i + 1))) : null)).filter(Boolean));
  });
  return fig;
}

/** Một bước hướng dẫn bằng hình: ảnh bên trái, chú thích đánh số bên phải. */
export function visualStep(step, { compact = false } = {}) {
  const fig = shotFigure(step, { compact });
  const legend = h('ol', { class: 'shot-legend' }, ...step.marks.map((m, i) => {
    const li = h('li', { 'data-n': i + 1 }, h('b', { class: 'shot-n' }, String(i + 1)), h('span', {}, m.text));
    const hot = (on) => fig.querySelector(`.shot-mark[data-n="${i + 1}"]`)?.classList.toggle('hot', on);
    li.addEventListener('mouseenter', () => hot(true));
    li.addEventListener('mouseleave', () => hot(false));
    return li;
  }));
  return h('section', { class: `vstep${compact ? ' compact' : ''}`, id: `vguide-${step.id}` },
    h('div', { class: 'vstep-head' },
      h('h3', {}, step.title),
      h('button', { type: 'button', class: 'btn primary small', 'data-go': step.tab }, 'Làm ngay →'),
    ),
    h('p', { class: 'muted' }, step.intro),
    h('div', { class: 'vstep-body' }, fig, legend),
  );
}

/** Tab "📖 Hướng dẫn": hướng dẫn bằng hình + tra cứu chi tiết. focus: 'v:<id>' (bước hình) hoặc id phần tra cứu. */
export function guidePanel(host, onGo, focus, { onTour } = {}) {
  const article = h('section', { class: 'main guide' });
  const jump = (sel) => article.querySelector(sel)?.scrollIntoView({ behavior: 'smooth' });
  const nav = h('aside', { class: 'side guide-nav' },
    h('h3', {}, '🖼 Hướng dẫn bằng hình'),
    h('div', { class: 'list' }, ...VISUAL_STEPS.map((s) => h('button', { type: 'button', class: 'item', onclick: () => jump(`#vguide-${s.id}`) }, s.title))),
    h('h3', {}, '📚 Tra cứu chi tiết'),
    h('div', { class: 'list' }, ...SECTIONS.map((s) => h('button', { type: 'button', class: 'item', onclick: () => jump(`#guide-${s.id}`) }, s.title))),
  );
  article.append(
    h('section', { class: 'hero-banner small' },
      h('div', { class: 'hero-text' },
        h('span', { class: 'eyebrow' }, 'Hướng dẫn bằng hình'),
        h('h1', {}, 'Nhìn ảnh, ', h('span', { class: 'grad' }, 'làm theo từng số')),
        h('p', {}, 'Mỗi bước là ảnh chụp thật của giao diện. Các số trên ảnh khớp với chú thích bên cạnh - rê chuột vào chú thích để thấy vùng tương ứng sáng lên. Bấm "Làm ngay →" để mở đúng chỗ.'),
        h('div', { class: 'row' },
          onTour ? h('button', { type: 'button', class: 'btn primary', id: 'guide-tour', onclick: onTour }, '🎓 Chỉ trực tiếp trên giao diện') : null,
          h('button', { type: 'button', class: 'btn', onclick: () => jump('#guide-ref') }, '📚 Tra cứu chi tiết ↓'),
        ),
      ),
    ),
    ...VISUAL_STEPS.map((s) => visualStep(s)),
    h('h2', { id: 'guide-ref' }, '📚 Tra cứu chi tiết'),
    ...SECTIONS.map((s) => h('article', { class: 'card', id: `guide-${s.id}` }, h('h3', {}, s.title), ...s.body())),
  );
  article.addEventListener('click', (e) => {
    const target = e.target.closest('[data-go]');
    if (target) onGo(target.dataset.go);
  });
  host.replaceChildren(nav, article);
  if (focus) requestAnimationFrame(() => article.querySelector(focus.startsWith('v:') ? `#vguide-${focus.slice(2)}` : `#guide-${focus}`)?.scrollIntoView());
}
