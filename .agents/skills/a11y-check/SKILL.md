---
name: a11y-check
description: Kiểm tra khả năng truy cập WCAG 2.1 AA cho giao diện myPortfolio (skip-link, vùng bấm, hộp thoại, tương phản, giảm chuyển động, tràn ngang). Dùng khi sửa HTML, CSS hoặc component giao diện.
---

# Kiểm tra khả năng truy cập

## Chạy tự động

```
npm run build
node scripts/check.mjs --browser
```

Khi chạy axe-core thủ công, đợi hiệu ứng vào (`.fx-in`) kết thúc rồi mới đo, nếu không sẽ báo sai lỗi tương phản.

## Danh sách kiểm tra thủ công

- Mỗi trang có `.skip-link` ("Bỏ qua tới nội dung") đầu trang và `<main id="main" tabindex="-1">`.
- Điện thoại (`<= 720px`): nút và liên kết lẻ có vùng bấm `>= 44px` (`min-height` hoặc `::after`); máy tính tối thiểu `24px`. Vùng mở rộng của các nút cạnh nhau không chồng lên nhau.
- Nút lặp theo dòng (Sửa, Xoá) có `aria-label` nêu rõ dòng hoặc ngày.
- Khung nhập trượt (`sheet()` trong `app/lib/ui.js`) có `role="dialog"`, `aria-modal="true"`, giữ Tab bên trong, trả focus khi đóng hoặc `Esc`. Hộp thoại xác nhận dùng `<dialog class="confirm-dialog">` với `.showModal()`.
- Vùng cuộn ngang (`.chart-scroll`) có `role="region"`, `aria-label`; `tabindex="0"` do `ui.js` bật khi thật sự cuộn được.
- Chữ phụ không mờ hơn `--ink-3` (5,3:1); viền ô nhập tương phản `>= 3:1`; tăng giảm luôn kèm icon và dấu +/−, không chỉ dùng màu.
- Ở `<= 380px`, lưới ô số liệu (`.tiles`, `#tc-tiles`, `#pl-tiles`, `#sjc-tiles`, `.sk-grid`) xếp 1 cột. Kiểm tra 320px không tràn ngang.
- Tôn trọng `prefers-reduced-motion` (CSS và `IntersectionObserver`).
- Focus nhìn thấy được, thao tác được hoàn toàn bằng bàn phím.

Rule dùng `id` (`#pl-tiles`...) có độ ưu tiên cao hơn class, nhớ khi ghi đè CSS.
