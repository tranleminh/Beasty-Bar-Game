# BACKLOG — ĐUA LÊN THIÊN ĐÌNH (BEASTY BAR — TẾT 12 CON GIÁP)

> **Stack:** Vite + React + TypeScript + Tailwind CSS + Framer Motion + Howler.js · Node.js + Express + Socket.io · Vitest · Vercel + Render  
> **Kiến trúc:** Monorepo (`shared` / `server` / `client`) + Theme-Agnostic Role IDs + Display Keys ([Xem PROJECT_OVERVIEW.md](./PROJECT_OVERVIEW.md))  
> **Ký hiệu trạng thái:** `[ ]` Chưa làm · `[~]` Đang làm · `[x]` Đã hoàn thành & verify

---

## 📊 Bảng Tổng Quan Tiến Độ (Roadmap Summary)

| Epic | Mục tiêu ngắn | Trạng thái | Tiến độ |
| :--- | :--- | :--- | :---: |
| **Epic 0** | Cài đặt môi trường, Monorepo & Walking Skeleton | ✅ Hoàn thành | 4 / 4 |
| **Epic 1** | Core Game Engine (bộ luật 12 con giáp thuần TS) | ✅ Hoàn thành | 5 / 5 |
| **Epic 2** | Theme Pack `tet_zodiac`, Pixel Art & Âm thanh 8-bit | ✅ Hoàn thành | 4 / 4 |
| **Epic 3** | Bàn chơi Responsive, Tương tác & Animation Queue (Local) | ✅ Hoàn thành | 4 / 4 |
| **Epic 4** | Multiplayer Online Real-time, Lobby & Reconnect 60s | ✅ Hoàn thành | 4 / 4 |
| **Epic 5** | Tối ưu Mobile, Bí Kíp (?) & Deploy Production | ✅ Hoàn thành | 3 / 3 |
| **Epic 6** | Quick Wins, Pop-up chuyển pha & Tối ưu iOS Safari (v1.1) | ✅ Hoàn thành *(6.3 dời sang Epic 9)* | 3 / 3 |
| **Epic 7** | Mở rộng lõi 2–4 người chơi (`@game/shared`, `server`, `client`) (v1.2) | ✅ Hoàn thành | 3 / 3 |
| **Epic 8** | Hệ thống Display Keys, Văn bản chiêu & Rework Hand Deck (v1.3) | 🚧 Đang làm | 2 / 3 |
| **Epic 9** | Đại tu mỹ thuật 32-bit, Đổi bảng màu (6.3), Trang trí Tết & VFX (v2.0) | 📋 Kế hoạch | 0 / 4 |
| **Tổng** | **Toàn dự án** | **🚧 Đang phát triển v1.3** | **32 / 37** |

---

## 📌 Quy Ước Cập Nhật Backlog (Dành cho Team 3 Người)

1. **Nhận ticket:** Chọn 1 ticket `[ ]`, tạo nhánh mới từ `main` theo **Nhánh gợi ý** dưới tiêu đề ticket (ví dụ `feat/ticket-8.3-rework-hand-deck`), sau đó sửa trạng thái thành `[~]` và điền tên vào `Người phụ trách`.
2. **Hoàn tất & Merge PR:** Trước khi mở PR về `main`, chạy đủ `npm run test:shared`, `npm run typecheck`, `npm run build:client`. Khi ticket đã đạt toàn bộ **AC**, đánh dấu `[x]` trong `BACKLOG.md` **ngay trong chính PR đó** để khi merge vào `main`, tiến độ backlog luôn khớp với code thực tế.
3. **Không sửa nhầm ticket đã chốt:** Ticket `[x]` chỉ mở lại hoặc tạo ticket `fix/...` mới nếu phát sinh bug mới.

---

## EPIC 0: INSTALLATION & TECH PREP (CÀI ĐẶT MÔI TRƯỜNG & NỀN TẢNG)

> **Mục tiêu:** Cài đủ công cụ, dựng khung Monorepo và test kết nối mạng giữa PC và điện thoại trước khi viết luật game.

- [x] **Ticket 0.1: Cài đặt Công cụ & Tạo Tài khoản Cloud**
  - **Spec:**
    1. Cài IDE: Cursor hoặc VS Code.
    2. Cài Extension cho IDE: Tailwind CSS IntelliSense, ESLint, Prettier.
    3. Cài Node.js bản LTS (v20 hoặc v22) và Git trên máy.
    4. Tạo tài khoản miễn phí: GitHub, Vercel (host client), Render (host server).
    5. Tạo 1 repository trống trên GitHub (VD: `zodiac-bar-game`).
  - **Verify (Terminal):** `node -v`, `npm -v`, `git -v`
  - **AC:**
    - Cả 3 lệnh đều trả về số phiên bản (Node >= 20).
    - Đã clone được repo trống về máy và mở lên trong IDE.

- [x] **Ticket 0.2: Khởi tạo Cấu trúc Monorepo (`npm workspaces`)**
  - **Spec:**
    - Tạo cấu trúc thư mục gốc:
      - `package.json` (khai báo `workspaces: ["shared", "server", "client"]`)
      - `shared/` (chứa types, Role IDs, Game Engine thuần TS)
      - `server/` (chứa Node.js + Express + Socket.io)
      - `client/` (chứa Vite + React + TS)
      - `.gitignore` (bỏ qua `node_modules`, `dist`, `.env`)
    - Cấu hình TypeScript để cả `client` và `server` import trực tiếp được code từ gói `@game/shared`.
  - **Verify:** Tạo 1 hằng số test trong `shared` (VD: `export const GAME_VERSION = "0.1"`) và import thành công ở cả `client` lẫn `server` không báo lỗi đỏ.
  - **AC:**
    - Chạy `npm install` ở thư mục gốc hoàn tất sạch sẽ.
    - Cấu trúc 3 thư mục rõ ràng, TypeScript nhận diện được `@game/shared`.

