---
name: verify-change
description: Chạy đúng chuỗi kiểm tra cho một thay đổi trong myPortfolio (lint, typecheck, test, build, check, trình duyệt) và báo cáo trung thực. Dùng trước khi báo hoàn thành hoặc mở PR.
---

# Kiểm tra thay đổi

## Chuỗi đầy đủ

```
npm run verify
node scripts/check.mjs --browser
```

`npm run verify` chạy lint (Biome), typecheck (`tsc` checkJs), `node --test tests/*.test.mjs`, build và `scripts/check.mjs`. Cờ `--browser` thêm Playwright + axe-core WCAG 2.1 AA ở 1280px, 390px, kiểm tràn ngang ở 320px, lỗi console/CSP và PWA offline. CI chạy đúng chuỗi này trên mỗi PR.

## Chọn mức theo rủi ro

- Chỉ tài liệu: không cần chạy; nói rõ là chưa chạy.
- Logic (`app/lib/*`, `functions/*`, `worker.js`): `npm run lint`, `npm run typecheck`, `npm test`, thêm test trong `tests/*.test.mjs` khi hợp lý.
- Giao diện, CSS, HTML: `npm run build` rồi `DIST=1 node dev/server.mjs --mock` và xem ở cả máy tính lẫn 390px, kiểm tra 320px không tràn ngang.
- Trang sau đăng nhập (`/chitieu/`, `/taisanvang/`): không có Firebase thật, dùng `window.PDCloud` giả như `MOCK_FIREBASE_JS` trong `scripts/check.mjs`.

Sau mỗi lần sửa file nguồn phải `npm run build` lại trước khi thử `DIST=1`. Không đăng nhập hay ghi dữ liệu Firebase thật.

## Tự rà soát

- `git status`, toàn bộ `git diff`, nội dung mọi file chưa theo dõi.
- Không có bí mật, thông tin cá nhân, file bàn giao nội bộ, `dist/` hay thư mục tạm.
- Nội dung giao diện bằng tiếng Việt, ảnh WebP, giữ nguyên bố cục và bảng màu, không dùng liquid glass hay hiệu ứng theo chuột.

Báo cáo lệnh đã chạy và kết quả thật. Lệnh không chạy được thì nói rõ, không ghi là đã qua.
