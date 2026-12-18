# Ghi chú cho người và AI làm việc trong repo này

Web cá nhân `phanduc.eu.org` (repo công khai `phanducc/myPortfolio`, HTML/CSS/JS thuần) chạy trên **Cloudflare Workers + static assets** (`worker.js` chỉ xử lý `/api/*`, các đường dẫn khác phục vụ file tĩnh từ `dist/`). Gồm trang chủ `/` (dùng GSAP), `/chitieu/`, `/taisanvang/` và `/games/`. Xem `README.md` để biết cấu trúc chi tiết (`CLAUDE.md` trỏ thẳng tới file này qua `@AGENTS.md`).

## Thêm file hoặc thư mục công khai (quan trọng)

Khi deploy, `wrangler.jsonc` tự chạy `npm run build` (`scripts/build.mjs`), chỉ đưa vào `dist/` những mục liệt kê trong mảng `PUBLIC` ở đầu file (`index.html`, `style.css`, `_headers`, `chitieu`, `taisanvang`, `games`, `app`, `assets`). Worker phục vụ `dist/`, nên **thêm file hay thư mục mới ở thư mục gốc mà không thêm vào `PUBLIC` thì file đó không có trên web** (trả 404). Thư mục con của mục đã có (ví dụ file mới trong `assets/` hay `app/`) thì tự được đưa vào.

- Thêm trang mới (ví dụ `/ten-trang/index.html`): thêm `'ten-trang'` vào `PUBLIC`.
- Thêm file lẻ ở gốc (ví dụ `robots.txt`, `favicon.ico`): thêm tên file vào `PUBLIC`.
- Không bao giờ thêm `.git`, `worker.js`, `functions`, `dev`, `scripts`, `firestore.rules`, `README.md` hay thư mục tạm (như `_ref_kt/`) vào `PUBLIC`.
- Thử trước khi đẩy: `npm run build` rồi `DIST=1 node dev/server.mjs --mock` (mặc định cổng 3000, đổi bằng `PORT=...`). Sau mỗi lần sửa file nguồn phải chạy `npm run build` lại trước khi thử `DIST=1`; `node dev/server.mjs --mock` phục vụ file gốc chưa nén.

## Bảo mật

- Không đưa số điện thoại, địa chỉ, tuổi, tên trường, liên kết cá nhân nhạy cảm, file bàn giao nội bộ hay bí mật nào vào repo (repo công khai, lịch sử Git ai cũng đọc được).
- Dữ liệu `/chitieu/` và `/taisanvang/` lưu trên **Firebase Firestore** (đăng nhập Google; 3 collection: `chitieu`, `tietkiem`, `vang`, trong đó `tietkiem` là mốc số dư theo ngày). Cấu hình Firebase trong `app/firebase.js` là công khai theo thiết kế; quyền truy cập do **Firestore Security Rules** quyết định (bản thật nằm trong Firebase Console, `firestore.rules` chỉ để tham khảo; chỉ email chủ web được đọc/ghi, chưa đăng nhập bị chặn 403).
- Header bảo mật và CSP nằm trong `_headers` (script từ `'self'`, `www.gstatic.com`, `apis.google.com`; kết nối `*.googleapis.com`, `*.firebaseapp.com`, `*.firebaseio.com`; `frame-ancestors 'none'`, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, `HSTS`). Thêm thư viện hay dịch vụ bên ngoài thì phải cập nhật CSP; ưu tiên tự lưu thư viện vào `app/vendor/` thay vì gọi từ CDN. Ghi chú: `'unsafe-inline'` còn cần cho một số trang cũ có script/style trong HTML, tránh thêm mới không cần thiết.
- Proxy `/api/sjc/*` chỉ nhận `id` 49 và 188 (`ALLOWED_IDS` trong `functions/_lib/sjc.js`), `days` làm tròn lên 7, 30 hoặc 90; các đường `/api/*` khác trả 404.

## Quy ước giao diện và nội dung