- [x] **Ticket 0.3: Cài đặt Dependencies cho từng Workspace**
  - **Spec:**
    - Trong `shared`: cài `typescript`, `vitest` (chạy test luật game).
    - Trong `server`: cài `express`, `socket.io`, `cors`, `tsx` (chạy TS trực tiếp), `@types/express`, `@types/cors`.
    - Trong `client`: cài `react`, `react-dom`, `framer-motion`, `howler`, `@types/howler`, `socket.io-client`, `tailwindcss`.
    - Thêm font chữ pixel hỗ trợ tiếng Việt (`VT323`) và class CSS `image-rendering: pixelated`.
  - **Verify:** Chạy `npm run dev` cho cả server (cổng `3001`) và client (cổng `5173`); chạy `npm test` trong `shared` (1 test mẫu pass).
  - **AC:**
    - Client mở lên trên trình duyệt không lỗi console.
    - Server khởi động và in dòng log lắng nghe cổng `3001`.

- [x] **Ticket 0.4: Walking Skeleton (Test Socket.io & Deploy Thử)**
  - **Spec:**
    - Tạo nút "Ping Server" trên client gửi sự kiện `ping` qua Socket.io; server nhận và trả lại `pong` kèm timestamp.
    - Push code lên GitHub, kết nối Render (deploy `server`) và Vercel (deploy `client`).
    - Cấu hình biến môi trường `VITE_SERVER_URL` trên Vercel trỏ tới link Render.
  - **Verify:** Mở link Vercel bằng cả PC và điện thoại (4G hoặc Wi-Fi), bấm "Ping Server".
  - **AC:**
    - Cả PC và điện thoại đều nhận được phản hồi "Pong" từ server Render.
    - Push commit lên GitHub -> Vercel và Render tự build lại.

> **CHECKPOINT EPIC 0:** Môi trường local chạy ổn, 2 thiết bị nói chuyện được với server trên Internet qua Socket.io. Sẵn sàng viết logic game.

---

## EPIC 1: CORE GAME ENGINE (BỘ LUẬT 12 CON GIÁP — THUẦN TYPESCRIPT)

> **Mục tiêu:** Xây dựng bộ luật hoàn chỉnh trong `shared/`, không phụ thuộc UI, trả về chuỗi `events[]` để phục vụ animation ở Epic 3.

- [x] **Ticket 1.1: Định nghĩa Data Model, Role IDs & Animation Events**
  - **Spec:**
    - Khai báo đủ 12 Role ID chuẩn (theme-agnostic): `12_apex` (Thìn), `11_charger` (Sửu), `10_predator` (Dần), `09_sorter` (Tị), `08_stepper` (Mùi), `07_blocker` (Ngọ), `06_reverser` (Hợi), `05_mimic` (Mão), `04_swarm` (Thân), `03_jumper` (Tuất), `02_banisher` (Dậu), `01_disruptor` (Tí).
    - Định nghĩa `GameState`: `deck` mỗi người (12 lá), `hand` (tối đa 4 lá), `queue` (hàng chờ 0..5 con), `gateZone` (đã vào cổng), `banishedZone` (bị loại), `currentTurn`, `winner`.
    - Định nghĩa `GameEvent[]` (Animation Queue): `CARD_PLAYED`, `MOVE_POSITION`, `SKIP_OVER`, `BANISH`, `BLOCKED`, `REVERSE_QUEUE`, `SORT_QUEUE`, `MIMIC_TRANSFORM`, `ENTER_GATE`, `KICK`, `DRAW_CARD`, `GAME_OVER`.
  - **Verify:** Chạy `npx tsc --noEmit` trong `shared`.
  - **AC:** Không lỗi biên dịch TypeScript; mọi trạng thái đều serialize sang JSON được.

- [x] **Ticket 1.2: Luồng Lượt Chơi Cơ Bản & Kiểm Tra Hàng Chờ 5 Ô**
  - **Spec:**
    - Khởi tạo ván đấu (xáo 12 lá mỗi người, chia 4 lá lên tay).
    - Xử lý 4 pha của 1 lượt theo đúng thứ tự luật Beasty Bar:
      - Pha 1: Đánh 1 lá vào cuối hàng chờ + kích hoạt năng lực tức thời.
      - Pha 2: Kích hoạt năng lực lặp lại (Recurring) từ đầu hàng -> cuối hàng.
      - Pha 3: Kiểm tra hàng chờ -> nếu đủ 5 con: 2 con đầu vào cổng ghi điểm, 1 con cuối bị đẩy sang khu bị loại (còn lại 2 con ở giữa).
      - Pha 4: Rút thêm 1 lá (nếu bộ bài còn), đổi lượt.
    - Xác định điều kiện kết thúc ván & tính điểm (số con vào cổng, phụ điểm nếu hòa theo quy tắc điểm chuẩn).
  - **Verify:** Chạy Unit Test (`vitest`) cho các case: đánh bài, đủ 5 con tự động đẩy 2 đầu/1 cuối, hết bài tính thắng thua.
  - **AC:** 100% unit test cho luồng cơ bản pass; sinh đúng danh sách `events[]`.

- [x] **Ticket 1.3: Năng Lực Tức Thời Không Cần Chọn Mục Tiêu (6 con)**
  - **Spec:**
    - `12_apex` (Thìn): Nếu đã có `12_apex` trong hàng -> tự bị loại; ngược lại loại toàn bộ `04_swarm` (Khỉ) và bay thẳng lên vị trí đầu hàng.
    - `09_sorter` (Tị): Sắp xếp lại toàn bộ hàng theo sức mạnh giảm dần (con cùng sức mạnh giữ nguyên thứ tự tương đối ban đầu).
    - `06_reverser` (Hợi): Đảo ngược hoàn toàn thứ tự hàng chờ.
    - `04_swarm` (Thân): Nếu chỉ có 1 mình -> không làm gì; nếu có >= 2 con `04_swarm` trong hàng -> loại toàn bộ `12_apex` & `11_charger`, rồi các con `04_swarm` leo lên đầu hàng (con mới đánh đứng đầu nhất).
    - `01_disruptor` (Tí): Loại tất cả các con thuộc 2 mức sức mạnh cao nhất hiện có trong hàng (không tự loại `01_disruptor`).
    - `07_blocker` (Ngọ): Nội tại đứng chặn `11_charger` và `10_predator`.
  - **Verify:** Viết Unit Test cho từng con, bao gồm edge cases (hàng chỉ có 1 con, có 2 con cùng sức mạnh cao nhất khi gặp `01_disruptor`, 2 con `12_apex`).
  - **AC:** Mọi unit test pass; thứ tự `events[]` khớp đúng diễn biến thực tế.

