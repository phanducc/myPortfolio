# AGENTS.md — myPortfolio

Web cá nhân `phanduc.eu.org` (repo công khai `phanducc/myPortfolio`, HTML/CSS/JS thuần) chạy trên **Cloudflare Workers + static assets** (`worker.js` chỉ xử lý `/api/*`, các đường dẫn khác phục vụ file tĩnh từ `dist/`). Gồm trang chủ `/`, `/chitieu/`, `/taisanvang/` và `/games/`. Xem `README.md` để biết cấu trúc chi tiết.

## Lệnh thường dùng

| Mục đích | Lệnh |
|---|---|
| Cài phụ thuộc | `npm ci` |
| Chạy thử bản gốc | `npm run dev` (tức `node dev/server.mjs`, thêm `--mock` để dùng `dev/sample-data.json` khi offline) |
| Lint, định dạng | `npm run lint`, `npm run format` (Biome) |
| Kiểm tra kiểu | `npm run typecheck` (TypeScript checkJs trên file `.js`) |
| Unit test | `npm test` (`node --test tests/*.test.mjs`) |
| Build | `npm run build` |
| Kiểm tra `dist/` | `npm run check`; thêm `node scripts/check.mjs --browser` để chạy Playwright + axe-core |
| Toàn bộ trước khi đẩy | `npm run verify` (lint, typecheck, test, build, check) |

CI (`.github/workflows/ci.yml`) chạy lint, typecheck, test, build và `node scripts/check.mjs --browser` trên mỗi PR. Chạy các lệnh tương ứng ở máy trước khi đẩy và không khẳng định đã qua nếu chưa chạy.

## Skill cho agent

Các quy trình lặp lại nằm ở `.agents/skills/<tên>/SKILL.md`: `add-public-file`, `verify-change`, `a11y-check`, `open-pr`. Dùng skill khớp với việc đang làm.

## Thêm file hoặc thư mục công khai (quan trọng)

Khi deploy, `wrangler.jsonc` tự chạy `npm run build` (`scripts/build.mjs`), chỉ đưa vào `dist/` những mục liệt kê trong mảng `PUBLIC` ở đầu file (`index.html`, `404.html`, `base.css`, `style.css`, `_headers`, `manifest.webmanifest`, `speculation.json`, `sitemap.xml`, `robots.txt`, `sw.js`, `favicon.ico`, `apple-touch-icon.png`, `chitieu`, `taisanvang`, `games`, `app`, `assets`). Worker phục vụ `dist/`, nên **thêm file hay thư mục mới ở thư mục gốc mà không thêm vào `PUBLIC` thì file đó không có trên web** (trả 404). Thư mục con của mục đã có (ví dụ file mới trong `assets/` hay `app/`) thì tự được đưa vào.

- Thêm trang mới (ví dụ `/ten-trang/index.html`): thêm `'ten-trang'` vào `PUBLIC` (và thêm vào `HTML_ROUTES` trong `scripts/build.mjs` nếu cần hash tài nguyên tĩnh).
- Thêm file lẻ ở gốc (ví dụ `robots.txt`, `favicon.ico`): thêm tên file vào `PUBLIC`.
- Không bao giờ thêm `.git`, `.github`, `worker.js`, `functions`, `dev`, `scripts`, `tests`, `types`, `firestore.rules`, `README.md`, `biome.json`, `jsconfig.json`, `jsconfig.sw.json`, `package.json`, `package-lock.json` hay thư mục tạm (như `_ref_kt/`) vào `PUBLIC`.
- Thử trước khi đẩy: `npm run verify` (hoặc `npm run build` rồi `DIST=1 node dev/server.mjs --mock`, mặc định cổng 3000, đổi bằng `PORT=...`). Sau mỗi lần sửa file nguồn phải chạy `npm run build` lại trước khi thử `DIST=1`; `node dev/server.mjs --mock` phục vụ file gốc chưa nén.

## Bảo mật

