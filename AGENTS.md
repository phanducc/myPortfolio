# Ghi chú cho người và AI làm việc trong repo này

Web cá nhân phanduc.eu.org (HTML/CSS/JS thuần) chạy trên Cloudflare Workers + static assets. Xem `README.md` để biết cấu trúc.

## Thêm file hoặc thư mục công khai (quan trọng)

Khi deploy, `scripts/build.mjs` chỉ đưa vào `dist/` những mục liệt kê trong mảng `PUBLIC` ở đầu file. Worker phục vụ `dist/`, nên **thêm file hay thư mục mới ở thư mục gốc mà không thêm vào `PUBLIC` thì file đó không có trên web** (trả 404). Thư mục con của mục đã có (ví dụ file mới trong `assets/` hay `app/`) thì tự được đưa vào.

- Thêm trang mới (ví dụ `/ten-trang/index.html`): thêm `'ten-trang'` vào `PUBLIC`.
- Thêm file lẻ ở gốc (ví dụ `robots.txt`, `favicon.ico`): thêm tên file vào `PUBLIC`.
- Không bao giờ thêm `.git`, `.github`, `worker.js`, `functions`, `dev`, `scripts`, `tests`, `types`, `firestore.rules`, `README.md`, `biome.json`, `jsconfig.json`, `jsconfig.sw.json`, `package.json`, `package-lock.json` vào `PUBLIC`.
- Thử trước khi đẩy: `npm run verify` (hoặc `npm run build` rồi `DIST=1 node dev/server.mjs --mock`), mở trang mới và kiểm tra.

## Bảo mật

- Header bảo mật và CSP nằm trong `_headers`. Thêm thư viện hay dịch vụ bên ngoài thì phải cập nhật CSP; ưu tiên cài gói npm bundle qua `esbuild` (như Firebase SDK) hoặc lưu thư viện vào `app/vendor/` thay vì gọi từ CDN bên ngoài (`gstatic.com` đã được gỡ khỏi `script-src` và `connect-src`).
- Không đưa số điện thoại, địa chỉ, tuổi, tên trường hay bí mật nào vào repo (repo công khai, lịch sử Git ai cũng đọc được).
- Proxy `/api/sjc/*` chỉ nhận `id` 49 và 188; muốn thêm loại vàng thì sửa `ALLOWED_IDS` trong `functions/_lib/sjc.js`.

## Quy ước

- Trả lời và viết nội dung giao diện bằng tiếng Việt.
- Ảnh dùng định dạng WebP. Biểu tượng là SVG trong `assets/icons/`, vẽ bằng CSS mask (`.mi`).
- Giao diện nền đen sâu (`#050507`) trên nền bầu trời sao với màu chủ đạo hồng phấn `#fccbe0` và bảng màu pastel tương phản mạnh; giữ nguyên bố cục hiện có.
- Làm xong thì đẩy lên nhánh làm việc, rồi tạo PR và merge luôn, không cần hỏi lại (chủ repo đã cho phép lâu dài). Trước khi merge kiểm tra PR không xung đột. Việc phá huỷ (ghi đè lịch sử, xoá nhánh hay repo) vẫn phải hỏi trước.

## Khả năng truy cập (WCAG 2.1 AA)

- Trang nào cũng có liên kết `.skip-link` đầu trang và `<main id="main" tabindex="-1">`.
- Trên điện thoại (<= 720px) nút bấm và liên kết lẻ cần vùng bấm >= 44px (dùng `min-height` hoặc phần tử ảo `::after`); trên máy tính dùng chuột thì tối thiểu 24px (WCAG 2.2). Các nút đặt cạnh nhau không để vùng mở rộng chồng lên nhau. Nút lặp lại theo dòng (Sửa/Xoá) phải có `aria-label` nêu rõ dòng nào.
- Khung nhập trượt trên điện thoại (`sheet()` trong `app/lib/ui.js`) là hộp thoại: có `role="dialog"`, giữ Tab bên trong, trả focus khi đóng. Hộp thoại xác nhận dùng phần tử gốc `<dialog class="confirm-dialog">` với `.showModal()`. Vùng cuộn ngang (`.chart-scroll`) có `role="region"` và `aria-label`; `tabindex="0"` do `ui.js` tự bật khi vùng thật sự cuộn được.
- Chữ phụ không mờ hơn `--ink-3` (5,3:1), viền ô nhập >= 3:1; tăng/giảm luôn kèm icon và dấu +/−, không chỉ dựa vào màu.
- Trang chủ và các trang con tôn trọng `prefers-reduced-motion` (tắt hiệu ứng chuyển động CSS và `IntersectionObserver` khi hệ điều hành bật "giảm chuyển động").
- Kiểm tra: chạy `npm run lint && npm run typecheck && npm test && npm run build && node scripts/check.mjs --browser` (kiểm tra axe-core ở 1280px, 390px và kiểm tràn ngang ở 320px).