- [x] **Ticket 1.4: Năng Lực Lặp Lại Mỗi Lượt (3 con Recurring)**
  - **Spec:**
    - `11_charger` (Sửu): Mỗi lượt đẩy lên phía trước vượt qua mọi con yếu hơn, chỉ dừng lại khi gặp con bằng/mạnh hơn hoặc gặp `07_blocker` (Ngọ).
    - `10_predator` (Dần): Mỗi lượt loại bỏ mọi con yếu hơn đứng ngay phía trước nó, dừng lại khi gặp con bằng/mạnh hơn hoặc gặp `07_blocker` (Ngọ).
    - `08_stepper` (Mùi): Lưu ý luật gốc -> **không** kích hoạt ở lượt vừa mới đánh xuống; từ các lượt sau trở đi, nhảy lên 1 bậc nếu con đứng ngay trước yếu hơn nó.
    - Thứ tự kích hoạt ở Pha 2: quét từ đầu hàng về cuối hàng; mỗi con chỉ kích hoạt tối đa 1 lần trong Pha 2 (tránh lặp vô hạn khi đổi chỗ).
  - **Verify:** Unit Test tình huống phức tạp: `10_predator` bị `07_blocker` chặn; `08_stepper` vừa ra sân đứng yên, sang lượt đối thủ mới nhảy lên.
  - **AC:** Toàn bộ test recurring pass, không có vòng lặp vô hạn.

- [x] **Ticket 1.5: Năng Lực Cần Người Chơi Chọn Mục Tiêu (3 con Interactive)**
  - **Spec:**
    - Thiết kế input bổ sung `ActionPayload` cho bước đánh bài:
      - `03_jumper` (Tuất): Người chơi chọn nhảy 1 hay 2 bước về phía trước (bất kể sức mạnh con phía trước).
      - `02_banisher` (Dậu): Người chơi chọn 1 con bất kỳ trong hàng để đuổi.
      - `05_mimic` (Mão): Người chơi chọn 1 con khác đang có trong hàng để mượn chiêu (kèm sub-payload nếu mượn chiêu của `03_jumper` / `02_banisher`). Nếu mượn chiêu recurring (Sửu/Dần/Mùi), thực hiện ngay trong lượt này (tính theo sức mạnh của con bị mượn chiêu), sau đó trở về rank 5 và không lặp lại ở các lượt sau.
    - Validation: nếu hàng trống không có mục tiêu hợp lệ, cho phép đánh bài bình thường không cần chọn mục tiêu.
  - **Verify:** Unit Test các case khó nhất: Mão nhại Thìn (gặp Thìn có sẵn), Mão nhại Hổ (ăn được con yếu hơn Hổ), Mão nhại Dậu (phải chọn thêm mục tiêu đuổi).
  - **AC:** Toàn bộ bộ test 12 con giáp pass; chạy được 1 ván giả lập ngẫu nhiên 100 lần bằng script tự động không crash.

> **CHECKPOINT EPIC 1:** Chạy `npm test` trong `shared` báo toàn bộ test xanh. Luật chơi đã chuẩn, sẵn sàng ghép đồ họa và multiplayer.

---

## EPIC 2: PIXEL ART ASSETS & THEME PACK (`tet_zodiac`)

> **Mục tiêu:** Thiết lập cấu trúc Theme Pack để dễ đổi skin và tạo bộ sprite pixel art cho 12 con giáp + nền Cổng Nam Thiên Môn + âm thanh 8-bit.

- [x] **Ticket 2.1: Khởi tạo Theme System & Theme Tạm (`placeholder`)**
  - **Spec:**
    - Tạo thư mục `client/public/themes/placeholder/` và file `theme.json` chứa metadata: tên hiển thị, mô tả năng lực ngắn gọn (1 dòng), màu đại diện, tên khu vực.
    - Tạo component `<AnimalSprite roleId="..." state="idle|action" />` tự động đọc cấu hình từ `currentTheme`.
    - Tạo sẵn khung cấu trúc cho `client/public/themes/tet_zodiac/theme.json` với đủ tên 12 con giáp, lời mô tả chiêu theo bối cảnh Tết.
  - **Verify:** Mở trang test component hiển thị đủ 12 thẻ bài từ `theme.json`; đổi biến theme sẽ đổi chữ/màu ngay lập tức.
  - **AC:** Đổi theme không cần sửa code logic; không có tên con vật nào bị hardcode trong component.

- [x] **Ticket 2.2: Thiết kế Bảng Màu & Quy Chuẩn Sprite Sheet**
  - **Spec:**
    - Chốt kích thước chuẩn mỗi frame: `48x48 px` (hoặc `32x32 px`), nền trong suốt (PNG), phong cách pixel art có viền đen/nâu đậm (outline) để nổi bật trên nền Tết.
    - Quy ước bố cục 1 file sprite sheet ngang (horizontal strip) cho mỗi con: Frame 1-2 `Idle` (đứng thở/nhún nhẹ), Frame 3-4 `Action` (ra chiêu/gầm/nhảy/đeo mặt nạ/ném pháo).
    - Phân biệt người chơi bằng vòng hào quang/viền màu phe.
  - **Verify:** Xuất thử file `12_apex.png` (Rồng) chạy thử animation CSS trên trình duyệt, kiểm tra không bị mờ (`pixelated` sắc nét).
  - **AC:** File sprite mẫu chạy mượt 2 trạng thái `idle` và `action`, không bị giật khung hình (lệch tâm).

- [x] **Ticket 2.3: Sản xuất Bộ Sprite 12 Con Giáp (`tet_zodiac`)**
  - **Spec:**
    - Hoàn thiện đủ 12 file PNG đặt đúng tên Role ID trong `client/public/themes/tet_zodiac/sprites/`: `12_apex.png` .. `01_disruptor.png`.
    - Tạo thêm các hiệu ứng pixel nhỏ (VFX): khói pháo nổ, tia sét/bụi chạy, dấu X bị chặn, khung mặt nạ (`firecracker`, `dust_spark`, `blocked`, `mask`).
  - **Verify:** Mở trang Sprite Gallery (`/dev/gallery`) xem cả 12 con giáp cùng nhún nhảy và bấm nút test chiêu của từng con.
  - **AC:** Đủ 12 sprite sắc nét, đồng nhất kích thước, nền trong suốt sạch sẽ, nhìn rõ phân biệt giữa các con trên màn hình điện thoại.

