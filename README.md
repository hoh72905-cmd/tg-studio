# TG Studio Web - xưởng làm game pixel trên trình duyệt

Website để **tạo game không cần lập trình**: chọn thể loại, chỉnh nhân vật, màn chơi, kẻ địch, vũ khí bằng chuột,
nhập hình / âm thanh của riêng bạn, kiểm tra lỗi logic, chơi thử ngay và xuất bản thành website game.
Mọi thứ chạy trong trình duyệt, không cần cài đặt. Nằm trong thư mục `web/`.

Bản đang chạy: https://tg-studio-chi.vercel.app (Vercel, phục vụ thẳng thư mục `web/` - xem `vercel.json`).

```bash
npm install        # một lần: cài thư viện, chép Phaser + fflate vào web/vendor
npm run web        # mở http://localhost:5173 để dùng trình biên tập
npm run web:test   # kiểm thử tự động (trình biên tập + game + bản xuất)
npm run web:build  # tạo thư mục dist-web/ để đưa website lên mạng
npm run web:deploy # deploy web/ lên Vercel production
```

**Trình biên tập** (`index.html`), các tab:
- **Trợ lý tạo game**: chọn thể loại, bối cảnh (vương quốc, rừng phép thuật, đêm ma quái, thành phố neon), bấm 🎲 lấy ý tưởng
  (tên game, nhân vật, cốt truyện), chọn số chương / màn / độ khó → dựng sẵn cả game có chiến dịch, trùm, lời thoại. Chạy offline.
- **Chiến dịch chinh phục**: bản đồ chương → màn mở khoá dần, mục tiêu (tìm cổng / hạ N kẻ địch / hạ trùm), 3 sao, thưởng Tro,
  lời thoại trước / sau màn có chân dung, nhân vật lên cấp (máu + sát thương), chơi thử từng màn.
- **Hoàn tác / Làm lại** toàn dự án (Ctrl+Z / Ctrl+Y), chế độ **Đơn giản / Nâng cao** ẩn bớt tab cho người mới.
- **Bắt đầu**: thư viện 14 mẫu game (6 mẫu chiến dịch: Chinh Phục Vương Quốc, Thành Phố Neon, Đầm Lầy Nguyền Rủa, Rừng Phép Thuật,
  Hiệp Sĩ Rừng Xanh, Thợ Săn Bóng Đêm) + 8 mẫu khác (Hầm Ngục Tro Tàn, Rừng Nắng Phiêu Lưu, Đêm Nghĩa Địa, Mê Cung Hiệp Sĩ, Hầm Mộ Bóng Đêm,
  Cáo Con Tìm Đường + 2 **game trống**), danh sách dự án (mở, nhân bản, xoá), 5 bước làm game.
- **Xưởng nhân vật**: vẽ pixel nhiều khung hoạt ảnh tới 128×128 (bút cỡ 1-3, tẩy, đổ màu, hút màu, đường thẳng, hình chữ nhật, tô sáng / tối,
  thay màu, đối xứng, bóng khung trước, phóng to, hoàn tác cả thao tác khung, thêm viền / căn đáy / cắt viền thừa, **kiểm tra thiết kế nhân vật**) và **ghép 434 phụ kiện** (thân, quần, giày, áo giáp, tóc, râu, mũ, khiên, vũ khí); lưu thành tài nguyên, gán cho nhân vật / kẻ địch.
- **Vùng đất → Bộ chủ đề** (màn hình ngang): Hầm ngục đá tím, Rừng nắng, Nghĩa địa trăng máu, Thị trấn hoàng hôn, Nhà thờ cổ, Thành phố neon, Rừng ảo ảnh,
  Đầm lầy u ám, Vách đá phép thuật, Núi hoàng hôn -
  bộ ô đất viền cỏ + cảnh nền nhiều lớp cuộn lệch tốc độ (parallax).
