# myPortfolio

Web cá nhân (tĩnh) tại phanduc.eu.org, kèm 3 ứng dụng:

| Đường dẫn | Nội dung |
|---|---|
| `/chitieu/` | Nhật ký tiền mặt + tiền tài khoản theo ngày: tổng tài sản, tiền sẵn dùng, chênh lệch, bảng theo tháng, biểu đồ thu/chi & tài sản |
| `/taisanvang/` | Tài khoản vàng (ngày mua, số chỉ, giá mua), giá vàng nhẫn SJC, biểu đồ SJC Miền Trung 30 ngày, tính lãi lỗ |
| `/games/` | 8 mini-game HTML5 thuần (2048, Flappy, Snake, Dino, Blocks, Bricks, Miner, Pairs) kèm âm thanh Web Audio, rung phản hồi, toàn màn hình và lưu kỷ lục |

## Cấu trúc

```
index.html                trang chủ portfolio + hộp thoại Case Study dự án + JSON-LD
404.html                  trang báo lỗi 404 tuỳ chỉnh (Cloudflare not_found_handling: 404-page)
chitieu/index.html        trang /chitieu
taisanvang/index.html     trang /taisanvang
games/index.html          trang /games (8 mini-game HTML5/JS thuần) + JSON-LD
base.css                  biến màu, kiểu chữ, reset và style khung nền/nút dùng chung
style.css                 giao diện trang chủ & 404 (dùng cùng base.css)
manifest.webmanifest      cấu hình PWA (biểu tượng, lối tắt)
speculation.json          Speculation Rules prefetch cho điều hướng tức thì
sitemap.xml               bản đồ trang công khai cho công cụ tìm kiếm
robots.txt                chỉ mục tìm kiếm, vị trí Sitemap & vùng riêng tư
sw.js                     Service Worker hỗ trợ ngoại tuyến (tách CORE_PRECACHE_URLS & OPTIONAL_PRECACHE_URLS)
favicon.ico               biểu tượng tab trình duyệt
apple-touch-icon.png      biểu tượng màn hình chính iOS (180×180)
assets/avatar.webp        ảnh đại diện trang chủ
assets/logo-80.webp       logo nhỏ dùng cho header/favicon (90×81)
assets/logo-176.webp      logo dùng cho màn hình đăng nhập & 404 (176×158)
assets/og-cover.png       ảnh xem trước Open Graph / Twitter (1200×630, đã nén pngquant)
assets/pwa/               biểu tượng PWA 192, 512 và maskable 512
assets/projects/          ảnh minh hoạ 6 dự án định dạng WebP (640×360)
assets/fonts/             phông Nunito tự lưu (không tải từ Google Fonts)
assets/icons/             biểu tượng Material Symbols dạng SVG (Outlined, FILL 1, Weight 700), vẽ bằng CSS mask
app/                      CSS + ES Modules ứng dụng (app-shell.css, app.css, games.css, home.js, sw-register.js, firebase.js, chitieu.js, taisanvang.js)
app/lib/                  tiện ích dùng chung (format.js, finance.js, month-picker.js, ui.js với native <dialog>, charts.js)
app/data/projects.js      dữ liệu chi tiết 6 Case Study trang chủ
app/games/                module trò chơi (hub.js, catalog.js, kit.js, sound.js, records.js, overlays.js + 8 trò chơi)
app/vendor/               thư viện cục bộ (Chart.js)
_headers                  header bảo mật (CSP chặt không 'unsafe-inline', HSTS preload, CORP, Cache-Control)
functions/                proxy giá SJC (/api/sjc/current, /api/sjc/history) và giới hạn tần suất (ratelimit.js)
tests/                    unit tests Node test runner (finance, games, content-sync, sjc, ratelimit, worker)
types/globals.d.ts        khai báo TypeScript bổ sung cho checkJs (CacheStorage.default, Window globals)
scripts/build.mjs         build + đóng gói esbuild (splitting ESM & Firebase nội bộ) + hash /_a/* + sinh sw.js + kiểm tra sau build
scripts/check.mjs         kiểm tra tĩnh dist/, HTTP/404/429/400, Playwright + axe WCAG 2.1 AA, CRUD/<dialog> và SW offline
biome.json                cấu hình linter & formatter (Biome v2) cho JS/MJS/TS/JSON
jsconfig.json             cấu hình TypeScript checkJs cho mã nguồn ứng dụng, Worker, script và tests
jsconfig.sw.json          cấu hình TypeScript checkJs riêng cho sw.js (WebWorker)
.github/workflows/ci.yml  CI tự động lint, typecheck, test, build & kiểm tra trình duyệt
.github/dependabot.yml    cập nhật tự động hằng tuần cho npm và GitHub Actions
worker.js                 Cloudflare Worker: định tuyến /api/sjc/* có rate limit 30 req/60s theo IP và log JSON có cấu trúc
firestore.rules           Security Rules tham khảo (từ chối mặc định, chỉ chủ web và kiểm tra chặt schema từng collection)
dev/server.mjs            server chạy thử trên máy (hỗ trợ --mock, DIST=1, bundle /app/firebase.js bằng esbuild, 404.html, rate limit)
```

## Dữ liệu lưu ở đâu

Số liệu lưu trên **Firebase Firestore** (project `pd-budgeting`), đăng nhập bằng Google. Dữ liệu đồng bộ giữa các thiết bị và vẫn dùng được khi mất mạng (tự đồng bộ lại sau).