- [x] **Ticket 2.4: Nền Bàn Chơi Tết & Bộ Âm Thanh 8-bit**
  - **Spec:**
    - Vẽ/ghép ảnh pixel cho: Cổng Nam Thiên Môn (`gate_heaven.png`), Con đường mây (`queue_path.png`), Vực Hạ Giới (`banished_abyss.png`), Lưng lá bài (`card_back.png`).
    - Tạo bộ 8 hiệu ứng âm thanh 8-bit (`card_play`, `jump`, `impact`, `firecracker`, `rooster_banish`, `kick_thunder`, `enter_gate`, `victory`) tích hợp vào `Howler.js` kèm nút tắt/mở âm thanh (Mute) và Adaptive BGM 3 pha.
  - **Verify:** Vào `/dev/gallery` bấm nghe thử từng hiệu ứng âm thanh trên cả PC và Safari/Chrome điện thoại.
  - **AC:** Âm thanh phát được sau cú chạm đầu tiên của người dùng (đúng quy định autoplay của trình duyệt di động).

> **CHECKPOINT EPIC 2:** Trang `/dev/gallery` hiển thị đầy đủ 12 con giáp cử động sống động, nền Tết hài hòa, âm thanh 8-bit phát chuẩn.

---

## EPIC 3: BÀN CHƠI PIXEL ART & ANIMATION ENGINE (CHƠI LOCAL)

> **Mục tiêu:** Chơi được hoàn chỉnh 1 ván trên 1 máy (Pass & Play / tự đấu) với đầy đủ animation mượt mà theo `events[]`.

- [x] **Ticket 3.1: Dựng Bố Cục Bàn Chơi Responsive (PC & Mobile)**
  - **Spec:**
    - Xây dựng màn hình bàn chơi gồm 4 khu vực: Thanh trên (lượt hiện tại, tốc độ `1x/1.5x`, Bí Kíp, Mute), Sân khấu giữa (Khu bị loại [Trái] ← 5 Ô Hàng Chờ → Cổng ghi điểm [Phải]), Khu vực dưới (4 lá bài trên tay + số lá còn lại trong bộ), và Popup xem chi tiết (chạm giữ trên mobile hoặc di chuột/bấm `?`).
    - Đảm bảo trên điện thoại màn hình dọc không bị tràn ngang hay phải cuộn.
  - **Verify:** Kiểm tra trong Chrome DevTools ở các cỡ: Desktop (`1440px`), iPhone SE (`375x667`), iPhone 14/Android (`390x844`).
  - **AC:** Đủ 5 ô hàng chờ và 4 lá bài hiển thị gọn gàng trong 1 khung màn hình, chữ số sức mạnh (1–12) đọc rõ ràng.

- [x] **Ticket 3.2: Tương Tác Đánh Bài & Chọn Mục Tiêu (Interactive Cards)**
  - **Spec:**
    - Chạm/click vào 1 lá trên tay -> nổi lên + hiện nút xác nhận đánh.
    - Nếu là `03_jumper` (Chó): hiện popup 2 nút `[Nhảy 1 ô]` / `[Nhảy 2 ô]`.
    - Nếu là `02_banisher` (Gà) hoặc `05_mimic` (Mèo): làm sáng các con hợp lệ trong hàng chờ kèm dòng nhắc chọn mục tiêu; Mão nhại Gà hoặc Chó -> hiện tiếp bước chọn phụ.
  - **Verify:** Test chọn và hủy chọn (Cancel) cho tất cả 12 lá bài ở chế độ Local.
  - **AC:** Không thể gửi nước đi sai luật; người dùng có thể hủy chọn trước khi xác nhận đánh.

- [x] **Ticket 3.3: Trình Phát Animation Tuần Tự (`Event Queue Player`)**
  - **Spec:**
    - Xây dựng hook `useAnimationPlayer`: đọc lần lượt từng event từ Engine, khóa thao tác input trong lúc đang diễn hoạt, phát lần lượt di chuyển (`Framer Motion` `layoutId`), ra chiêu (`action` + rung màn hình / khói pháo / mặt nạ), bị loại / vào cổng.
    - Hỗ trợ hệ số tốc độ (`1x`: bình thường, `1.5x`: nhanh).
  - **Verify:** Tạo kịch bản combo dài (`combo_7`, `combo_tiger`) trong Sandbox và quan sát từng bước diễn ra rõ ràng.
  - **AC:** Các hành động diễn ra tuần tự dễ theo dõi, không bị chồng chéo animation hay kẹt khóa input sau khi kết thúc chuỗi.

- [x] **Ticket 3.4: Màn Hình Kết Thúc Ván & Thống Kê**
  - **Spec:**
    - Khi hết bài cả 2 bên, hiện `GameOverModal`: Ai thắng, danh sách các thẻ đã vào được cổng của từng người, tổng điểm và nút "Chơi lại".
  - **Verify:** Chơi trọn vẹn 1 ván từ đầu đến hết 12 lá ở chế độ Local.
  - **AC:** Tính điểm khớp Engine, bấm "Chơi lại" reset sạch trạng thái ván mới.

> **CHECKPOINT EPIC 3:** Chơi trọn vẹn 1 ván Local trên cả PC và giả lập Mobile; animation 12 con giáp chạy mượt, không lỗi hiển thị hay kẹt lượt.

---

## EPIC 4: MULTIPLAYER ONLINE 1v1 (PHÒNG RIÊNG REAL-TIME)

> **Mục tiêu:** Người chơi trên các thiết bị khác nhau tạo phòng, vào phòng bằng mã hoặc link và chơi trọn vẹn 1 ván online không gian lận.

