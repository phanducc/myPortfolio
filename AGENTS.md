# AGENTS.md — myPortfolio

Hướng dẫn riêng cho repo `phanducc/myPortfolio` (https://phanduc.eu.org). Khi mâu thuẫn với hướng dẫn chung, file này được ưu tiên. Quy trình PR/merge ở mục 9 đã được chủ repo cho phép sẵn.

## 1. Tổng quan

- HTML/CSS/JS thuần (ES Modules), chạy trên **Cloudflare Workers + static assets** (`wrangler.jsonc`). `worker.js` chỉ xử lý `/api/*` (`run_worker_first`), còn lại phục vụ file tĩnh từ `dist/`.
- Trang: `/` (trang chủ), `/chitieu/`, `/taisanvang/` (dữ liệu Firebase), `/games/` (8 mini-game). Cấu trúc chi tiết xem `README.md`.
- Mã dùng chung: `app/lib/` (`ui.js`, `format.js`, `finance.js`, `charts.js`, `month-picker.js`); game: `app/games/`; proxy SJC: `functions/`; test: `tests/*.test.mjs`; kiểm tra `dist/` và trình duyệt: `scripts/check.mjs`; server thử: `dev/server.mjs`.
- `dist/` là đầu ra build: không sửa tay, không commit.

## 2. Giao tiếp

- Trả lời bằng tiếng Việt, ngắn gọn, kết luận trước. Nội dung giao diện viết bằng tiếng Việt.
- Không nói một lệnh, test, review, merge hay deploy đã thành công nếu chưa chạy và chưa xem kết quả. Nói rõ giới hạn.

## 3. Cách làm việc (tiết kiệm token)

1. `git status` trước khi sửa. Không động vào, không stage thay đổi có sẵn của người dùng.
2. Chỉ đọc đúng phần liên quan: dùng `rg`/`grep -n` tìm trước, rồi đọc theo dòng; không đọc lại cả file lớn (`scripts/check.mjs`, `app/chitieu.js`, `app/taisanvang.js`, `package-lock.json`) khi không cần. Với lệnh dài, chỉ xem phần cuối (`| tail -n 30`).
3. Tìm nguyên nhân gốc; không che lỗi bằng `setTimeout` tuỳ tiện, `try/catch` nuốt lỗi hay sửa lan man.
4. Sửa nhỏ nhất mà đủ; theo mẫu sẵn có trong file lân cận; không refactor hay thêm thư viện khi không cần.
5. Giữ nguyên hành vi và bố cục ngoài phạm vi việc được giao.
6. Comment trong code (nếu cần) viết ngắn bằng tiếng Việt như phần còn lại của repo. Không để lại `TODO`, `console.log` gỡ lỗi, `debugger`, code chết hay code bị comment.
7. Không bịa API, lệnh, biến môi trường hay script. Kiểm tra `package.json` và mã nguồn trước.

## 4. Skill và plugin nên dùng

Đọc `SKILL.md` của skill tương ứng trước khi làm (chỉ đọc skill khớp việc, không nạp hết):

| Việc | Skill / công cụ |
|---|---|
| HTML/CSS/JS hiện đại, tương thích trình duyệt | `modern-web-guidance-plugin/modern-web-guidance` |
| Viết kịch bản Playwright thử một luồng riêng | `webapp-testing` (dùng lại cách mock trong `scripts/check.mjs`) |
| Core Web Vitals, tốc độ tải | `cloudflare/web-perf` |
| Soi trang thật: console, network, DOM, ảnh chụp, Lighthouse, hiệu năng | MCP `chrome-devtools-plugin` + skill `chrome-devtools`, `a11y-debugging`, `debug-optimize-lcp` |
| Worker, `wrangler.jsonc`, rate limit binding | `cloudflare/workers-best-practices`, `cloudflare/wrangler`; MCP `cloudflare` (`docs`, `search`) để tra tài liệu |
| Firestore, Security Rules | `firebase/firebase_firestore`, `firebase/firebase_security_rules_auditor`; viết rules phải qua subagent `firestore-rules-author` |
| PR, check, merge | CLI `gh` (plugin `github`) |

Ưu tiên chạy `scripts/check.mjs --browser` cho kiểm thử lặp lại; chỉ mở chrome-devtools/browser subagent khi cần xem trực quan hoặc gỡ lỗi một luồng cụ thể.

## 5. Lệnh

| Mục đích | Lệnh |
|---|---|
| Cài phụ thuộc | `npm ci` (khi thiếu `node_modules` hoặc lockfile đổi) |
| Chạy bản gốc | `npm run dev` (`node dev/server.mjs`; thêm `--mock` để dùng `dev/sample-data.json` thay SJC) |
| Chạy bản build | `npm run build` rồi `DIST=1 node dev/server.mjs --mock` (cổng 3000, đổi bằng `PORT=`) |
| Lint / định dạng | `npm run lint` / `npm run format` (Biome) |
| Kiểm tra kiểu | `npm run typecheck` (TypeScript `checkJs`) |
| Unit test | `npm test` |
| Kiểm tra `dist/` + HTTP/header/404/429 | `npm run check` |
| Kiểm tra trình duyệt | `node scripts/check.mjs --browser` (Playwright + axe; tự tìm Chrome qua `CHROME_PATH` hoặc `/usr/bin/google-chrome`) |
| Cổng đầy đủ | `npm run verify && node scripts/check.mjs --browser` |

- `npm run verify` = lint + typecheck + test + build + check, **không** gồm `--browser`.
- CI (`.github/workflows/ci.yml`) chạy lint, typecheck, test, build và `check.mjs --browser` trên mỗi PR; Cloudflare `Workers Builds` chạy `npm run build`.
- `wrangler` không có trong devDependencies. API thử bằng `dev/server.mjs` (có proxy SJC + rate limit, `RATE_LIMIT_MAX=`) và `tests/worker.test.mjs`. Chỉ dùng `npx wrangler dev` khi chủ repo đồng ý; không đăng nhập hay đổi credential Cloudflare.

## 6. Kiểm thử theo loại thay đổi

| Thay đổi | Bắt buộc |
|---|---|
| Chỉ tài liệu (`*.md`) | Xem diff; không cần chạy code. `README.md`/`AGENTS.md` không được vào `dist/` |
| Logic JS / `app/lib/` | `npm run verify`; thêm hoặc sửa test trong `tests/` khi đổi nghiệp vụ (`finance.js`, `format.js`, game) |
| Giao diện, CSS, HTML | `npm run verify && node scripts/check.mjs --browser`; xem thực tế ở 1280px, 390px, 320px (không tràn ngang) |
| Worker / `functions/` | `npm run verify`; thử đủ 200, 400, 404, 405, 429 (`tests/worker.test.mjs`, `tests/sjc.test.mjs`) |
| Build, `_headers`, `sw.js`, `PUBLIC` | Cổng đầy đủ; kiểm tra file/route sinh ra trong `dist/` |
| Đổi bố cục, màu, hiệu năng trang | Thêm Lighthouse qua MCP `chrome-devtools-plugin` (`lighthouse_audit`) trên bản `DIST=1` |

- Kiểm thử bản build (`DIST=1`), không chỉ bản gốc. Sau mỗi lần sửa nguồn phải `npm run build` lại.
- Đi hết luồng người dùng liên quan (thêm, sửa, xoá, tải lại) và xem console/network không có lỗi.
- `/chitieu/`, `/taisanvang/` thử bằng `window.PDCloud` giả: chặn `/app/firebase.js` (bản gốc) hoặc `**/_a/app/firebase.*.js` (bản build), dùng `MOCK_FIREBASE_JS` trong `scripts/check.mjs` (có `onUser`, `watch`, `put`, `remove`, `moveDoc`, `putMany`, `replaceAll`). Không dùng dữ liệu hay tài khoản thật, không ghi lên Firestore thật.
- Không nới hay bỏ check để PR qua. Check nào không chạy được thì nói lý do và đánh dấu `PARTIAL`.

## 7. Build và file công khai

`scripts/build.mjs` chỉ đưa vào `dist/` các mục trong mảng `PUBLIC` (`index.html`, `404.html`, `base.css`, `style.css`, `_headers`, `manifest.webmanifest`, `speculation.json`, `sitemap.xml`, `robots.txt`, `sw.js`, `favicon.ico`, `apple-touch-icon.png`, `chitieu`, `taisanvang`, `games`, `app`, `assets`); hash tài nguyên vào `dist/_a/`, bundle ESM bằng esbuild, sinh `sw.js` và tự kiểm tra (fail nếu có `'unsafe-inline'`, `style=`, `on*=` hay `<script>` inline).

- File/thư mục mới ở gốc mà không thêm vào `PUBLIC` sẽ 404. File mới trong `app/`, `assets/`… tự được đưa vào.
- Trang mới `/ten-trang/`: thêm `'ten-trang'` vào `PUBLIC` và `HTML_ROUTES`, thêm vào `sitemap.xml`, `_headers` (Cache-Control) nếu giống các trang khác.
- Không bao giờ thêm vào `PUBLIC`: `.git`, `.github`, `worker.js`, `functions`, `dev`, `scripts`, `tests`, `types`, `firestore.rules`, `README.md`, `AGENTS.md`, `biome.json`, `jsconfig*.json`, `package*.json`, thư mục tạm (như `_ref_kt/`).
- Danh sách game ở `games/index.html` phải khớp `app/games/catalog.js` (có test `tests/content-sync.test.mjs`).

## 8. Bảo mật, Firebase, API

- Repo công khai: không commit bí mật, `.env`, dữ liệu cá nhân (số điện thoại, địa chỉ, tuổi, tên trường, email thật), file bàn giao nội bộ hay bản xuất dữ liệu.
- Dữ liệu không tin cậy (người dùng, API, Firestore, localStorage) đưa vào `innerHTML` phải qua `esc()` trong `app/lib/format.js`, hoặc dùng `textContent`/DOM API.
- CSP chặt trong `_headers` (không `'unsafe-inline'`, `script-src 'self' https://apis.google.com`, `connect-src` chỉ `*.googleapis.com`, `*.firebaseapp.com`, `*.firebaseio.com`). Mọi script/style nằm ở file riêng. Thư viện ngoài: ưu tiên gói npm bundle qua esbuild hoặc `app/vendor/`; nếu buộc thêm origin thì chỉ thêm đúng origin cần.
- Firestore: 3 collection `chitieu`, `tietkiem`, `vang`. Cấu hình trong `app/firebase.js` công khai theo thiết kế; quyền do Security Rules (bản thật ở Firebase Console; `firestore.rules` là bản tham khảo với email mẫu `EMAIL_CUA_BAN@gmail.com`: từ chối mặc định, chỉ email chủ web đã xác minh, kiểm tra chặt schema). Không nới rules, xác thực hay validate để tính năng chạy được.
- `/api/sjc/*`: chỉ `id` 49 và 188 (`ALLOWED_IDS` trong `functions/_lib/sjc.js`), `days` làm tròn lên 7/30/90, giới hạn 30 lượt/60 giây mỗi IP (binding `SJC_RATE_LIMITER`, trả 429 + `Retry-After`), `/api/*` khác trả 404. Không mở rộng hợp đồng này khi chưa được đồng ý.

## 9. Git, PR, merge

- Được phép sẵn: tạo nhánh, commit, đẩy, tạo PR vào `main` và **merge khi mọi check đạt**, không cần hỏi.
- Trước khi tạo nhánh: `git fetch origin` và tách từ `origin/main` mới nhất (tránh xung đột như PR #47). Kiểm tra đã có PR liên quan chưa (`gh pr list`).
- Chỉ `git add <đường dẫn cụ thể>`; không `git add -A`, `git commit -a`. Không commit `dist/`.
- Trước PR: xem toàn bộ `git diff origin/main...HEAD`. Mô tả PR dùng `gh pr create/edit --body-file - <<'EOF'` (heredoc nháy đơn để backtick không bị bash thực thi).
- Merge khi: PR `MERGEABLE`, chỉ chứa thay đổi của việc được giao, CI `verify` và `Workers Builds: my-portfolio` đều `SUCCESS`. Dùng **merge commit**: `gh pr merge <số> --merge --match-head-commit <SHA đầy đủ>` (không squash/rebase).
- Sau merge: `git fetch origin && git checkout main && git merge --ff-only origin/main`.
- Sau deploy: kiểm tra ẩn danh, chỉ đọc các URL bị ảnh hưởng trên https://phanduc.eu.org (nếu mạng cho phép); không đăng nhập, không ghi dữ liệu thật. Không kiểm tra được thì ghi "chưa xác minh deploy" và đánh `PARTIAL`.
- **Phải hỏi trước**: ghi đè lịch sử (`push --force`, `reset --hard`), xoá nhánh/repo; đổi Firestore rules/schema, secrets, DNS, cấu hình Cloudflare (`wrangler.jsonc`), CI; đổi hợp đồng `/api/*`; thêm phụ thuộc mới; deploy thủ công hay việc phát sinh chi phí. Sửa `PUBLIC`/`HTML_ROUTES` để thêm trang theo yêu cầu thì không cần hỏi.

## 10. Giao diện

- Nền đen sâu `#050507` trên bầu trời sao, màu chủ đạo hồng phấn `#fccbe0`, bảng màu pastel tương phản mạnh (biến trong `base.css`). Giữ bố cục hiện có; không đổi trang khác khi làm việc ở một trang.
- **Không dùng hiệu ứng liquid glass và hiệu ứng theo chuột.**
- Ảnh WebP. Phông **Nunito** tự lưu ở `assets/fonts/` (`vietnamese` + `latin`, `preload`, `font-display: swap`, face `Nunito Fallback`), không dùng Google Fonts.
- Icon: **Material Symbols SVG** (`Outlined`, `FILL 1`, `Weight 700`, `Grade 200`, `Optical size 24`) trong `assets/icons/`, vẽ bằng CSS mask (`.mi`, helper `icon()` trong `app/lib/ui.js`). Tải từ `https://fonts.gstatic.com/s/i/short-term/release/materialsymbolsoutlined/<tên>/wght700grad200fill1/24px.svg`. Dùng icon thay `▲ ▼ ■ →`; giá trị 0 hiện icon `=`.
- Bảng: pill tăng/giảm `min-width: 116px`; cột chênh lệch `/chitieu/` dùng `.dwrap` + `.dnote` (`92px`).
- Rule theo `id` (`#tc-tiles`, `#pl-tiles`, `#sjc-tiles`…) thắng rule theo class dù class viết sau.

## 11. Nghiệp vụ `/chitieu/`

Tổng thu / Tổng chi tính từ chênh lệch tổng tài sản giữa hai lần nhập liên tiếp: tăng là thu, giảm là chi; cùng ngày thì bù trừ; ngày bỏ trống thì dồn vào lần nhập kế tiếp. Mốc `tietkiem` áp dụng từ ngày mốc trở đi (trước mốc đầu tiên là 0). Logic ở `app/lib/finance.js`, test ở `tests/finance.test.mjs`.

## 12. Truy cập (WCAG 2.1 AA)

- Mỗi trang có `.skip-link` ("Bỏ qua tới nội dung") và `<main id="main" tabindex="-1">`.
- Vùng bấm: `>= 44px` khi `<= 720px`, `>= 24px` trên máy tính; vùng mở rộng không chồng nhau. Nút lặp theo dòng (Sửa/Xoá) có `aria-label` nêu rõ dòng/ngày.
- `sheet()` (`app/lib/ui.js`): `role="dialog"`, `aria-modal="true"`, giữ Tab, `Esc` đóng, trả focus về nút đã mở. Hộp xác nhận dùng `<dialog class="confirm-dialog">` + `.showModal()`.
- `.chart-scroll`: `role="region"` + `aria-label`; `tabindex="0"` do `ui.js` bật qua `ResizeObserver` khi thật sự cuộn được.
- Chữ phụ không mờ hơn `--ink-3`; viền ô nhập tương phản `>= 3:1`; tăng/giảm luôn có icon và dấu +/−.
- `<= 380px`: `.tiles`, `#tc-tiles`, `#pl-tiles`, `#sjc-tiles`, `.sk-grid` xếp 1 cột.
- Tôn trọng `prefers-reduced-motion` (tắt chuyển động CSS và `IntersectionObserver`).
- Khi đo axe thủ công: đợi hiệu ứng `.fx-in` chạy xong, nếu không sẽ báo sai lỗi tương phản.

## 13. Tự review và hoàn thành

Trước khi báo xong hoặc mở PR: xem `git status` và toàn bộ diff; không có file sinh ra, bí mật, code gỡ lỗi, thay đổi ngoài phạm vi; file công khai mới đã có trong `PUBLIC`; đã xét race/teardown (vòng lặp game, listener, `ResizeObserver`), validate đầu vào, escape đầu ra, a11y, responsive. Không merge khi còn lỗi nghiêm trọng đã biết. Build đạt không có nghĩa là luồng UI đúng.

## 14. Báo cáo cuối

Bằng tiếng Việt, ngắn:

1. **Kết quả**: đã đổi gì, vì sao.
2. **File**: các file chính.
3. **Kiểm tra**: lệnh đã chạy và kết quả thật.
4. **Trình duyệt**: trang, luồng, kích thước đã thử (hoặc lý do chưa thử).
5. **Review**: rủi ro đã xét, vấn đề còn mở.
6. **Git/deploy**: commit, PR, cách merge, tình trạng xác minh deploy.
7. **Trạng thái**: `PASS`, `PARTIAL` hoặc `FAIL` (không ghi `PASS` nếu có check hỏng, còn lỗi nghiêm trọng hoặc chưa có bằng chứng deploy).