- **Thư viện 31 nhân vật / quái có hoạt ảnh**: cáo, chồn túi, ếch, đại bàng, bộ xương, bóng ma, chó địa ngục, pháp sư lửa, dân làng…
- **Game & nhân vật**: tên, mô tả, chỉ số nhân vật chính (máu, tốc độ, lực nhảy, nhảy đôi, lăn, bình máu, vũ khí ban đầu).
- **Bản đồ**: vẽ phòng 24×14 ô bằng cọ (tường, bục gỗ, gai, chỗ đặt kẻ địch mặt đất / nặng / bắn xa / bay, trùm, rương, bệ vũ khí, thùng gỗ, xu, điểm xuất phát, cổng ra), xem bằng bộ ô nền thật theo màu từng vùng, kiểm tra lỗi, hoàn tác, **chơi thử ngay phòng đang vẽ**.
- **Vùng đất**: thứ tự vùng, màu sắc (xoay màu bộ ô nền), độ dài, mật độ và loại kẻ địch, độ khó, trùm, nhạc.
- **Kẻ địch**: 5 kiểu hành vi (thây ma cận chiến, lính khiên húc, cung thủ, dơi lao xuống, trùm 3 đòn), chỉ số, màu tô.
- **Vũ khí & kỹ năng**: chuỗi đòn (động tác, sát thương, tốc độ, tầm, đẩy lùi, chí mạng sau lưng), kỹ năng (cung, dao ném, bom).
- **Lò Rèn**: nâng cấp vĩnh viễn mua bằng Tro, mở khoá vũ khí.
- **Tài nguyên**: kéo thả ảnh (sprite sheet PNG/GIF/JPG/WebP) và âm thanh (MP3/WAV/OGG) từ bên ngoài; tự cắt khung hoạt ảnh,
  chỉnh khung / tốc độ / kích thước, gán cho nhân vật chính hoặc kẻ địch, thay từng âm thanh của game; danh sách kho tài nguyên miễn phí.
- **Kiểm tra** (nút ✅ trên thanh trên cùng): soát lỗi làm game hỏng / không thắng được, chỗ phi logic và độ khó mất cân bằng; bấm vào lỗi để tới đúng chỗ sửa.
- **Hướng dẫn** (tab 📖 và nút ❓ Trợ giúp theo tab đang mở): 13 phần, từ làm game đầu tiên tới xuất bản lên itch.io.
- **Chơi thử** và **Xuất game**: tải về .zip là một website chạy độc lập (itch.io, GitHub Pages, Netlify...), kèm lưu / mở dự án dạng .json.

Dự án lưu trong trình duyệt (IndexedDB, kèm tài nguyên đã nhập). Có hai thể loại, mỗi thể loại một game mẫu:
- **Hành động màn hình ngang** - *Hầm Ngục Tro Tàn*: 3 vùng đất, 4 loại kẻ địch + trùm Kẻ Gác Lò, phòng tự vẽ.
- **Nhập vai hầm ngục nhìn từ trên** - *Mê Cung Hiệp Sĩ*: hầm ngục tạo mới mỗi lần chơi bằng **rot.js**, chém theo hướng chuột, lướt né, 4 kiểu quái (lao cắn, bắn phép, dậm đất, trùm đạn xoắn ốc), chọn hình nhân vật và quái từ bộ **Kenney Tiny Dungeon**.

**Engine game** (`web/runtime/`, Phaser 3): di chuyển có thời gian thỏ / nhớ nút nhảy / nhảy thấp-cao, lăn né bất tử,
chuỗi chém có khựng hình và rung màn hình, hồi lại máu vừa mất nếu đánh trả ngay, kẻ địch luôn báo trước khi đánh,
màn chơi ghép từ phòng thiết kế sẵn (cách lai giữa làm tay và ngẫu nhiên), trạm nghỉ chọn phúc lành, HUD, bản đồ nhỏ,
âm thanh và nhạc tổng hợp bằng code, điều khiển bằng bàn phím, chuột, tay cầm hoặc nút cảm ứng trên điện thoại.

**Tài nguyên và mã nguồn mở** (xem `web/assets/CREDITS.md`): hiệp sĩ - *Knight Hero Platformer Animation Pack* của PixiVan (CC0);
ô nền - *2D Dungeon Platformer Tileset 16x16* của RottingPixels (CC0); *Tiny Dungeon* của Kenney (CC0);
14 âm thanh từ bộ *SFXMint CC0 Sound Effects* trên Kaggle (CC0); Phaser 3 (MIT); rot.js (BSD-3); fflate (MIT).
*Sunny Land* và *GothicVania* Cemetery / Town / Church của ansimuz (CC0); *Roguelike Characters* của Kenney (CC0) -
chuẩn bị bằng `scripts/prepare-themes.py` và `scripts/prepare-parts.py`.
Kẻ địch thể loại màn hình ngang, trùm, vũ khí, hiệu ứng và nhạc vẽ / tạo bằng code.
Game là sản phẩm nguyên bản cùng thể loại, không dùng tên, hình ảnh hay màn chơi của game thương mại nào.

---

# TG Studio

Ứng dụng máy tính để làm game **2D** (Phaser 3) và **3D** (Three.js + vật lý cannon-es) bằng **trình thiết kế kéo thả**.
Người dùng tự tay đặt nhân vật, kẻ địch, vật phẩm, chọn hành vi, vẽ hoặc nhập nhân vật; **Trợ lý AI** (Claude, ChatGPT, Gemini, Ollama…) là phần phụ, giúp những việc làm tay mất công.

## Chạy thử

Cần Node.js 20 trở lên.