- [x] **Ticket 4.1: Quản Lý Phòng Chơi trên Server (`In-Memory Room Manager`)**
  - **Spec:**
    - Server lưu danh sách phòng trong RAM (`Map<roomCode, Room>`).
    - Sự kiện Socket.io: `create_room` (tạo mã phòng 4 ký tự), `join_room`, `rematch`.
    - Tự dọn dẹp phòng trống sau 30 phút không hoạt động để tránh tràn RAM (`ROOM_TTL_MS`).
  - **Verify:** Mở 2 tab trình duyệt khác nhau: Tab 1 tạo phòng lấy mã, Tab 2 nhập mã và vào đúng phòng đó.
  - **AC:** Báo lỗi rõ ràng khi nhập sai mã hoặc phòng đã đầy.

- [x] **Ticket 4.2: Server-Authoritative Engine & Bảo Mật Bài Trên Tay**
  - **Spec:**
    - Server chạy toàn bộ Engine từ `@game/shared`. Client chỉ gửi ý định `play_card(cardId, action)`.
    - Viết hàm `sanitizeStateForPlayer(gameState, viewerId)`: ẩn hoàn toàn bài trên tay và thứ tự bộ bài của đối thủ (chỉ gửi số lượng lá còn lại) để không soi được qua DevTools Network.
    - Khi nước đi hợp lệ, server phát đồng thời `turn_resolved` chứa `events[]` và `sanitizedState` riêng cho từng người chơi.
  - **Verify:** Mở Network -> WS trong Chrome DevTools khi đang đấu 2 tab, kiểm tra payload gửi về không chứa bài của người khác.
  - **AC:** Tuyệt đối không lộ bài đối thủ trong WebSocket payload; gửi nước đi khi không phải lượt mình bị server từ chối.

- [x] **Ticket 4.3: Giao Diện Sảnh Chờ (`Lobby`) & Link Mời Nhanh**
  - **Spec:**
    - Màn hình chính: Nhập biệt danh -> nút `[Tạo Phòng Mới]` và `[Nhập Mã Phòng]`.
    - Phòng chờ: hiển thị mã phòng to rõ, nút "Copy Link Mời" (`?room=XXXX` tự điền mã), nút chơi thử Local cho ai muốn tập trước.
  - **Verify:** Tạo phòng ở Tab 1 -> Copy link mời -> dán vào Tab 2 (ẩn danh).
  - **AC:** Tab 2 tự nhận mã phòng từ URL, chỉ cần nhập tên và bấm Vào Phòng.

- [x] **Ticket 4.4: Xử Lý Rớt Mạng / Tải Lại Trang (`Basic Reconnect`)**
  - **Spec:**
    - Lưu `playerToken` và `roomCode` vào `sessionStorage` của trình duyệt.
    - Nếu người chơi lỡ F5 hoặc chuyển app trên điện thoại quay lại trong vòng 60 giây, client tự gửi `reconnect_room` để đồng bộ lại trạng thái bàn chơi hiện tại.
    - Hiện biểu ngữ nhỏ "Đang kết nối lại..." nếu đối thủ tạm mất mạng.
  - **Verify:** Đang chơi giữa ván trên điện thoại -> bấm Refresh hoặc tắt màn hình 10 giây rồi mở lại.
  - **AC:** Người chơi quay lại đúng ván đang đánh, không bị đá ra sảnh.

> **CHECKPOINT EPIC 4:** Người chơi trên 2 trình duyệt hoàn thành trọn vẹn 1 ván online + bấm Rematch chơi tiếp ván 2 trơn tru.

---

## EPIC 5: TỐI ƯU MOBILE, DEPLOY PRODUCTION & PLAYTEST

> **Mục tiêu:** Hoàn thiện trải nghiệm trên điện thoại thật và chơi thử ngoài mạng thật.

- [x] **Ticket 5.1: Tối Ưu Cảm Ứng Mobile & Lỗi Trình Duyệt Di Động**
  - **Spec:**
    - Xử lý chiều cao màn hình chuẩn trên iOS Safari / Android Chrome bằng `100dvh` (`.app-screen-locked`, `.safe-top`, `.safe-bottom`).
    - Chặn zoom nhầm khi bấm liên tiếp (`touch-action: manipulation`), chặn bôi đen chữ (`select-none`, `.touch-card`) trên thẻ bài.
    - Thêm banner chờ (`ServerWakeupBanner`) nếu server Render free tier đang thức dậy.
  - **Verify:** Test trên ít nhất 1 máy iPhone (Safari) và 1 máy Android (Chrome).
  - **AC:** Không bị thanh cuộn thừa, chạm giữ xem luật thú hoạt động nhạy, không bị phóng to màn hình ngoài ý muốn.

- [x] **Ticket 5.2: Hướng Dẫn Luật Chơi Nhanh (`In-Game Cheatsheet`)**
  - **Spec:**
    - Thêm nút `?` ở góc màn hình mở popup `CheatsheetModal`: liệt kê nhanh thứ tự sức mạnh `12 -> 1`, mô tả chiêu cho từng con + tóm tắt luật 5 ô (2 vào, 1 loại).
  - **Verify:** Người mới mở popup đọc và hiểu cách đánh.
  - **AC:** Popup mở/đóng mượt ngay giữa trận mà không làm mất trạng thái đang chọn.

- [x] **Ticket 5.3: Deploy Bản Chính Thức & Playtest 1v1 Thực Tế**
  - **Spec:**
    - Kiểm tra biến môi trường production, cấu hình CORS trên Render chỉ cho phép domain Vercel (`CORS_ORIGIN`).
    - Mời bạn bè chơi thử các ván hoàn chỉnh trên PC & 4G và ghi nhận phản hồi cho v1.1+.
  - **Verify:** Hoàn thành 2 ván đấu thực tế không crash server, hai bên thấy cùng 1 kết quả bàn chơi ở mọi lượt.
  - **AC:** Bản MVP online sẵn sàng chia sẻ cho nhóm bạn chơi thử.

---

## EPIC 6: QUICK WINS, TÔNG MÀU SÂN KHẤU & TỐI ƯU HIỆU NĂNG (v1.1)

> **Lưu ý:** **Ticket 6.3** *(Đổi bảng màu tổng thể)* đã được dời sang **Epic 9** để đồng bộ với bộ đồ họa 32-bit vẽ tay.