- Không đưa số điện thoại, địa chỉ, tuổi, tên trường, liên kết cá nhân nhạy cảm, file bàn giao nội bộ hay bí mật nào vào repo (repo công khai, lịch sử Git ai cũng đọc được).
- Dữ liệu `/chitieu/` và `/taisanvang/` lưu trên **Firebase Firestore** (đăng nhập Google; 3 collection: `chitieu`, `tietkiem`, `vang`, trong đó `tietkiem` là mốc số dư theo ngày áp dụng). Cấu hình Firebase trong `app/firebase.js` là công khai theo thiết kế; quyền truy cập do **Firestore Security Rules** quyết định (bản thật nằm trong Firebase Console, `firestore.rules` chỉ để tham khảo với email mẫu `EMAIL_CUA_BAN@gmail.com` — từ chối mặc định, chỉ email chủ web đã xác minh được đọc/ghi, kiểm tra chặt schema từng collection, chưa đăng nhập bị chặn 403).
- Header bảo mật và CSP chặt nằm trong `_headers` (không dùng `'unsafe-inline'`, toàn bộ script/style nằm ở file riêng; `script-src 'self' https://apis.google.com`, `connect-src` giới hạn `*.googleapis.com`, `*.firebaseapp.com`, `*.firebaseio.com`, `frame-ancestors 'none'`, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, `HSTS preload`, `COOP`, `CORP`). Thêm thư viện hay dịch vụ bên ngoài thì phải cập nhật CSP; ưu tiên cài gói npm bundle qua `esbuild` (như Firebase SDK) hoặc lưu thư viện vào `app/vendor/` thay vì gọi từ CDN bên ngoài (`gstatic.com` đã được gỡ khỏi `script-src` và `connect-src`).
- Proxy `/api/sjc/*` chỉ nhận `id` 49 và 188 (`ALLOWED_IDS` trong `functions/_lib/sjc.js`), `days` làm tròn lên 7, 30 hoặc 90, giới hạn tần suất 30 lượt/60 giây mỗi IP (`HTTP 429` + `Retry-After`); các đường `/api/*` khác trả 404. Muốn thêm loại vàng thì sửa `ALLOWED_IDS` trong `functions/_lib/sjc.js`.

## Quy ước giao diện và nội dung

- Trả lời và viết nội dung giao diện bằng **tiếng Việt**.
- Giao diện: nền đen sâu (`#050507`) trên nền bầu trời sao với màu chủ đạo hồng phấn `#fccbe0` và bảng màu pastel tương phản mạnh; giữ nguyên bố cục hiện có. **Không dùng hiệu ứng liquid glass và hiệu ứng theo chuột.**
- Ảnh dùng định dạng **WebP**.
- Phông chữ: **Nunito** tự lưu trong `assets/fonts/` (`vietnamese` + `latin`), tải trước (`preload`) cả hai, `font-display: swap`, kèm face `Nunito Fallback` chỉnh theo số đo (không tải từ Google Fonts).
- Biểu tượng là **Material Symbols SVG** (`Outlined`, `FILL 1`, `Weight 700`, `Grade 200`, `Optical size 24`) lưu trong `assets/icons/`, vẽ bằng CSS mask (class `.mi`, helper `icon()` trong `app/lib/ui.js`). Nguồn tải: `https://fonts.gstatic.com/s/i/short-term/release/materialsymbolsoutlined/<tên>/wght700grad200fill1/24px.svg`. Dùng icon SVG thay ký tự mũi tên `▲ ▼ ■ →`; giá trị 0 hiện icon `=`.
- Căn hàng bảng và số liệu: pill tăng/giảm trong bảng có `min-width: 116px`; cột chênh lệch ở `/chitieu/` dùng `.dwrap` + `.dnote` rộng cố định (`92px`) để các dòng thẳng hàng.
- Nghiệp vụ `/chitieu/`: Tổng thu / Tổng chi tính từ chênh lệch tổng tài sản giữa hai lần nhập liên tiếp — tăng là thu, giảm là chi; cùng ngày vừa thu vừa chi thì bù trừ; ngày bỏ trống thì chênh lệch dồn vào ngày nhập kế tiếp. Mốc `tietkiem` áp dụng từ ngày mốc trở đi (trước mốc đầu tiên là 0).