```bash
npm install      # cài thư viện, chép engine game, đóng gói trình soạn code và Three.js cho trình thiết kế
npm start        # mở TG Studio
npm run library  # tải các bộ nhân vật chọn sẵn từ Kaggle vào thư viện
npm test         # kiểm thử toàn bộ app (chuột/bàn phím giả lập, máy chủ AI giả, không tốn tiền, không cần mạng)
```

Đóng gói thành bộ cài cho máy hiện tại: `npm run dist` (AppImage trên Linux, .exe trên Windows, .dmg trên macOS).
`npm run dist:dir` chỉ tạo thư mục chạy được, ví dụ `dist/linux-unpacked/tg-studio`.

Dự án game được lưu ở `Documents/TG Studio/projects/`, mỗi game là một thư mục bình thường.

## Làm game

Mỗi game có 3 tab:

- **🎨 Thiết kế** (màn hình chính)
  - *Kho vật thể* bên trái: nhân vật đi cảnh, nhân vật nhìn từ trên, phi thuyền bắn đạn, kẻ địch tuần tra / đuổi theo, thiên thạch rơi, bẫy, bộ sinh kẻ địch, nền, bục, bục di chuyển, xu, sao, cờ đích, chữ… (3D: nhân vật 3D, khối, cột, ngọc, cổng đích…). Kéo vào màn chơi, hoặc bấm để thêm vào giữa khung.
  - *Khung màn chơi*: kéo để di chuyển, tay nắm để đổi kích thước và xoay (3D: tay nắm di chuyển / xoay / co giãn, phím W E R), lăn chuột để phóng to, kéo nền để cuộn, hít lưới. Phím tắt: Del xoá, Ctrl+D nhân bản, Ctrl+C / Ctrl+V, Ctrl+Z / Ctrl+Y, mũi tên để nhích, F để vừa khung.
  - *Bảng thuộc tính* bên phải: tên, thẻ (player, enemy…), vị trí, kích thước, hình dạng, màu, vật lý, và **hành vi không cần code**: đi & nhảy, đi 8 hướng, điều khiển 3D, tuần tra, đuổi theo, bay thẳng, xoay, nhấp nhô, nhặt được (cộng điểm), gây sát thương (dẫm đầu để diệt), đích / qua màn, bắn đạn, sinh vật thể, hành vi viết bằng code. Khi không chọn gì: cài đặt màn chơi (kích thước, màu nền, trọng lực, camera) và cả game (số mạng, hiện điểm…).
  - Nhiều màn chơi, thêm / nhân bản / xoá màn.
- **▶ Chơi thử**: chạy game ngay, kèm console báo lỗi và nút “Nhờ AI sửa lỗi”.
- **{ } Code**: xem và sửa file của game (`game.json`, `src/scripts.js`…).

### Nhân vật

- **✏ Vẽ nhân vật**: trình vẽ pixel (bút, tẩy, đổ màu, hút màu, đối xứng, nhiều khung hình cho hoạt ảnh, xem trước, nhân vật mẫu để sửa tiếp). Lưu thành `assets/sprites/<tên>.png`; trong game, hoạt ảnh chạy khi nhân vật di chuyển.
- **⤓ Nhập nhân vật (spritesheet)**: dùng nhân vật tải từ OpenGameArt, Kenney, itch.io, Kaggle…
  - một ảnh có nhiều khung xếp lưới → tự đoán số cột / hàng, bấm vào hàng muốn dùng làm hoạt ảnh;
  - nhiều ảnh khung rời (`idle_1.png`, `idle_2.png`, …) → tự ghép thành dải khung theo đúng thứ tự số.
  - Ghi tác giả và giấy phép; khi xuất game, TG Studio tự tạo `CREDITS.txt` cho tài nguyên CC-BY.
- **📚 Thư viện (Kaggle)**: thư viện dùng chung cho mọi game, nằm ở `Documents/TG Studio/library/`.
  - *Đã tải*: duyệt hàng nghìn nhân vật, chọn nhiều cái rồi đưa vào màn. Bộ có 4 hướng nhìn được ghép tự động thành nhân vật 4 hướng: trong game, nhân vật tự quay mặt theo hướng đi (dùng với hành vi “Đi 8 hướng”). Có thể ghép nhiều ảnh thành hoạt ảnh.
  - *Tìm trên Kaggle*: tìm bộ dữ liệu, xem giấy phép (dùng được / cấm thương mại / chưa rõ), cảnh báo bộ có vẻ chứa nhân vật có bản quyền (Pokémon…), rồi tải về thư viện. Chỉ ảnh và file giấy phép được giữ lại. Bộ công khai tải được không cần tài khoản; khoá Kaggle là tuỳ chọn.
  - Bộ chọn sẵn: `volodymyrpivoshenko/pixel-characters-dataset` (912 nhân vật 4 hướng, CC BY-SA 3.0) và `ayhantasyurt/pixel-art-2dgame-charecter-sprites-idle` (7.596 nhân vật, CC BY-SA 4.0). Tải bằng `npm run library`, hoặc trong app.
  - Tác giả và giấy phép của mọi thứ lấy từ thư viện được tự ghi vào `CREDITS.txt` khi xuất game.