- [x] **Ticket 6.1: Đổi Thứ Tự Animation Khi Đầy Hàng Chờ (5 Ô)**
  - **Spec:**
    - Cập nhật lại trình tự diễn hoạt trong `useAnimationPlayer.ts` khi hàng chờ chạm mốc 5 ô:
      1. 2 con đầu (`#1`, `#2`) bay vào cổng ghi điểm trước.
      2. Giữ nguyên vị trí 3 con còn lại trong tích tắc để NPC cửa sau đẩy con cuối (`#5`) xuống khu bị loại tại chỗ.
      3. Sau khi con `#5` bị loại, 2 con giữa (`#3`, `#4`) mới trượt mượt lên chiếm ô `#1`, `#2`.
  - **Verify:** Vào chế độ Sandbox (hoặc trận thường) tạo tình huống đầy 5 ô và quan sát ở cả tốc độ `1x` lẫn `1.5x`.
  - **AC:** Thứ tự diễn hoạt đúng chuẩn: 2 con đầu vào -> con `#5` bị loại -> 2 con còn lại tiến lên, không bị lệch ô hay chồng sprite tại ô `#1`.

- [x] **Ticket 6.2: Effect & Text Pop-up Chuyển Giai Đoạn (`Mid` / `Late` Game)**
  - **Spec:**
    - Thêm hiệu ứng banner/pop-up chữ nổi nhanh (`StageTransitionBanner`, không chặn thao tác đánh bài) đồng bộ đúng thời điểm nhạc nền chuyển pha (`Mid Game` và `Late Game`).
    - Chuyển điều kiện tính giai đoạn (`client/src/utils/gameStage.ts`) từ số lá cố định sang tỷ lệ tổng số bài đầu ván (`<= 2/3` cho Mid, `<= 1/3` cho Late) để tương thích sẵn khi lên 4 người chơi.
  - **Verify:** Chơi 1 ván từ đầu tới cuối và quan sát 2 mốc chuyển giai đoạn trên cả PC và Mobile.
  - **AC:** Banner xuất hiện khớp nhịp nhạc chuyển pha, chữ rõ ràng, không làm xê dịch chiều cao bàn chơi (`100dvh`) và không chặn click/chạm.

- [x] **Ticket 6.4: Tối Ưu Hiệu Năng & Chống Nóng Máy Trên Mobile (iOS Safari)**
  - **Spec:**
    - Chuyển hoạt ảnh lặp (`idle`/`action`) của `AnimalSprite` và `NpcSprite` từ `setInterval` + React state re-render sang CSS `@keyframes` (`steps()` trên GPU compositor) để triệt tiêu hàng chục lần re-render thừa mỗi giây.
    - Rà soát và giảm các hiệu ứng CSS nặng trên màn hình Retina (3x DPR) của iOS Safari như `drop-shadow(...)` động, `blur`, và `animate-pulse` chạy liên tục.
    - Tối ưu `bgmEngine.ts` (Web Audio API): đảm bảo `AudioContext.suspend()` khi tắt tiếng hoặc ẩn tab, dọn sạch node âm thanh sau khi phát xong, tái sử dụng 1 `AudioBuffer` noise và giữ `SCHEDULER_INTERVAL_MS = 60`.
    - Bọc `React.memo` cho các component render nhiều (`HandCard`, `QueueSlotCard`) và thiết lập quy chuẩn nén ảnh (`client/public/themes/ASSET_GUIDELINES.md`) làm nền cho bộ asset 32-bit ở Epic 9.
  - **Verify:** Chơi liên tục 2–3 ván (khoảng 10–15 phút) trên iPhone Safari và kiểm tra bằng Safari Web Inspector nếu có.
  - **AC:** Máy mát hơn rõ rệt khi chơi liên tục trên iOS Safari, tốc độ khung hình mượt ổn định, không còn re-render React liên tục khi bàn chơi đang đứng yên.

> **CHECKPOINT EPIC 6:** Chơi trọn vẹn 2 ván online liên tiếp trên iPhone Safari, kiểm tra animation đầy hàng mới, 2 pop-up chuyển giai đoạn và độ ấm máy.

---

## EPIC 7: MỞ RỘNG LÕI 2–4 NGƯỜI CHƠI (v1.2)

- [x] **Ticket 7.1: Mở Rộng Game Engine & Bảo Mật Cho 2–4 Người Chơi (`@game/shared`)**
  - **Spec:**
    - Mở rộng `PlayerId` hỗ trợ `p1`, `p2`, `p3`, `p4` (dùng mảng `playerOrder` động cho ván 2, 3 hoặc 4 người).
    - Cập nhật vòng xoay lượt (`currentTurn`), chia bài, tính điểm `calculateScores` (xử lý hòa nhiều người) và hàm `sanitizeStateForPlayer` ẩn bài trên tay của tất cả các đối thủ còn lại.
    - Bổ sung unit test cho ván 3 người và 4 người.
  - **Verify:** Chạy `npm run test:shared` và kiểm tra payload JSON của `sanitizeStateForPlayer` trong ván 4 người.
  - **AC:** Engine chạy ổn định cho 2, 3 và 4 người chơi; tuyệt đối không lộ bài tay hay thứ tự deck của bất kỳ đối thủ nào khác.

- [x] **Ticket 7.2: Nâng Cấp Room Manager & Phòng Chờ 2–4 Người (`server` & `Lobby`)**
  - **Spec:**
    - Cho phép tối đa 4 người vào cùng 1 phòng qua mã 4 ký tự / Link Mời.
    - Đổi cơ chế bắt đầu trận: Chủ phòng (Host) có nút `[Bắt đầu trận]` (`start_game`) khi phòng có từ 2 đến 4 người.
    - Cập nhật cơ chế biểu quyết `rematch` (đồng thuận tất cả người đang online trong phòng) và `reconnect_room` (giữ chỗ 60s) cho tối đa 4 ghế.
  - **Verify:** Mở 4 tab trình duyệt (1 tab tạo phòng, 3 tab vào phòng qua link mời), chủ phòng bấm Bắt đầu, thử F5 ở 1 tab bất kỳ giữa trận.
  - **AC:** Phòng 2–4 người vận hành trơn tru; người thứ 5 nhập mã nhận báo lỗi `ROOM_FULL`; F5 quay lại đúng ghế và đúng tay bài.

