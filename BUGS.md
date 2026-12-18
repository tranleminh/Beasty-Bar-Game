# BUGS & PLAYTEST FEEDBACK TRACKER

> Tài liệu tập trung theo dõi các lỗi phát sinh, điều chỉnh luật chơi và cải thiện UX/UI thu thập từ các buổi playtest thực tế.
> **Quy ước trạng thái:** `[ ]` Chưa xử lý · `[~]` Đang xử lý · `[x]` Đã xong & đã verify.

---

## Tổng Quan Nhanh

| Nhóm | Số lượng | Mức ưu tiên |
| :--- | :---: | :--- |
| **A. Bug Kỹ Thuật & Điều Chỉnh Luật Chơi** | 5 | `P0 - Critical` / `P1 - High` |
| **B. Tinh Chỉnh UI & Độ Dễ Đọc** | 6 | `P1 - High` / `P2 - Medium` |
| **C. Trải Nghiệm Trận Đấu (UX / QoL)** | 3 | `P2 - Medium` |
| **D. Công Cụ Debug Trong Trận** | 2 | `P1 - High` (hỗ trợ bắt bug nhanh) |

---

## Nhóm A — Bug Kỹ Thuật & Điều Chỉnh Luật Chơi

- [x] **BUG-01** `[P0]` `[bug]` `[audio]` **Nhạc nền trận 3 người tự revert về phase cũ rồi mới nhảy lại**
  - **Mô tả:** Trong ván 3 người, sau khi hiện banner chuyển phase (VD: sang Mid Game), nhạc đổi sang phase mới một lúc ngắn rồi tự động lùi lại phase trước; sau khi đánh thêm vài lá nữa mới nhảy lại phase hiện tại.
  - **Nghi ngờ nguyên nhân:** `getGameStage()` tính `totalCards` động bằng tổng các mảng (`remaining + queue + gate + banished`), có thể bị lệch tạm thời trong lúc diễn hoạt/hydrate làm tụt ngưỡng tỷ lệ `<= 2/3`.
  - **Hướng xử lý:** Cố định `totalCards = playerOrder.length * 12` (trừ Sandbox) và khóa trạng thái pha nhạc **chỉ được tiến lên** (`early → mid → late`) trong cùng một `gameId`.

- [ ] **BUG-02** `[P0]` `[bug]` `[audio]` **Treo màn hình một lúc tự động tắt nhạc**
  - **Mô tả:** Để yên màn hình một thời gian thì nhạc nền tự im hẳn.
  - **Nghi ngờ nguyên nhân:** Trình duyệt tiết kiệm pin/ngủ nền đưa `AudioContext` về `suspended` hoặc throttle `setInterval` làm `nextNoteTime` tụt xa `audioCtx.currentTime`.
  - **Hướng xử lý:** Trong `bgmEngine.ts`, nếu `nextNoteTime` tụt quá `0.5s` so với `audioCtx.currentTime` thì reset lại nhịp; đồng thời tự động gọi `audioCtx.resume()` ở thao tác `pointerdown`/`touchstart` kế tiếp khi `!isMuted`.

- [ ] **BUG-03** `[P1]` `[bug]` `[rule]` **Sửa thứ tự gom bầy của Thân (Khỉ) khi có từ 3 con trở lên**
  - **Mô tả:** Khi Khỉ A đang đứng trong hàng → Khỉ B vào thì thành `[B, A]`. Khi Khỉ C vào tiếp, thứ tự đúng theo luật chơi ngoài đời phải là **`[C, A, B]`** (con mới nhất lên đầu, các con trước đó bị đảo ngược theo thứ tự từ sau ra trước), tương tự cho con thứ 4.
  - **Hướng xử lý:** Trong `@game/shared`, lọc toàn bộ các lá Khỉ theo thứ tự từ đầu hàng đến cuối hàng rồi **đảo ngược cả mảng** đặt lên đầu hàng; bổ sung unit test riêng cho kịch bản 3 con Khỉ.

- [ ] **BUG-04** `[P1]` `[rule-change]` **Mão (Mèo) chỉ copy kỹ năng, không copy sức mạnh**
  - **Mô tả:** Mão giữ nguyên sức mạnh gốc (`5`) khi đứng trên hàng chờ (ảnh hưởng tới Tí, Tị, Dần, Sửu, Mùi khi so sánh sức mạnh với Mão).
  - **Điểm cần chốt trước khi code:** Khi Mão (`5`) copy chiêu của Dần (`10`), Sửu (`11`) hoặc Mùi (`8`), ngưỡng so sánh *"linh thú yếu hơn"* sẽ tính theo sức mạnh gốc `5` của Mão hay theo sức mạnh của con bị copy?

- [ ] **BUG-05** `[P1]` `[rule-change]` **Mùi (Dê) được nhảy vượt ngay từ lượt đầu tiên đánh ra**
  - **Mô tả:** Cho phép Mùi kích hoạt kỹ năng vượt lên ngay trong lượt vừa được đánh vào hàng thay vì phải đợi từ lượt sau.
  - **Hướng xử lý:** Bỏ điều kiện chờ lượt sau trong engine `@game/shared`, cập nhật unit test Mùi và đồng bộ lại câu chữ trong `client/public/themes/tet_zodiac/strings.json`.