- Collection `chitieu`: mỗi ngày một document `YYYY-MM-DD` gồm `date`, `cash`, `bank`.
- Collection `tietkiem`: mốc số dư tiết kiệm hiệu lực từ ngày áp dụng `{ date, value }`.
- Collection `vang`: mỗi lần mua một document gồm `date`, `chi`, `price` (đ/chỉ).
- Bảo mật nằm ở **Security Rules** ([firestore.rules](firestore.rules)): từ chối mặc định, chỉ cho phép chủ tài khoản Google đã xác minh email đọc/ghi và kiểm tra chặt schema từng collection. File trong repo giữ placeholder `EMAIL_CUA_BAN@gmail.com` — khi áp dụng lên Firestore, hãy thay bằng email Google thật của bạn trực tiếp trong Firebase Console (không commit email thật lên repo công khai) và kiểm tra trước khi dùng chính thức. Cấu hình Firebase trong `app/firebase.js` là thông tin công khai theo thiết kế, không phải bí mật.
- Nút **Xuất file sao lưu / Nhập từ file** dùng để giữ một bản sao JSON ngoài Firebase.

## Bảo mật & Hiệu năng

- Không có khoá bí mật trong repo; cấu hình Firebase là công khai theo thiết kế, quyền truy cập do Security Rules quyết định.
- Firebase SDK (`firebase/app`, `auth`, `firestore`) được đóng gói nội bộ bằng `esbuild` thay vì tải từ `gstatic.com`; `_headers` đặt CSP chặt không `'unsafe-inline'`, bỏ `gstatic.com` khỏi `script-src`/`connect-src`, kèm `Strict-Transport-Security` (`preload`), `X-Frame-Options: DENY`, `Cross-Origin-Opener-Policy`, `Cross-Origin-Resource-Policy` và `Cache-Control: immutable` cho `/_a/*`.
- Proxy `/api/sjc/*` chỉ nhận `id` 49 và 188 (`days` làm tròn lên 7, 30, 90), có giới hạn tần suất **30 yêu cầu / 60 giây / IP** (`HTTP 429` + `Retry-After`) và log JSON có cấu trúc qua Cloudflare Observability.
- Chart.js chỉ được nạp lười khi trang `/chitieu/` hoặc `/taisanvang/` cần vẽ biểu đồ; hộp thoại xác nhận dùng `<dialog>` chuẩn web; hiệu ứng trang chủ dùng CSS + `IntersectionObserver` thuần và tôn trọng `prefers-reduced-motion`.
- Không đưa số điện thoại, địa chỉ, tuổi, tên trường hay thông tin cá nhân nhạy cảm vào repo.

## Triển khai (Cloudflare Workers)

Web chạy trên **Cloudflare Workers + static assets** (cấu hình trong `wrangler.jsonc`). `worker.js` xử lý `/api/*`, các đường khác phục vụ từ `dist/` với trang báo lỗi `404.html` (`not_found_handling: "404-page"`). Push lên `main` là Cloudflare tự deploy.

Trước khi deploy, `npm run build` (`scripts/build.mjs`) hash tài nguyên theo tầng vào `dist/_a/*` (cache immutable 1 năm), đóng gói và chia chunk ES Modules bằng `esbuild` (kèm các chunk trò chơi nạp động), cập nhật URL trong CSS/JS/HTML, sinh `dist/sw.js` kèm `CACHE_VERSION`, `CORE_PRECACHE_URLS` và `OPTIONAL_PRECACHE_URLS`, đồng thời kiểm tra không có `style=` hay `<script>` nội tuyến bất hợp lệ (chỉ cho phép `application/ld+json`). Chỉ các mục trong `PUBLIC` mới vào `dist/`.

## Chạy thử & Kiểm tra trên máy

```bash
node dev/server.mjs          # phục vụ bản gốc (tự bundle /app/firebase.js) + gọi SJC thật
node dev/server.mjs --mock   # dùng dev/sample-data.json, chạy offline
npm run lint                 # kiểm tra định dạng & lint bằng Biome
npm run typecheck            # kiểm tra kiểu JS bằng TypeScript (checkJs)
npm test                     # chạy toàn bộ unit tests
npm run verify               # lint + typecheck + test + build + check HTTP
# Kiểm tra đầy đủ gồm trình duyệt Chromium, WCAG 2.1 AA, CRUD/<dialog> và SW offline:
node scripts/check.mjs --browser
```

Cần Node 22 trở lên.

## Hướng dẫn cho AI agent (Claude, Codex, Gemini)

Quy tắc làm việc và skill của repo dùng chung cho mọi công cụ agent:

| Đường dẫn | Nội dung |
|---|---|
| `AGENTS.md` | Quy tắc chính của repo (lệnh, quy ước code, build, bảo mật, Git/PR). Nguồn duy nhất, các file dưới đây chỉ trỏ về đây |
| `.agents/skills/<tên>/SKILL.md` | Skill theo từng quy trình, mỗi file có frontmatter `name` và `description` |
| `CLAUDE.md` | Chỉ chứa `@AGENTS.md`, để Claude Code nạp `AGENTS.md` |
| `GEMINI.md` | Chỉ chứa `@AGENTS.md`, để Gemini CLI nạp `AGENTS.md` |

Cách mỗi công cụ đọc:

- **Codex**: tự đọc `AGENTS.md` ở thư mục gốc và skill trong `.agents/skills/`.
- **Claude Code**: tự đọc `CLAUDE.md`, file này nạp `AGENTS.md`. `AGENTS.md` liệt kê tên skill; khi cần, mở `.agents/skills/<tên>/SKILL.md` để làm theo.
- **Gemini CLI**: tự đọc `GEMINI.md`, file này nạp `AGENTS.md`. Cách làm với skill giống Claude Code.

Chỉ sửa `AGENTS.md` và `.agents/skills/`; không sao chép nội dung sang `CLAUDE.md` hay `GEMINI.md`.