- [x] **Ticket 7.3: Giao Diện Bàn Chơi & Bảng Tổng Kết 2–4 Người (`client`)**
  - **Spec:**
    - Thiết kế bảng 4 màu phe phân biệt rõ ràng (`client/src/utils/playerColors.ts`: Đỏ son, Xanh ngọc, Vàng cam, Tím mộng).
    - Thiết kế dải thông tin đối thủ (`OpponentStrip`) phía trên sân khấu hiển thị gọn 1–3 đối thủ (tên, màu phe, số bài tay/deck, điểm hiện tại, trạng thái tới lượt / mất mạng) không làm tràn khung `100dvh` trên Mobile.
    - Cập nhật `GameOverModal` hiển thị bảng xếp hạng 2–4 người gọn gàng.
  - **Verify:** Test ván 3 người và 4 người trên PC và giả lập/máy thật iPhone SE (`375x667`).
  - **AC:** Không có thanh cuộn thừa, nhìn lướt biết ngay đang tới lượt ai và mỗi con thú trong hàng chờ thuộc về người chơi nào.

> **CHECKPOINT EPIC 7:** Tổ chức playtest thực tế 1 ván 3–4 người online qua mạng thật, đảm bảo đồng bộ state và điểm số chính xác trên cả 4 máy.

---

## EPIC 8: DISPLAY KEYS ĐA THEME, VĂN BẢN & REWORK HAND DECK (v1.3)

- [x] **Ticket 8.1: Xây Dựng Hệ Thống Display Keys Đa Theme**
  - **Spec:**
    - Tách bạch hoàn toàn dữ liệu cơ chế (`ANIMAL_ROLE_SPECS` trong `@game/shared`) khỏi lớp văn bản hiển thị.
    - Định nghĩa hệ thống Display Keys chuẩn hóa (`client/src/theme/types.ts`, `defaultStrings.ts`, `strings.json` cho từng theme): tên khu vực, tên thú, tên kỹ năng (`abilityName`), mô tả ngắn (`shortDesc`), mô tả chi tiết (`detailDesc`), text pop-up giai đoạn và mẫu câu nhật ký sự kiện; kết hợp component `<AbilityDescription />`.
    - Đảm bảo đổi giữa các theme (`tet_zodiac` và `placeholder`) tự động đổi toàn bộ câu chữ theo đúng ngữ cảnh theme đó.
  - **Verify:** Chuyển qua lại giữa các theme trong lúc đang ở Sảnh Chờ / Bàn Chơi / Gallery, kiểm tra toàn bộ text hiển thị, log sự kiện và chạy `defaultStrings.test.ts`.
  - **AC:** Không còn text cứng theo chủ đề Tết nằm rải rác trong các component logic; thiếu key có cơ chế fallback an toàn không crash.

- [x] **Ticket 8.2: Cải Thiện Mô Tả Kỹ Năng (`Ability Description`)**
  - **Spec:**
    - Rà soát và viết lại toàn bộ tên chiêu (`abilityName`), mô tả ngắn (`shortDesc`) và mô tả chi tiết (`detailDesc`) của 12 con giáp trong `client/public/themes/tet_zodiac/strings.json` dựa trên phản hồi thực tế.
    - Chuẩn hóa từ khóa nhất quán và áp dụng định dạng `{abilityName} : {description}` qua `<AbilityDescription />`.
  - **Verify:** Đọc lại Bí Kíp (`?`), `CardDetailModal` và thanh gợi ý cho các con dễ gây nhầm (Mão, Dậu, Tí, Hợi, Sửu).
  - **AC:** Câu chữ ngắn gọn, dễ hiểu trong 1 lần đọc, đồng nhất giữa Bí Kíp (`?`), `CardDetailModal` và thanh gợi ý.

- [ ] **Ticket 8.3: Rework Hand Deck Trực Quan (Avatar Riêng + Symbol Tóm Tắt)**
  > Trạng thái: Chưa nhận | Người phụ trách: — | Nhánh gợi ý: `feat/ticket-8.3-rework-hand-deck` | Độ ưu tiên: Cao
  - **Spec:**
    - Thiết kế lại bố cục thẻ `HandCard` giúp người chơi nhìn lướt 1 giây là nhận ra chức năng mà không cần đọc nhiều chữ:
      - Khung `avatar` chân dung riêng cho từng con thú (hỗ trợ ảnh riêng trong `theme.json`, fallback về sprite sân khấu nếu chưa có ảnh vẽ tay).
      - Bộ icon/symbol tóm tắt chức năng ngay trên thẻ (VD: `↻` lặp mỗi lượt, `◎` chọn mục tiêu, biểu tượng tiến lên / đẩy / loại / đảo hàng / mượn chiêu — gắn với cơ chế `roleId`, không đưa icon vào `strings.json`).
      - Giữ rõ số sức mạnh (1–12), điểm phụ (`★`) và màu phe.
  - **Verify:** Kiểm tra 4 lá bài trên tay trên cả PC và màn hình nhỏ (`375x667`), test thao tác chạm chọn và chạm giữ xem chi tiết.
  - **AC:** Thẻ bài nhìn trực quan, hiện đại, không bị rối chữ; thao tác chạm/giữ trên mobile vẫn nhạy và không bị che khuất.

> **CHECKPOINT EPIC 8:** Chơi thử trên cả 2 theme, xác nhận Display Keys hoạt động đầy đủ và Hand Deck mới giúp chọn bài nhanh, ít phải mở Bí Kíp hơn.

---

## EPIC 9: ĐẠI TU MỸ THUẬT 32-BIT, TRANG TRÍ TẾT & HOẠT HỌA CHUYÊN BIỆT (v2.0)

- [ ] **Ticket 6.3: Đổi Bảng Màu Thiên Đình & Ngày Tết Tươi Sáng Hơn** *(Dời từ Epic 6 sang để đồng bộ với bộ đồ họa 32-bit)*
  > Trạng thái: Chưa nhận | Người phụ trách: — | Nhánh gợi ý: `feat/ticket-6.3-tet-color-palette` | Độ ưu tiên: Trung bình
  - **Spec:**
    - Chuyển bảng màu của theme `tet_zodiac` từ tông đỏ đun cung đình sang tông tươi sáng, rực rỡ mang không khí Thiên Đình và ngày Tết (VD: nền trời xuân / đỏ son sáng / vàng kim / mây trắng).
    - Rà soát và cân chỉnh lại độ tương phản của chữ, viền thẻ bài, nhãn trạng thái và khung màu phân biệt phe trên nền mới.
  - **Verify:** Kiểm tra toàn bộ các màn hình: Sảnh Chờ, Bàn Chơi, Bí Kíp (`?`), Bảng Tổng Kết trên cả PC và điện thoại ngoài trời sáng.
  - **AC:** Giao diện sáng sủa, mang rõ không khí Tết/Thiên Đình; mọi chữ số sức mạnh (1–12), tên con giáp và màu phe vẫn dễ đọc, không bị chói hay chìm chữ.

