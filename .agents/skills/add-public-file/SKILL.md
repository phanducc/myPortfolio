---
name: add-public-file
description: Thêm trang, file lẻ hoặc thư mục công khai mới vào myPortfolio để nó lên được web. Dùng khi tạo trang mới, file ở thư mục gốc hoặc thư mục mới cần xuất hiện trong dist/.
---

# Thêm file công khai

`scripts/build.mjs` chỉ đưa vào `dist/` những mục có trong mảng `PUBLIC`. File hoặc thư mục mới ở thư mục gốc mà chưa khai báo sẽ trả 404 khi deploy.

## Các bước

1. Đọc mảng `PUBLIC` (và `HTML_ROUTES`) ở đầu `scripts/build.mjs`.
2. Khai báo:
   - Trang mới `/ten-trang/index.html`: thêm `'ten-trang'` vào `PUBLIC`, thêm vào `HTML_ROUTES` nếu cần hash tài nguyên tĩnh.
   - File lẻ ở gốc: thêm tên file vào `PUBLIC`.
   - File mới trong thư mục đã có (`assets/`, `app/`): không cần khai báo.
3. Trang mới phải có `.skip-link`, `<main id="main" tabindex="-1">`, không có `style=` hay `<script>` nội tuyến (CSP không cho `'unsafe-inline'`), và được thêm vào `sitemap.xml` nếu là trang công khai.
4. Thêm thư viện hay origin ngoài thì cập nhật CSP trong `_headers` đúng origin cần thiết. Ưu tiên bundle bằng `esbuild` hoặc đặt vào `app/vendor/`.
5. Chạy `npm run build` rồi `npm run check` và xác nhận file có trong `dist/`.

## Không bao giờ đưa vào PUBLIC

`.git`, `.github`, `.agents`, `worker.js`, `functions`, `dev`, `scripts`, `tests`, `types`, `firestore.rules`, `README.md`, `AGENTS.md`, `CLAUDE.md`, `biome.json`, `jsconfig.json`, `jsconfig.sw.json`, `package.json`, `package-lock.json` và thư mục tạm.

Không commit `dist/`.