---

## Nhóm B — Tinh Chỉnh UI & Độ Dễ Đọc

- [ ] **UI-01** `[P1]` `[ui/ux]` **Bảng tên người chơi rõ ràng hơn**
  - **Mô tả:** Bảng tên ở `OpponentStrip`, `TopBar` và phòng chờ hiện tại hơi bé, khó đọc nhanh trên điện thoại.

- [ ] **UI-02** `[P1]` `[ui/ux]` **Chữ bị loá trên nền mây trắng dưới chân hàng chờ**
  - **Mô tả:** 5 nhãn `#5 Loại`, `#4`, `#3`, `#2 Vào`, `#1 Vào` trong `QueueStage.tsx` bị chìm/loá trên dải mây trắng.
  - **Hướng xử lý:** Đổi sang màu mực đậm tương phản cao hoặc đặt trong dải nền tối bán trong suốt gọn dưới chân ô.

- [ ] **UI-03** `[P1]` `[ui/ux]` **Đồng bộ màu số sức mạnh theo màu phe người chơi**
  - **Mô tả:** Thay vì để màu huy hiệu số `1–12` theo từng loài/điểm riêng lẻ gây rối mắt, đồng bộ màu nền/viền của số theo đúng màu phe (`playerColors.ts`) để nhìn lướt biết ngay cả số sức mạnh lẫn chủ sở hữu.

- [ ] **UI-04** `[P2]` `[ui/ux]` **Thêm icon Recurring cho linh thú có kỹ năng lặp mỗi lượt trên hàng chờ**
  - **Mô tả:** Gắn biểu tượng `↻` nhỏ gọn lên thẻ linh thú đang đứng ở hàng chờ nếu `timing === "recurring"` (Sửu, Dần, Mùi).

- [ ] **UI-05** `[P2]` `[ui/ux]` **Mở rộng khung hàng chờ để thú không bị che đèn lồng**
  - **Mô tả:** Tăng khoảng thoáng phía trên dãy 5 ô trong `QueueStage.tsx` (hoặc đẩy dải đèn lồng lên sát mép trên) mà vẫn đảm bảo toàn bộ bàn chơi nằm gọn trong `100dvh`.

- [ ] **UI-06** `[P2]` `[ui/ux]` **Gallery: Tách màu chữ khác màu khung**
  - **Mô tả:** Chỉnh lại độ tương phản giữa màu chữ và màu khung/viền trong trang Gallery (bao gồm khu vực BGM Preview) cho dễ đọc hơn.

---

## Nhóm C — Trải Nghiệm Trận Đấu (UX / QoL)

- [ ] **UX-01** `[P1]` `[ux]` **Làm chậm lại animation mặc định một chút**
  - **Mô tả:** Tốc độ `1x` hiện tại hơi nhanh, khó theo dõi các chuỗi combo dài.
  - **Hướng xử lý:** Tăng nhẹ duration các bước diễn hoạt ở mốc `1x` thêm khoảng `15%–25%`, giữ nguyên chế độ `1.5x` cho người chơi muốn đánh nhanh.

- [ ] **UX-02** `[P1]` `[ux]` `[audio]` **Thông báo + âm thanh khi đến lượt người chơi**
  - **Mô tả:** Phát âm thanh chuông/ting nhẹ (tôn trọng Mute) kèm hiệu ứng thông báo rõ (`"Đến lượt bạn!"`) mỗi khi `currentTurn` chuyển sang `viewerId`, đặc biệt hữu ích trong ván 3–4 người.

- [ ] **UX-03** `[P2]` `[ux]` **Click vào Hạ Giới và Cổng Nam Thiên Môn để xem danh sách các lá bên trong**
  - **Mô tả:** Cho phép bấm vào 2 khu vực `Hạ Giới` và `Cổng Nam Thiên Môn` trên `QueueStage.tsx` để mở popup liệt kê toàn bộ các lá bài đã vào/bị loại (kèm màu phe, sức mạnh, điểm `★`) hỗ trợ đếm bài.

---

## Nhóm D — Công Cụ Debug Trong Trận

- [ ] **DEV-01** `[P1]` `[dev-tool]` **Thêm Battle Log (nhật ký sự kiện) ngay trong trận**
  - **Mô tả:** Thêm nút mở bảng nhật ký ghi lại chi tiết từng lượt và từng hiệu ứng đã xảy ra trong ván (dùng chung Display Keys `t("events.*")`) để người chơi dễ xem lại và dev dễ đối chiếu khi có bug.

- [ ] **DEV-02** `[P1]` `[dev-tool]` **Bổ sung In-game Debug Mode**
  - **Mô tả:** Bật bằng query `?debug=1` (hoặc nút ẩn trong Dev/Local) để hiển thị thanh thông tin gọn: `gameId`, `currentStage` vs `activeBgmPhase`, `remaining/total`, ID từng lá trên hàng chờ, và nút **Copy Debug Snapshot (JSON + Battle Log)** để gửi nhanh khi gặp lỗi.