- [ ] **Ticket 9.1: Quy Chuẩn & Tích Hợp Bộ Sprite 32-bit Vẽ Tay (`Tết Zodiac`)**
  > Trạng thái: Chưa nhận | Người phụ trách: — | Nhánh gợi ý: `art/ticket-9.1-32bit-zodiac-sprites` | Độ ưu tiên: Cao
  - **Lưu ý kiểm tra trước khi làm:** Việc tối ưu trên điện thoại hiện khiến sprite của thú trên màn hình mobile hơi bị mờ hơn so với trên máy tính — cần rà soát lại kích thước xuất ảnh, DPR/scaling (`image-rendering` cho 32-bit art) khi chốt quy chuẩn.
  - **Spec:**
    - Chốt quy chuẩn kỹ thuật asset 32-bit cho theme `tet_zodiac`: kích thước khung hình sân khấu (VD: `48x48` hoặc `64x64`), số frame `idle` / `action`, và kích thước `avatar` thẻ bài (VD: `64x64` hoặc `128x128`), tối ưu định dạng ảnh gọn nhẹ theo chuẩn `client/public/themes/ASSET_GUIDELINES.md`.
    - Import bộ 12 linh thú vẽ tay đi bằng 2 chân, mặc trang phục cổ truyền / áo dài / lễ hội Đông Á vào thư mục theme (thay thế bộ script-generated cũ).
    - Cập nhật `AnimalSprite.tsx` và `HandCard.tsx` để hỗ trợ kích thước khung hình 32-bit mới mượt mà, sắc nét.
  - **Verify:** Mở `/dev/gallery` kiểm tra đủ 12 con giáp (cả `idle`, `action`, `avatar`) và kiểm tra hiển thị thực tế trên 5 ô hàng chờ trên cả PC lẫn điện thoại.
  - **AC:** Toàn bộ 12 linh thú hiển thị đúng tỷ lệ, sắc nét không bị vỡ/mờ ảnh trên cả mobile và desktop, đứng khớp tâm 5 ô hàng chờ và hiển thị đẹp trên khung avatar Hand Deck.

- [ ] **Ticket 9.2: Animation & VFX Đặc Biệt Riêng Cho Chức Năng Từng Con Thú**
  > Trạng thái: Chưa nhận | Người phụ trách: — | Nhánh gợi ý: `feat/ticket-9.2-custom-ability-vfx` | Độ ưu tiên: Trung bình
  - **Spec:**
    - Thiết kế và gắn chuỗi hoạt họa / VFX đặc trưng riêng cho từng nhóm kỹ năng trên bộ sprite 32-bit mới:
      - Thìn (12): Hiệu ứng bay/lướt mây hạ cánh thẳng lên đầu hàng.
      - Sửu (11): Hiệu ứng húc/đẩy mạnh kèm rung chấn khi vượt con yếu hơn.
      - Dần (10) / Tí (1): Hiệu ứng vồ/đuổi mục tiêu bay xuống Hạ Giới.
      - Hợi (6): Hiệu ứng lật ngược toàn bộ thảm hàng chờ.
      - Mão (5): Hiệu ứng ánh sáng mượn chiêu nối từ mục tiêu sang Mão.
      - Ngọ (7) / Mùi (8) / Thân (4) / Tuất (3) / Dậu (2) / Tị (9): Hiệu ứng khiên chặn, gọi đồng đội, nhảy cóc, gáy đuổi... tương ứng.
  - **Verify:** Test từng con trong chế độ Sandbox (cả tốc độ `1x` và `1.5x`) trên PC và Mobile.
  - **AC:** Mỗi kỹ năng có hiệu ứng thị giác riêng rõ rệt, khớp âm thanh SFX, không gây giật lag trên điện thoại và không làm kẹt/lệch vị trí hàng chờ.

- [ ] **Ticket 9.3: Sprite & Animation Trang Trí Sân Khấu Chủ Đề Tết (Đào, Mai, Đèn Lồng...)**
  > Trạng thái: Chưa nhận | Người phụ trách: — | Nhánh gợi ý: `art/ticket-9.3-tet-stage-decorations` | Độ ưu tiên: Thấp
  - **Spec:**
    - Bổ sung các lớp sprite & hoạt ảnh trang trí nhẹ quanh khu vực hàng chờ mang đậm không khí Tết (VD: cành hoa đào, cành hoa mai đung đưa nhẹ, đèn lồng lắc lư, cánh hoa rơi thưa thoáng).
    - Toàn bộ hiệu ứng trang trí phải chạy thuần bằng CSS `transform` / `opacity` (GPU-composited), tách lớp `pointer-events-none` phía sau linh thú để không che tầm nhìn và không làm nóng máy trên iOS Safari.
    - Tự động giảm mật độ trang trí trên màn hình điện thoại nhỏ (`< 640px`) hoặc khi bật chế độ `prefers-reduced-motion`.
  - **Verify:** Kiểm tra hiển thị sân khấu trên PC và iPhone Safari trong 10 phút liên tục, đối chiếu độ rõ của 5 ô hàng chờ và nhiệt độ máy.
  - **AC:** Sân khấu sinh động, đậm chất Tết nhưng 12 linh thú vẫn nổi bật rõ ràng; không gây tụt FPS hay làm nóng máy trên Safari di động.

> **CHECKPOINT EPIC 9 (RELEASE v2.0):** Playtest 1 trận 4 người hoàn chỉnh với bộ sprite 32-bit vẽ tay, trang trí Tết và bộ animation mới trên môi trường Production (Vercel + Render), xác nhận hiệu năng mượt và mát máy trên iOS Safari.
