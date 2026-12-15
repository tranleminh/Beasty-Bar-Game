# Quy Chuẩn Sprite Sheet — Theme `tet_zodiac`

- Kích thước 1 frame: `48 x 48 px`
- Kích thước 1 file sprite sheet: `192 x 48 px` (4 cột x 1 hàng, ngang)
- Định dạng: PNG-32 nền trong suốt (alpha channel)
- Bố cục 4 frame:
  - Frame 1 (x: 0..47): Idle 1 (đứng chuẩn, chân chạm baseline y=42..45)
  - Frame 2 (x: 48..95): Idle 2 (thở / nhún nhẹ 1-2px, chân GIỮ NGUYÊN baseline)
  - Frame 3 (x: 96..143): Action 1 (lấy đà / mở miệng / đeo mặt nạ / châm pháo)
  - Frame 4 (x: 144..191): Action 2 (tung chiêu đỉnh điểm / nhảy / hiệu ứng)
- Hướng nhân vật: Quay mặt sang PHẢI (hướng về Cổng Nam Thiên Môn; hỗ trợ prop `flipX` khi cần lật ngược)
- Viền chuẩn (Outline): `#24100B` (nâu đen ấm)
- Màu phe P1 / P2: Không vẽ trực tiếp lên sprite; UI tự gắn hào quang Đỏ Tết (`#DC2626`) và Xanh Ngọc (`#10B981`).
