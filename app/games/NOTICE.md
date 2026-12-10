# Thông báo nguồn và giấy phép (GPL-3.0) — Khu vực `/games/`

Toàn bộ mã nguồn mini-game trong thư mục `app/games/` (`config.js`, `main.js`, `blocks.js`, `bricks.js`, `dino.js`, `flappy.js`, `game2048.js`, `miner.js`, `pairs.js`, `snake.js`) được chuyển thể (port) sang Vanilla JavaScript (ES Modules) / HTML5 Canvas & DOM từ bộ mini-game gốc của **Morphe Manager**:

- **Dự án gốc:** Morphe Manager — https://github.com/MorpheApp/morphe-manager
- **Bản quyền gốc:** Copyright 2026 Morphe
- **Giấy phép:** GNU General Public License v3.0 (GPL-3.0) — https://www.gnu.org/licenses/gpl-3.0.html

## Phạm vi áp dụng giấy phép

1. Mã nguồn bộ mini-game trong `app/games/` là tác phẩm phái sinh từ mã nguồn GPL-3.0 của Morphe Manager, do đó tiếp tục được phát hành theo giấy phép **GNU General Public License v3.0 (GPL-3.0)**.
2. Bạn có quyền sử dụng, nghiên cứu, chia sẻ và chỉnh sửa các tệp trong `app/games/` theo các điều khoản của GPL-3.0, với điều kiện giữ nguyên thông báo bản quyền, ghi rõ thay đổi và phân phối mã nguồn phái sinh theo cùng giấy phép GPL-3.0.
3. Mã nguồn các phần còn lại của `myPortfolio` (trang chủ, `/chitieu/`, `/taisanvang/`, proxy SJC, v.v.) nằm ngoài phạm vi bộ mini-game này.

## Tóm tắt các thay đổi khi port lên Web

- Chuyển đổi từ Kotlin / Jetpack Compose sang JavaScript thuần (ES Modules), HTML5 Canvas 2D và lưới DOM không dùng thư viện bên ngoài.
- Giữ nguyên logic gameplay, hằng số vật lý, kích thước lưới, hitbox, đường cong tăng độ khó và quy tắc tính điểm/kỷ lục từ mã nguồn gốc.
- Bổ sung điều khiển bàn phím đầy đủ (phím mũi tên, WASD, Space, X, P/Esc) song song với thao tác cảm ứng/chuột, hàng đợi hướng cho Snake, chế độ bật/tắt cắm cờ cho Miner trên điện thoại và lưu kỷ lục cục bộ qua `localStorage`.