- Trả lời và viết nội dung giao diện bằng **tiếng Việt**.
- Giao diện: **đen trắng thuần, nền bán trong suốt (lớp phẳng), tối**, không dùng màu khác; giữ nguyên bố cục hiện có. **Không dùng hiệu ứng liquid glass và hiệu ứng theo chuột.**
- Ảnh dùng định dạng **WebP**.
- Phông chữ: **Nunito** tự lưu trong `assets/fonts/` (`vietnamese` + `latin`), tải trước (`preload`) cả hai, `font-display: swap`, kèm face `Nunito Fallback` chỉnh theo số đo (không tải từ Google Fonts).
- Biểu tượng là **Material Symbols SVG** (`Outlined`, `FILL 1`, `Weight 700`, `Grade 200`, `Optical size 24`) lưu trong `assets/icons/`, vẽ bằng CSS mask (class `.mi`, helper `PD.icon`). Nguồn tải: `https://fonts.gstatic.com/s/i/short-term/release/materialsymbolsoutlined/<tên>/wght700grad200fill1/24px.svg`. Dùng icon SVG thay ký tự mũi tên `▲ ▼ ■ →`; giá trị 0 hiện icon `=`.
- Căn hàng bảng và số liệu: pill tăng/giảm có `min-width: 116px`; cột chênh lệch ở `/chitieu/` dùng `.dwrap` + `.dnote` rộng cố định để các dòng thẳng hàng.
- Nghiệp vụ `/chitieu/`: Tổng thu / Tổng chi tính từ chênh lệch tổng giữa hai lần nhập liên tiếp — tăng là thu, giảm là chi; cùng ngày vừa thu vừa chi thì bù trừ; ngày bỏ trống thì chênh lệch dồn vào ngày nhập kế tiếp.

## Quy ước Git và PR

- Làm xong thì đẩy lên nhánh làm việc, tạo PR vào `main` và **merge luôn, không cần hỏi lại** (chủ repo đã cho phép lâu dài).
- Trước khi merge: kiểm tra PR không xung đột **và check `Workers Builds` của Cloudflare đã thành công**.
- Merge bằng phương thức `merge` (không squash/rebase), kèm `expectedHeadSha` / `--match-head-commit`. Sau khi merge: `git fetch`, `git merge --ff-only origin/main` (và đồng bộ nhánh làm việc nếu dùng lại).
- **Việc phá huỷ** (ghi đè lịch sử Git, xoá nhánh hay repo) vẫn phải hỏi trước.

## Khả năng truy cập (WCAG 2.1 AA)

- Trang nào cũng có liên kết `.skip-link` ("Bỏ qua tới nội dung") đầu trang và `<main id="main" tabindex="-1">`.
- Trên điện thoại (`<= 720px`) nút bấm và liên kết lẻ cần vùng bấm `>= 44px` (dùng `min-height` hoặc phần tử ảo `::after`); trên máy tính dùng chuột tối thiểu `24px` (WCAG 2.2). Các nút đặt cạnh nhau không để vùng mở rộng chồng lên nhau. Nút lặp lại theo dòng (Sửa/Xoá) phải có `aria-label` nêu rõ dòng/ngày nào.
- Khung nhập trượt trên điện thoại (`PD.sheet`) là hộp thoại: có `role="dialog"`, `aria-modal="true"`, giữ Tab bên trong, trả focus về nút đã mở khi đóng/`Esc`.
- Vùng cuộn ngang (`.chart-scroll`) có `role="region"` và `aria-label`; `tabindex="0"` do `common.js` tự bật qua `ResizeObserver` chỉ khi vùng thật sự cuộn được.
- Chữ phụ không mờ hơn `--ink-3` (5,3:1), viền ô nhập 45% trắng (`>= 3:1`); tăng/giảm luôn kèm icon SVG và dấu +/−, không chỉ dựa vào màu.
- Ở `<= 380px`, các lưới ô số liệu (`.tiles`, `#tc-tiles`, `#pl-tiles`, `#sjc-tiles`) xếp 1 cột để không tràn ngang.
- Tôn trọng tuỳ chọn "giảm chuyển động" (`prefers-reduced-motion: reduce`); trang chủ không chạy hiệu ứng GSAP khi bật tuỳ chọn này.
- Kiểm tra: chạy `axe-core` trên bản `npm run build` + `DIST=1 node dev/server.mjs --mock` ở 1280px và 390px, kể cả 320px để xem có tràn ngang.

## Lưu ý kỹ thuật dễ vấp

- Cloudflare Workers Builds tự chạy `npm run build` rồi deploy `dist/`; nếu build lỗi, web giữ nguyên bản cũ.
- Khi sửa CSS cho các ô số liệu hay bảng, nhớ các rule dùng `id` (`#pl-tiles`, `#tc-tiles`, `#sjc-tiles`...) có độ ưu tiên cao hơn class.
- Khi chạy `axe-core`: đợi hiệu ứng vào (`.fx-in`) chạy xong rồi mới đo, nếu không sẽ báo sai lỗi tương phản (chữ đang hiện dần).
- Khi cần kiểm thử giao diện sau đăng nhập (`/chitieu/`, `/taisanvang/`) mà không có Firebase thật: chặn `/app/firebase.js` và trả về một `window.PDCloud` giả có `onUser`, `watch`, `put`, `remove`, `putMany`, `replaceAll`.
