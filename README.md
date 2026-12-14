# myPortfolio

Web cá nhân (tĩnh) tại phanduc.eu.org, kèm 3 ứng dụng:

| Đường dẫn | Nội dung |
|---|---|
| `/chitieu/` | Nhật ký tiền mặt + tiền tài khoản theo ngày: tổng tài sản, tiền sẵn dùng, chênh lệch, bảng theo tháng, biểu đồ thu/chi & tài sản |
| `/taisanvang/` | Tài khoản vàng (ngày mua, số chỉ, giá mua), giá vàng nhẫn SJC, biểu đồ SJC Miền Trung 30 ngày, tính lãi lỗ |
| `/games/` | 8 mini-game HTML5 thuần (2048, Flappy, Snake, Dino, Blocks, Bricks, Miner, Pairs) kèm âm thanh Web Audio, rung phản hồi, toàn màn hình và lưu kỷ lục |

## Cấu trúc

```
index.html                trang chủ portfolio + hộp thoại Case Study dự án
404.html                  trang báo lỗi 404 tuỳ chỉnh (Cloudflare not_found_handling: 404-page)
chitieu/index.html        trang /chitieu
taisanvang/index.html     trang /taisanvang
games/index.html          trang /games (8 mini-game HTML5/JS thuần)
manifest.webmanifest      cấu hình PWA (biểu tượng, lối tắt)
speculation.json          Speculation Rules prefetch cho điều hướng tức thì
robots.txt                chỉ mục tìm kiếm & vùng riêng tư
sw.js                     Service Worker hỗ trợ chạy ngoại tuyến cho /, /games/ và /404.html
favicon.ico               biểu tượng tab trình duyệt
apple-touch-icon.png      biểu tượng màn hình chính iOS (180×180)
assets/avatar.webp        ảnh đại diện trang chủ
assets/logo-80.webp       logo nhỏ dùng cho header/favicon (90×81)
assets/logo-176.webp      logo dùng cho màn hình đăng nhập & 404 (176×158)
assets/logo.webp          logo gốc độ phân giải cao
assets/og-cover.png       ảnh xem trước Open Graph / Twitter (1200×630)
assets/pwa/               biểu tượng PWA 192, 512 và maskable 512
assets/projects/          ảnh minh hoạ 6 dự án định dạng WebP (640×360)
assets/fonts/             phông Nunito tự lưu (không tải từ Google Fonts)
assets/icons/             biểu tượng Material Symbols dạng SVG (Outlined, FILL 1, Weight 700), vẽ bằng CSS mask
app/                      CSS + JS dùng chung (common.js, home.js, sw-register.js, firebase.js, chitieu.js, taisanvang.js, games.css, games/: hub/kit/catalog/sound + 8 module game, vendor/: Chart.js)
_headers                  header bảo mật (CSP chặt không 'unsafe-inline', HSTS preload, CORP, Cache-Control)
functions/                code proxy giá SJC (/api/sjc/current, /api/sjc/history) và giới hạn tần suất (ratelimit.js)
scripts/build.mjs         build + hash nội dung vào dist/_a/* + nhúng precache SW + kiểm tra sau build
scripts/check.mjs         kiểm tra tự động bản dist/, header bảo mật, 404, 429 rate limit và (--browser) axe WCAG 2.1 AA / SW offline
.github/workflows/ci.yml  CI tự động build + kiểm tra trên push & PR
worker.js                 Cloudflare Worker: định tuyến /api/sjc/* có rate limit 30 req/60s theo IP
firestore.rules           Security Rules tham khảo (chỉ tài khoản Google của chủ web)
dev/server.mjs            server chạy thử trên máy (hỗ trợ --mock, DIST=1, _headers, 404.html, rate limit)
```

## Dữ liệu lưu ở đâu

Số liệu lưu trên **Firebase Firestore** (project `pd-budgeting`), đăng nhập bằng Google. Dữ liệu đồng bộ giữa các thiết bị và vẫn dùng được khi mất mạng (tự đồng bộ lại sau).

- Collection `chitieu`: mỗi ngày một document `YYYY-MM-DD` gồm `date`, `cash`, `bank`.
- Collection `tietkiem`: mốc số dư tiết kiệm hiệu lực từ ngày áp dụng `{ date, value }`.
- Collection `vang`: mỗi lần mua một document gồm `date`, `chi`, `price` (đ/chỉ).
- Bảo mật nằm ở **Security Rules** (`firestore.rules`): chỉ đúng email Google của chủ web đọc/ghi được. Cấu hình Firebase trong `app/firebase.js` là thông tin công khai theo thiết kế, không phải bí mật.
- Nút **Xuất file sao lưu / Nhập từ file** dùng để giữ một bản sao JSON ngoài Firebase.

## Bảo mật & Hiệu năng

- Không có khoá bí mật trong repo; cấu hình Firebase là công khai theo thiết kế, quyền truy cập do Security Rules quyết định.
- `_headers` đặt CSP chặt không dùng `'unsafe-inline'`, kèm `Strict-Transport-Security` (`preload`), `X-Frame-Options: DENY`, `Cross-Origin-Opener-Policy`, `Cross-Origin-Resource-Policy` và `Cache-Control: immutable` cho `/_a/*`. Nếu thêm thư viện hay dịch vụ bên ngoài thì phải cập nhật CSP và ưu tiên lưu vào `app/vendor/`.
- Proxy `/api/sjc/*` chỉ nhận `id` 49 và 188 (`days` làm tròn lên 7, 30, 90), có giới hạn tần suất **30 yêu cầu / 60 giây / IP** (`HTTP 429` + `Retry-After`).
- Chart.js chỉ được nạp lười khi trang `/chitieu/` hoặc `/taisanvang/` cần vẽ biểu đồ; hiệu ứng trang chủ dùng CSS + `IntersectionObserver` thuần và tôn trọng `prefers-reduced-motion`.
- Không đưa số điện thoại, địa chỉ, tuổi, tên trường hay thông tin cá nhân nhạy cảm vào repo.

## Triển khai (Cloudflare Workers)

Web chạy trên **Cloudflare Workers + static assets** (cấu hình trong `wrangler.jsonc`). `worker.js` xử lý `/api/*`, các đường khác phục vụ từ `dist/` với trang báo lỗi `404.html` (`not_found_handling: "404-page"`). Push lên `main` là Cloudflare tự deploy.

Trước khi deploy, `npm run build` (`scripts/build.mjs`) hash tài nguyên theo tầng vào `dist/_a/*` (cache immutable 1 năm), cập nhật URL trong CSS/JS/HTML, sinh `dist/sw.js` kèm `CACHE_VERSION` và `PRECACHE_URLS`, đồng thời kiểm tra không có `style=` hay `<script>` inline. Chỉ các mục trong `PUBLIC` mới vào `dist/`.

## Chạy thử & Kiểm tra trên máy

```bash
node dev/server.mjs          # phục vụ bản gốc + gọi SJC thật
node dev/server.mjs --mock   # dùng dev/sample-data.json, chạy offline
npm run build && npm run check
# Kiểm tra cả trình duyệt, WCAG 2.1 AA và SW offline (cần playwright-core + axe-core):
node scripts/check.mjs --browser
```

Cần Node 22 trở lên.
