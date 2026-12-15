# Quy Chuẩn Tối Ưu Asset Hình Ảnh (Chuẩn Bị Cho Epic 9 — 32-bit Art)

## 1. Định Dạng & Nén
- **Sprite Pixel / 32-bit Art (sân khấu & NPC):** Xuất **WebP Lossless** (ưu tiên) hoặc **PNG 8-bit / indexed PNG** nén bằng `oxipng` / `pngquant`. Không dùng nén lossy chất lượng thấp gây nhòe viền pixel.
- **Avatar thẻ bài & Ảnh trang trí lớn (Đào, Mai, Cổng):** Xuất **WebP (quality 85–90, hỗ trợ alpha)** giúp giảm khoảng 50–70% dung lượng so với PNG 32-bit thông thường.

## 2. Giới Hạn Kích Thước (Tránh Nóng Máy & Đầy VRAM Trên iOS Safari 3x DPR)
- **Sprite thú sân khấu (4 frame ngang):** Mỗi frame tối đa `64×64` px → dải 4 frame tối đa `256×64` px (không xuất thừa `512×512` rồi thu nhỏ bằng CSS).
- **Avatar thẻ bài (`HandCard` / Popup):** Tối đa `128×128` px (hoặc `160×160` px cho Retina 3x).
- **Asset bối cảnh (Cổng, Vực, Hoa Đào/Mai):** Tối đa `2x` kích thước hiển thị CSS thực tế, dung lượng mục tiêu `< 60 KB` mỗi file.

## 3. Tải & Render Trên Client
- Gắn `decoding="async"` và `loading="lazy"` cho ảnh nằm trong modal ít mở (`CheatsheetModal`, `GameOverModal`, `Gallery`).
- Mọi hoạt ảnh lặp khung hình đều dùng CSS `@keyframes steps(...)` (GPU compositor), không dùng `setInterval` cập nhật React state.