- Mục **Tìm tài nguyên miễn phí** trong kho mở nhanh OpenGameArt, Kenney, itch.io, Kaggle. Luôn xem giấy phép: CC0 dùng tự do, CC-BY phải ghi tên tác giả, CC BY-SA còn yêu cầu chia sẻ phần dùng lại với cùng giấy phép.
- Game 3D: nhập model `.glb` / `.gltf`.

## Trợ lý AI: miễn phí hay trả phí

Mở bằng nút **🤖 Trợ lý AI** (ẩn theo mặc định). AI đọc và sửa chính dữ liệu màn chơi bạn đang thiết kế (`game.json`), nên sau đó bạn vẫn sửa tay tiếp được; mọi thay đổi của AI đều hoàn tác được bằng Ctrl+Z. AI biết bạn đang mở màn nào, chọn vật thể nào; nút 🤖 trong bảng thuộc tính hỏi AI về đúng vật thể đó.

Mở **⚙ Cài đặt AI**, dán API key, bấm **Kiểm tra kết nối**, rồi chọn model ở đầu khung chat. Người dùng trả tiền trực tiếp cho hãng AI.

| Nhà cung cấp | Chi phí | Ghi chú |
|---|---|---|
| Claude (Anthropic) | Trả theo lượng dùng | SDK chính thức của Anthropic, mặc định `claude-opus-5-5`, có chỉnh mức suy luận. |
| ChatGPT / GPT (OpenAI) | Trả theo lượng dùng | |
| Gemini (Google) | Có hạn mức miễn phí | Key lấy ở Google AI Studio. |
| Ollama | Miễn phí, chạy trên máy | Chạy bằng GPU/CPU của máy, không cần mạng. Chọn model hỗ trợ “tools”. |
| OpenRouter | Có model `:free` | Một key cho model của nhiều hãng. |
| Máy chủ tương thích OpenAI | Tuỳ | LM Studio, llama.cpp, vLLM… |

Gói ChatGPT Plus / Claude Pro không kèm quyền dùng API, nên công cụ bên ngoài cần API key riêng.

## Xuất game

Nút **⬇ Xuất game**, chạy hoàn toàn trên máy:

- **Web (HTML5)** dạng .zip hoặc thư mục: đăng lên itch.io, Newgrounds, máy chủ web bất kỳ.
- **Ứng dụng máy tính** cho hệ điều hành đang dùng (khoảng 300 MB).

## GPU

Game và khung thiết kế 3D chạy bằng WebGL trên card đồ hoạ của máy; tên GPU hiện ở thanh dưới tab Chơi thử.
App xin dùng card rời khi máy có hai card (hiệu lực trên Windows và macOS).
Trên Linux với card NVIDIA dùng PRIME, có thể thử: `__NV_PRIME_RENDER_OFFLOAD=1 __GLX_VENDOR_LIBRARY_NAME=nvidia npm start`.

## Cấu trúc mã nguồn

```
resources/tg-runtime/  runtime của game, được chép vào lib/tg/ của mỗi dự án
  catalog.js           danh mục hành vi + vật thể mẫu (dùng chung cho trình thiết kế, runtime và lời dặn AI)
  tg2d.js / tg3d.js    dựng game 2D (Phaser) / 3D (Three.js + cannon-es) từ game.json
  shapes3d.js          hình khối 3D dùng chung
resources/templates/   màn mẫu cho game 2D và 3D
src/main/              tiến trình chính: dự án, máy chủ xem thử, xuất game, cài đặt, AI (ai/)
src/renderer/          giao diện
  js/design/           trình thiết kế: store (dữ liệu + hoàn tác), canvas2d / canvas3d, inspector,
                       palette (kho), sprite-editor (vẽ pixel), sheet-importer (nhập spritesheet)
scripts/               setup, start, kiểm thử tự động
```

## Giới hạn hiện tại

- Chưa có AI tạo ảnh / âm thanh: dùng trình vẽ pixel, nhập tài nguyên có sẵn, hoặc để AI vẽ bằng hình khối / SVG.
- Va chạm 2D dùng hộp chữ nhật không xoay (Arcade Physics); 3D dùng hộp / cầu.
- Chưa có bản đồ ô (tilemap) và hệ thống hội thoại / túi đồ dựng sẵn; có thể viết bằng hành vi code (nhờ Trợ lý AI).
- Xuất ứng dụng máy tính chỉ cho hệ điều hành đang chạy TG Studio. Chưa xuất cho điện thoại.
