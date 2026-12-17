# Tổng Quan Dự Án — Đường Lên Thiên Đình (Beasty Bar Tết Edition)

Tài liệu này giúp developer mới nắm nhanh kiến trúc thực tế, các quy ước kỹ thuật bắt buộc và quy trình làm việc của repository.

> **Tài liệu liên quan:** [BACKLOG.md](./BACKLOG.md) *(kế hoạch & tiến độ các Epic/Ticket)* · [BUGS.md](./BUGS.md) *(danh sách bug & playtest feedback hiện tại)*

---

## 1. Giới thiệu ngắn & Trạng thái hiện tại

**Đường Lên Thiên Đình** là game thẻ bài chiến thuật 2–4 người chơi trên trình duyệt (lấy cảm hứng từ cơ chế *Beasty Bar*, chủ đề Tết 12 Con Giáp). Mỗi người có bộ 12 lá (4 lá trên tay, 8 lá trong bộ úp), lần lượt tung bài vào hàng chờ tối đa 5 ô để tranh đưa nhiều thẻ vào **Cổng Nam Thiên Môn** nhất.

### Các tính năng đã hoàn thành trong codebase
- **Core Game Engine (12 vai trò, 2–4 người):** Xử lý đầy đủ 3 pha mỗi lượt (đặt bài + chiêu tức thì → chiêu lặp từ đầu đến cuối hàng → xét ngưỡng 5 ô: 2 con đầu vào cổng, con #5 bị loại, rút bài) trong `@game/shared`, kèm bộ test tự động (54 test bao gồm mô phỏng ngẫu nhiên).
- **Online Multiplayer 2–4 người (Socket.io):**
  - Tạo/vào phòng theo mã 4 ký tự (`server/src/roomManager.ts`), hỗ trợ link mời `?room=XXXX`.
  - Phòng chờ cho phép 2–4 người vào ghế `p1`..`p4`, **Chủ phòng (`hostId`)** chủ động bấm Bắt đầu (`start_game`), tự chuyển quyền Chủ phòng nếu chủ phòng rớt mạng.
  - **Reconnect 60 giây (`RECONNECT_GRACE_MS`):** Lưu `playerToken` vào `sessionStorage`, tự động kết nối lại khi F5 hoặc điện thoại mở sáng màn hình (`visibilitychange`); dọn phòng không hoạt động sau 30 phút (`ROOM_TTL_MS`).
  - Hỗ trợ **Đấu lại (`rematch`)** có đồng thuận và luân phiên người đi trước.
- **Chế độ Local & Sandbox (`/play`):**
  - Chế độ **Local 2P / 3P / 4P** chơi luân phiên trên cùng một máy.
  - Chế độ **Sandbox** với các kịch bản dựng sẵn (`Lượt cuối`, `Combo 7 bước`, `Combo #10 & VFX`, `Hàng: 4 thẻ / 1 thẻ / Trống`) và nút đổi 3 nhóm bài trên tay để test nhanh toàn bộ 12 lá.
  - Bảng **Bí Kíp (`CheatsheetModal`)** và popup chi tiết thẻ (`CardDetailModal`) mở được ngay trong trận mà không làm mất lựa chọn đang dở.
- **Adaptive BGM & SFX (Web Audio + Howler.js):**
  - 8 hiệu ứng âm thanh 8-bit (`Howler.js`) với bảng cân bằng âm lượng riêng (`SFX_VOLUME`).
  - Nhạc nền tổng hợp theo thời gian thực (`AdaptiveBgmEngine`) tự chuyển pha `early → mid → late` mượt ở ranh giới đầu ô nhịp; có bài mặc định `long_phung` (*Ngày Xuân Long Phụng Sum Vầy*) cho bàn chơi và bài `doan_xuan_ca` (*Đoản Xuân Ca*, 110 BPM) nghe thử tại `/dev/gallery`.
- **Hệ thống Display Keys đa theme (`client/src/theme/`):** Hỗ trợ chuyển theme (`tet_zodiac` và `placeholder`) kèm tách biệt tên kỹ năng (`abilityName`) và mô tả qua component `<AbilityDescription />`.
- **Tối ưu Mobile / iOS Safari & Deploy:** Chuẩn hóa khung `100dvh`, vùng chạm an toàn (`safe-top`, `safe-bottom`, `.touch-card`), hoạt ảnh sprite chạy trên GPU compositor, cấu hình SPA rewrite trên Vercel (`vercel.json`) và CORS production + `/health` cho Render (`server/src/index.ts`).

---

## 2. Kiến trúc Monorepo & Tech Stack

Dự án tổ chức theo **npm workspaces** gồm 3 package: `shared`, `server`, `client` (kế thừa cấu hình TypeScript chung từ `tsconfig.base.json`).

### Tech Stack chính
- **Ngôn ngữ:** TypeScript (`strict: true`), ESM (`"type": "module"`).
- **Frontend (`@game/client`):** React 19, Vite 8, Tailwind CSS v4 (`@tailwindcss/vite`), Framer Motion (`framer-motion`), Socket.io Client, Howler.js, Web Audio API.
- **Backend (`@game/server`):** Node.js, Express 5, Socket.io 4, chạy/watch qua `tsx`.
- **Testing:** Vitest 5.

### Sơ đồ thư mục chính

```text
.
├── package.json                 # Khai báo npm workspaces & scripts tổng (typecheck, test:shared, build:client)
├── tsconfig.base.json           # Cấu hình TS chuẩn dùng chung cho shared/server/client
├── vercel.json                  # Rewrite mọi route SPA về /index.html khi deploy lên Vercel
│
├── shared/                      # @game/shared — Logic luật chơi & kiểu dữ liệu dùng chung
│   └── src/
│       ├── index.ts             # Export public API của @game/shared
│       ├── types/
│       │   ├── roles.ts         # ANIMAL_ROLE_IDS, ANIMAL_ROLE_SPECS (chỉ cơ chế + displayKeys)
│       │   ├── game.ts          # GameState, PlayerId (p1..p4), CardInstance
│       │   ├── events.ts        # GameEvent union phục vụ engine & animation queue
│       │   └── room.ts          # Payload Socket.io, RoomPublicState, SanitizedGameState
│       └── engine/
│           ├── createGame.ts    # Khởi tạo ván 2–4 người, xáo bài, chia 4 lá tay + 8 lá bộ
│           ├── turn.ts          # Xử lý playTurn() và resolveQueueLimit() (mốc 5 ô)
│           ├── abilities.ts     # Logic chiêu tức thì, chiêu lặp và mục tiêu tương tác
│           ├── scoring.ts       # Tính điểm vào cổng & phân định thắng/hòa
│           └── sanitize.ts      # sanitizeStateForPlayer() lọc thông tin mật trước khi gửi client
│
├── server/                      # @game/server — Game Server thời gian thực (port 3001)
│   └── src/
│       ├── index.ts             # Express (/health), CORS production, Socket.io listeners, lịch quét dọn 5 phút
│       └── roomManager.ts       # Quản lý phòng trong RAM, token reconnect 60s, TTL 30 phút, host transfer
│
└── client/                      # @game/client — Web App React + Vite (port 5173)
    ├── public/themes/
    │   ├── ASSET_GUIDELINES.md  # Quy chuẩn nén/kích thước ảnh cho 32-bit art & mobile
    │   ├── tet_zodiac/          # Theme chính: theme.json, strings.json, sprites/, board/, audio/
    │   └── placeholder/         # Theme đối chiếu (Beasty Bar): theme.json, strings.json
    ├── scripts/                 # Script sinh asset WAV/PNG và parser MusicXML (parse-musicxml.mjs)
    └── src/
        ├── App.tsx              # Router thủ công 3 view: / (Lobby), /play (Local/Sandbox), /dev/gallery
        ├── index.css            # Mobile touch rules, 100dvh, GPU @keyframes steps() cho sprite
        ├── audio/
        │   ├── bgmEngine.ts     # Web Audio scheduler 3 pha, tái sử dụng 1 noise AudioBuffer
        │   ├── SoundContext.tsx # Quản lý mute, visibilitychange, unlock AudioContext, track theo theme
        │   └── tracks/          # Dữ liệu nhạc (tetZodiacTrack.ts, doanXuanCa.ts)
        ├── theme/
        │   ├── types.ts         # ThemeConfig, ThemeStrings, RoleDisplayText
        │   ├── defaultStrings.ts# DEFAULT_DISPLAY_STRINGS, mergeThemeStrings, resolveDisplayText
        │   ├── ThemeContext.tsx # Nạp theme.json + strings.json, cung cấp t() & getRoleText()
        │   └── SPRITE_GUIDE.md  # Hướng dẫn hướng quay & layout spritesheet
        ├── utils/
        │   ├── playerColors.ts  # Bảng màu tập trung cho 4 phe p1..p4
        │   ├── gameStage.ts     # Xác định giai đoạn early/mid/late của ván đấu
        │   ├── session.ts       # Lưu/đọc token reconnect trong sessionStorage
        │   └── invite.ts        # Parse/tạo link mời ?room=XXXX
        ├── components/
        │   ├── AnimalSprite.tsx # Render sprite thú & NPC bằng CSS animation (zero React interval)
        │   ├── VfxSprite.tsx    # Hiệu ứng VFX phủ lên thẻ trên sân khấu
        │   ├── BoardPreview.tsx # Xem trước sân khấu trong /dev/gallery
        │   ├── SoundBoardPreview.tsx # Phòng nghe thử SFX & BGM (Long Phụng / Đoản Xuân Ca)
        │   └── game/            # Thành phần bàn chơi (QueueStage, HandCard, ActionBar, modals, useAnimationPlayer)
        └── pages/
            ├── OnlineLobbyPage.tsx
            ├── GameBoardPage.tsx
            └── ThemeGalleryPage.tsx
```

### Nguyên tắc tách bạch cơ chế khỏi văn bản hiển thị
- **`@game/shared` không chứa chuỗi theo chủ đề (như tên Tết, tên địa danh):** `ANIMAL_ROLE_SPECS` trong `shared/src/types/roles.ts` chỉ giữ dữ liệu cơ chế (`roleId`, `codeName`, `rank`/`strength`, `points`, `timing`, `isRecurring`, `triggersOnPlayTurn`, `requiresTarget`) và ánh xạ `displayKeys` (`roles.<roleId>.name`, `shortName`, `abilityName`, `shortDesc`, `detailDesc`).
- **Tầng `client` tra cứu toàn bộ chữ hiển thị qua Display Keys:** Mọi label khu vực, tên nhân vật, tên chiêu, mô tả chiêu và thông báo sự kiện được đọc từ `client/public/themes/<themeId>/strings.json` thông qua `useTheme()` (`t(key, vars)` và `getRoleText(roleId)`), có fallback an toàn về `DEFAULT_DISPLAY_STRINGS` trong `client/src/theme/defaultStrings.ts`. Không hardcode tên riêng theo chủ đề vào component UI hoặc engine.

---

## 3. Luồng dữ liệu & Những quy ước kỹ thuật BẮT BUỘC phải giữ

### 3.1. Bảo mật state Multiplayer (`sanitizeStateForPlayer`)
- Toàn bộ trạng thái ván đấu thật (`GameState`) chỉ nằm trong RAM của `server` (`RoomManager`).
- Khi phát `game_started`, `room_reconnected` hay `turn_resolved`, server **bắt buộc** dùng `emitPerPlayer` + `sanitizeStateForPlayer(gameState, pid)` để gửi gói `SanitizedGameState` **riêng cho từng ghế `p1`..`p4`**.
- Gói gửi xuống client chỉ chứa `hand` của đúng `viewerId`; mọi đối thủ chỉ có `handCount` (tuyệt đối không gửi `hand`), và trường `deck` bị loại bỏ với tất cả người chơi (chỉ trả `deckCount`). Client dùng placeholder cục bộ (`makeHiddenCards` trong `GameBoardPage.tsx`) chỉ để hiển thị số lá úp.

### 3.2. Hiệu năng Mobile & iOS Safari
- **Sprite animation trên GPU:** `AnimalSprite` và `NpcSprite` sử dụng CSS `@keyframes steps(...)` (`sprite-anim-2-idle`, `sprite-anim-2-action`, `sprite-anim-4` trong `client/src/index.css`) để chạy vòng lặp frame trên GPU compositor. **Không** dùng `setInterval` gọi `setState` theo frame. Khi tab bị ẩn, class `html.is-tab-hidden` tự đặt `animation-play-state: paused`.
- **Tránh hiệu ứng nặng GPU:** Không lạm dụng `backdrop-blur` hoặc `drop-shadow` động nặng trên các thẻ/nút lặp lại nhiều lần trong trận; ưu tiên bóng đổ cứng gọn nhẹ và ảnh đã nén theo quy chuẩn `client/public/themes/ASSET_GUIDELINES.md` (sprite tối đa `64×64`/frame, asset bối cảnh `< 60 KB`, gắn `decoding="async"` và `loading="lazy"` cho ảnh trong modal/gallery).
- **Quản lý Web Audio tiết kiệm pin:** Giữ nguyên cơ chế trong `client/src/audio/bgmEngine.ts`: `SCHEDULER_INTERVAL_MS = 60`, tự gọi `AudioContext.suspend()` khi mute/ẩn tab/dừng phát, `.disconnect()` toàn bộ node trong `onended`, và tái sử dụng duy nhất 1 `AudioBuffer` white noise (`ensureNoiseBuffer`) cho trống/noise.

### 3.3. Giao diện Responsive & Bảng màu phe
- **Khóa khung `100dvh`:** `GameBoardPage` sử dụng lớp `.app-screen-locked` (`height: 100dvh; overflow: hidden`) kèm `.safe-top` / `.safe-bottom` để toàn bộ bàn chơi (TopBar, dải đối thủ, sân khấu 5 ô, thanh hành động và 4 lá bài trên tay) nằm gọn trong màn hình dọc mobile (375×667) mà không bị tràn cuộn hay co giật chiều cao khi hiện/ẩn log hoặc hết bài.
- **Màu phe tập trung:** Mọi badge, viền thẻ và trạng thái lượt của `p1`..`p4` phải lấy từ `getPlayerColor(playerId)` trong `client/src/utils/playerColors.ts` (không hardcode nhánh `p1`/`p2` rải rác).
- **Định dạng chiêu thức thống nhất:** Hiển thị tên kỹ năng + mô tả qua `<AbilityDescription />` (`client/src/components/game/AbilityDescription.tsx`), đọc định dạng `ui.abilityFormat` và tự ẩn dấu `:` khi `abilityName` rỗng.

### 3.4. Chuỗi diễn hoạt khi hàng chờ đạt 5 ô (`useAnimationPlayer.ts`)
Thứ tự thực thi hình ảnh trong `client/src/components/game/useAnimationPlayer.ts` khi xử lý cặp sự kiện `ENTER_GATE` + `KICK` phải giữ đúng 3 bước để người chơi nhìn rõ chuyện gì vừa xảy ra:
1. **`ENTER_GATE`:** 2 con đầu hàng (`#1`, `#2`) bay vào Cổng ghi điểm; nếu ngay sau đó có `KICK` (`hasUpcomingKick`), chỉ ẩn `#1`, `#2` qua `hiddenCardIds` chứ **chưa cắt mảng `queue`** để `#3`, `#4`, `#5` tạm giữ nguyên vị trí.
2. **`KICK` tại chỗ:** NPC cửa sau xuất hiện đẩy con `#5` xuống khu bị loại ngay tại ô `#5` (kèm SFX + `screenShake` ngắn, tắt rung trước khi trượt).
3. **Dồn hàng:** Sau đó mới lọc bỏ đồng thời các ID đã rời hàng (`pendingRemoveIds`) khỏi `working.queue` để 2 con ở giữa (`#3`, `#4`) dùng Framer Motion `layoutId` trượt mượt lên vị trí `#1`, `#2`.

---

## 4. Hướng dẫn chạy Local & Kiểm thử

### Yêu cầu môi trường
- **Node.js & npm:** Khuyến nghị Node.js LTS (v20+) và npm tương thích (workspace đã kiểm thử ổn định trên Node `v26.15.0` / `npm 11.21.3`).

### Cài đặt & Chạy Local
1. Cài dependencies từ thư mục gốc:
   ```bash
   npm install
   ```
2. Mở 2 terminal riêng tại thư mục gốc:
   - Terminal 1 — chạy Server (mặc định cổng `3001`, tự allow CORS cho `http://localhost:5173`):
     ```bash
     npm run dev:server
     ```
   - Terminal 2 — chạy Client (mặc định cổng `5173`):
     ```bash
     npm run dev:client
     ```
   - Nếu cần trỏ Client tới địa chỉ Server khác `http://localhost:3001`, tạo `client/.env` với biến `VITE_SERVER_URL=<url_server>`. Khi deploy production trên Render, nhớ cấu hình biến môi trường `NODE_ENV=production` và `CORS_ORIGIN=<url_vercel>`.

### Cách test nhanh các chế độ
- **Online Multiplayer (`/`):** Mở 2–4 tab trình duyệt vào `http://localhost:5173`, tab 1 bấm tạo phòng để lấy mã 4 ký tự hoặc link mời `?room=XXXX`, các tab còn lại vào phòng, sau đó Chủ phòng bấm Bắt đầu trận đấu. Có thể F5 giữa trận để kiểm tra luồng reconnect 60s.
- **Local & Sandbox (`/play`):** Chuyển nhanh giữa chơi thử **Local 2P / 3P / 4P** và chế độ **Sandbox** (có sẵn nút xoay vòng kịch bản `Lượt cuối`, `Combo 7 bước`, `Combo #10 & VFX`, đổi 3 nhóm bài trên tay) để kiểm tra animation, SFX, modal chi tiết và bảng tổng kết chỉ trong vài giây.
- **Gallery & Phòng nghe nhạc (`/dev/gallery`):** Mở từ nút **Gallery** trên Sảnh Chờ để soi spritesheet 12 nhân vật + 3 NPC + VFX, đổi theme `tet_zodiac` / `placeholder`, test BGM 3 pha của *Long Phụng Sum Vầy* & *Đoản Xuân Ca*, và kiểm tra ghép sân khấu `BoardPreview`.

### Lệnh bắt buộc chạy trước khi mở Pull Request
Mọi PR đều phải chạy pass 3 lệnh sau tại thư mục gốc (trên Windows PowerShell dùng `npm.cmd`):
```bash
npm run test:shared
npm run typecheck
npm run build:client
```
*(Nếu có sửa `client/src/theme/` hoặc `strings.json`, chạy thêm `npx vitest run client/src/theme/defaultStrings.test.ts`.)*

---

## 5. Quy trình Git của nhóm (GitHub Flow)

- **Không push trực tiếp vào `main`:** Nhánh `main` luôn giữ ở trạng thái build sạch và sẵn sàng deploy.
- **Đặt tên nhánh theo loại công việc** (tách từ `main` mới nhất):
  - `feat/<mo-ta-ngan>`: Tính năng mới (ví dụ: `feat/new-theme-pack`, `feat/sound-tuning`)
  - `fix/<mo-ta-ngan>`: Sửa lỗi (ví dụ: `fix/ios-safari-audio-resume`)
  - `art/<mo-ta-ngan>`: Cập nhật sprite, board assets, VFX
  - `docs/<mo-ta-ngan>`: Cập nhật tài liệu
- **Mở Pull Request & Preview:** Push nhánh lên GitHub và mở PR về `main` để Vercel tự tạo Preview link kiểm tra trực tiếp trên cả desktop lẫn điện thoại thật.
- **Điều kiện merge:** Cần tối thiểu **1 approval** từ thành viên khác trong nhóm và vượt qua đầy đủ các lệnh kiểm thử (`test:shared`, `typecheck`, `build:client`).