## Quy ước Git và PR

- Làm xong thì đẩy lên nhánh làm việc, tạo PR vào `main` và **merge luôn, không cần hỏi lại** (chủ repo đã cho phép lâu dài).
- Trước khi merge: kiểm tra PR không xung đột **và các check (`Workers Builds` của Cloudflare, CI trên GitHub Actions) đã thành công**.
- Merge bằng phương thức `merge` (không squash/rebase), kèm `expectedHeadSha` / `--match-head-commit`. Sau khi merge: `git fetch`, `git merge --ff-only origin/main` (và đồng bộ nhánh làm việc nếu dùng lại).
- **Việc phá huỷ** (ghi đè lịch sử Git, xoá nhánh hay repo) vẫn phải hỏi trước.

## Khả năng truy cập (WCAG 2.1 AA)

- Trang nào cũng có liên kết `.skip-link` ("Bỏ qua tới nội dung") đầu trang và `<main id="main" tabindex="-1">`.
- Trên điện thoại (`<= 720px`) nút bấm và liên kết lẻ cần vùng bấm `>= 44px` (dùng `min-height` hoặc phần tử ảo `::after`); trên máy tính dùng chuột tối thiểu `24px` (WCAG 2.2). Các nút đặt cạnh nhau không để vùng mở rộng chồng lên nhau. Nút lặp lại theo dòng (Sửa/Xoá) phải có `aria-label` nêu rõ dòng/ngày nào.
- Khung nhập trượt trên điện thoại (`sheet()` trong `app/lib/ui.js`) là hộp thoại: có `role="dialog"`, `aria-modal="true"`, giữ Tab bên trong, trả focus về nút đã mở khi đóng/`Esc`. Hộp thoại xác nhận dùng phần tử gốc `<dialog class="confirm-dialog">` với `.showModal()`.
- Vùng cuộn ngang (`.chart-scroll`) có `role="region"` và `aria-label`; `tabindex="0"` do `ui.js` tự bật qua `ResizeObserver` chỉ khi vùng thật sự cuộn được.
- Chữ phụ không mờ hơn `--ink-3` (5,3:1), viền ô nhập đạt tương phản `>= 3:1` (WCAG 1.4.11); tăng/giảm luôn kèm icon SVG và dấu +/−, không chỉ dựa vào màu.
- Ở `<= 380px`, các lưới ô số liệu (`.tiles`, `#tc-tiles`, `#pl-tiles`, `#sjc-tiles`, `.sk-grid`) xếp 1 cột để không tràn ngang.
- Trang chủ và các trang con tôn trọng `prefers-reduced-motion` (tắt hiệu ứng chuyển động CSS và `IntersectionObserver` khi hệ điều hành bật "giảm chuyển động").
- Kiểm tra: chạy `npm run lint && npm run typecheck && npm test && npm run build && node scripts/check.mjs --browser` (kiểm tra `axe-core` ở 1280px, 390px và kiểm tràn ngang ở 320px).

## Lưu ý kỹ thuật dễ vấp

- Cloudflare Workers Builds tự chạy `npm run build` (`wrangler.jsonc`) rồi deploy `dist/`; nếu build lỗi, web giữ nguyên bản cũ.
- Khi sửa CSS cho các ô số liệu hay bảng, nhớ các rule dùng `id` (`#pl-tiles`, `#tc-tiles`, `#sjc-tiles`...) có độ ưu tiên cao hơn class.
- Khi chạy `axe-core`: đợi hiệu ứng vào (`.fx-in`) chạy xong rồi mới đo, nếu không sẽ báo sai lỗi tương phản (chữ đang hiện dần).
- Khi cần kiểm thử giao diện sau đăng nhập (`/chitieu/`, `/taisanvang/`) mà không có Firebase thật: chặn `/app/firebase.js` (bản gốc) hoặc `**/_a/app/firebase.*.js` (bản `dist/`) và trả về một `window.PDCloud` giả có `onUser`, `watch`, `put`, `remove`, `moveDoc`, `putMany`, `replaceAll` (tham khảo `MOCK_FIREBASE_JS` trong `scripts/check.mjs`).
