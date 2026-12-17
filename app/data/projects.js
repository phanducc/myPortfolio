// Dữ liệu chi tiết các dự án hiển thị trong hộp thoại Case Study trên trang chủ.

export const CASE_STUDIES = {
  'totp-lock': {
    title: 'Khoá cửa thông minh ESP32 dùng TOTP',
    cat: 'Dự án nổi bật · Phần cứng',
    icon: 'mi-lock',
    tone: 'accent',
    image: '/assets/projects/totp-lock.webp',
    imageAlt: 'Minh hoạ màn hình mã TOTP 6 số và sơ đồ mạch PCB 2 lớp cho ESP32',
    summary:
      'Hệ thống khoá cửa dùng chuẩn xác thực hai yếu tố TOTP (RFC 6238) ngoại tuyến trên ESP32, tương thích với Google Authenticator và đồng bộ nhật ký mở khoá.',
    problem:
      'Cần cơ chế mở khoá đổi mã liên tục mỗi 30 giây, dùng được ngay cả khi mạng nội bộ không ổn định, phân biệt nhiều người dùng nhưng vẫn lưu lại lịch sử mở cửa tập trung.',
    highlights: [
      'Sinh và kiểm tra mã TOTP 6 số chuẩn RFC 6238 trực tiếp trên ESP32 theo thời gian thực.',
      'Hỗ trợ nhiều khoá bí mật riêng cho từng người dùng, dễ dàng nhận diện ai vừa mở khoá.',
      'Gửi nhật ký mở cửa qua HTTPS tới Google Apps Script để ghi tự động vào Google Sheets.',
      'Tự thiết kế sơ đồ nguyên lý và bố trí mạch in PCB 2 lớp hoàn chỉnh trên EasyEDA.',
    ],
    specs: [
      ['Vi điều khiển', 'ESP32 (C++)'],
      ['Chuẩn mã hoá', 'TOTP 6 số · chu kỳ 30 giây (RFC 6238)'],
      ['Nhật ký', 'HTTPS → Google Apps Script → Sheets'],
      ['Phần cứng', 'Sơ đồ nguyên lý & PCB 2 lớp (EasyEDA)'],
    ],
    tags: ['ESP32', 'C++', 'TOTP (RFC 6238)', 'Google Apps Script', 'EasyEDA'],
    link: 'https://github.com/phanducc/TOTP-Lock',
    linkLabel: 'Xem mã nguồn trên GitHub',
    linkIcon: 'mi-code',
  },
  'cpu-16bit': {
    title: 'CPU 16-bit và khoá số 4 chữ số',
    cat: 'Kiến trúc máy tính · Phần cứng',
    icon: 'mi-board',
    tone: 'mint',
    image: '/assets/projects/cpu-16bit.webp',
    imageAlt: 'Sơ đồ khối kiến trúc Harvard CPU 16-bit, ALU và khoá số 4 chữ số BCD',
    summary:
      'Bộ xử lý 16-bit kiến trúc Harvard thiết kế hoàn toàn từ cổng logic trên Logisim-evolution, chạy chương trình khoá số BCD 4 chữ số.',
    problem:
      'Hiểu sâu cách một bộ xử lý đọc lệnh, giải mã tín hiệu điều khiển và thực thi phép tính ở mức thanh ghi thay vì chỉ lập trình ở mức cao.',
    highlights: [
      'Thiết kế ALU 16-bit thực hiện cộng, trừ, AND, OR cùng các cờ trạng thái kiểm tra điều kiện.',
      'Tách riêng bộ nhớ ROM chứa lệnh và RAM dữ liệu theo kiến trúc Harvard, kèm bộ đếm chương trình và bộ giải mã 7 lệnh.',
      'Viết chương trình máy cho phép đặt mật mã 4 chữ số BCD, so khớp mật mã nhập vào và báo trạng thái mở/khoá bằng đèn LED.',
    ],
    specs: [
      ['Kiến trúc', 'Harvard 16-bit (ROM lệnh + RAM dữ liệu)'],
      ['Tập lệnh', '7 lệnh cơ bản · ALU +, −, AND, OR'],
      ['Ứng dụng chạy thử', 'Khoá số 4 chữ số BCD + LED trạng thái'],
      ['Môi trường', 'Logisim-evolution'],
    ],
    tags: ['Logisim-evolution', 'Kiến trúc máy tính', 'ALU', 'ROM/RAM', 'BCD'],
    link: 'https://github.com/phanducc/16bit-digital-lock-logisim',
    linkLabel: 'Xem mã nguồn trên GitHub',
    linkIcon: 'mi-code',
  },
  'arduino-calc': {
    title: 'Máy tính bỏ túi dùng Arduino',
    cat: 'Vi điều khiển · Phần cứng',
    icon: 'mi-calculate',
    tone: 'mint',
    image: '/assets/projects/arduino-calc.webp',
    imageAlt: 'Minh hoạ máy tính Arduino Uno với màn hình LCD 16x2 và bàn phím ma trận 4x4',
    summary:
      'Đồ án môn Thiết kế máy tính bỏ túi trên nền tảng ATmega328P, xử lý biểu thức dấu phẩy động nhiều phép tính và hiển thị lên màn hình LCD I2C.',
    problem:
      'Xử lý biểu thức có ngoặc và thứ tự ưu tiên nhân chia trước cộng trừ trên vi điều khiển RAM hạn chế mà vẫn giữ phản hồi phím nhanh và an toàn khi chia cho 0.',
    highlights: [
      'Cài đặt thuật toán Shunting-yard chuyển biểu thức trung tố sang ký pháp Ba Lan ngược (RPN) rồi tính trên ngăn xếp.',
      'Quét bàn phím ma trận 4×4 kết hợp chống dội phím (debounce) và hiển thị kết quả rõ trên LCD I2C.',
      'Lưu 5 kết quả tính gần nhất và kiểm tra lỗi chia cho 0 hoặc tràn số trước khi in kết quả.',
    ],
    specs: [
      ['Vi điều khiển', 'Arduino Uno (ATmega328P)'],
      ['Thuật toán', 'Shunting-yard & ngăn xếp RPN'],
      ['Giao tiếp phần cứng', 'LCD I2C · Bàn phím ma trận 4×4'],
      ['Tính năng an toàn', 'Lưu 5 kết quả gần nhất · chặn chia 0 / tràn số'],
    ],
    tags: ['C/C++', 'Arduino Uno', 'LCD I2C', 'Keypad 4x4', 'RPN'],
    link: 'https://github.com/phanducc/mini-calc-atmega328p',
    linkLabel: 'Xem mã nguồn trên GitHub',
    linkIcon: 'mi-code',
  },
  'circle-fight': {
    title: 'Game 2D Circle Fight',
    cat: 'Trò chơi C++ · Phần mềm',
    icon: 'mi-games',
    tone: 'sky',
    image: '/assets/projects/circle-fight.webp',
    imageAlt: 'Minh hoạ màn chơi 2D Circle Fight với chướng ngại vật, đường đi và vạch đích',
    summary:
      'Trò chơi 2D điều khiển nhân vật né chướng ngại vật qua 3 màn chơi với đồng hồ bấm giờ và bảng lưu thành tích nhanh nhất.',
    problem:
      'Tách biệt logic va chạm, chuyển màn bằng C++ hướng đối tượng đồng thời nạp bản đồ thiết kế trực quan từ công cụ Tiled.',
    highlights: [
      'Xây dựng kiến trúc game theo hướng đối tượng với thư viện đồ hoạ SFML.',
      'Đọc trực tiếp file bản đồ .tmx thiết kế từ Tiled thông qua thư viện tmxlite.',
      'Hoàn thiện 3 màn chơi độ khó tăng dần, tích hợp bộ đếm thời gian và lưu kỷ lục hoàn thành.',
    ],
    specs: [
      ['Ngôn ngữ', 'C++ (hướng đối tượng)'],
      ['Đồ hoạ & âm thanh', 'SFML'],
      ['Nạp bản đồ', 'Tiled (.tmx) + tmxlite'],
      ['Nội dung', '3 màn chơi · đồng hồ bấm giờ & kỷ lục'],
    ],
    tags: ['C++', 'SFML', 'OOP', 'Tiled', 'tmxlite'],
    link: 'https://github.com/phanducc/circle_fight',
    linkLabel: 'Xem mã nguồn trên GitHub',
    linkIcon: 'mi-code',
  },
  freefilm: {
    title: 'Freefilm',
    cat: 'Ứng dụng web · Phần mềm',
    icon: 'mi-movie',
    tone: 'sky',
    image: '/assets/projects/freefilm.webp',
    imageAlt: 'Minh hoạ giao diện xem phim nền tối Freefilm tối ưu tốc độ trên Cloudflare',
    summary:
      'Website xem phim trực tuyến nền tối gọn nhẹ, lấy danh mục và chi tiết phim từ API bên ngoài và triển khai qua mạng biên Cloudflare.',
    problem:
      'Mang lại trải nghiệm duyệt danh sách phim, tìm kiếm và xem phát lại mượt mà ngay cả trên kết nối di động tốc độ trung bình.',
    highlights: [
      'Viết bằng HTML, CSS và JavaScript thuần không phụ thuộc framework nặng.',
      'Tối ưu tải trang, phân trang và gọi API bất đồng bộ để hiển thị nội dung nhanh.',
      'Triển khai trên hạ tầng Cloudflare giúp phản hồi tĩnh nhanh ở nhiều khu vực.',
    ],
    specs: [
      ['Công nghệ', 'HTML/CSS/JS thuần'],
      ['Nguồn dữ liệu', 'REST API JSON bên thứ ba'],
      ['Triển khai', 'Cloudflare Edge'],
      ['Mục tiêu', 'Giao diện gọn, tốc độ mở trang nhanh'],
    ],
    tags: ['HTML/CSS/JS', 'REST API', 'Cloudflare'],
    link: 'https://freefilm.pp.ua',
    linkLabel: 'Mở trang Freefilm',
    linkIcon: 'mi-arrow-outward',
  },
  'portfolio-app': {
    title: 'Web cá nhân và sổ chi tiêu',
    cat: 'Web & Đám mây · Phần mềm',
    icon: 'mi-insights',
    tone: 'sky',
    image: '/assets/projects/portfolio-app.webp',
    imageAlt: 'Minh hoạ biểu đồ theo dõi tổng tài sản và giá vàng SJC',
    summary:
      'Chính trang web portfolio này, tích hợp 8 trò chơi Canvas cùng hai công cụ cá nhân: sổ thu chi theo ngày và theo dõi tài sản vàng SJC.',
    problem:
      'Cần một bộ công cụ cá nhân đăng nhập được trên cả máy tính lẫn điện thoại, xem được khi mất mạng nhưng tuyệt đối chỉ chủ tài khoản mới truy cập dữ liệu.',
    highlights: [
      'Bảo vệ dữ liệu bằng Firebase Auth + Firestore Security Rules kết hợp bộ nhớ đệm ngoại tuyến multi-tab.',
      'Viết Cloudflare Worker làm proxy cho API giá vàng SJC (cache 5–30 phút, fallback stale và giới hạn tần suất).',
      'Triển khai CSP chặt bỏ hoàn toàn inline script/style, đặt cache immutable cho file mã băm và hỗ trợ offline qua Service Worker.',
    ],
    specs: [
      ['Frontend', 'HTML/CSS/JS thuần · Chart.js · 8 Canvas games'],
      ['Backend / Dữ liệu', 'Cloudflare Workers · Firebase Auth & Firestore'],
      ['Bảo mật', 'CSP không unsafe-inline · CORS/COOP/CORP · Rate Limit'],
      ['Hiệu năng', 'File tĩnh gắn mã băm + immutable + SW offline'],
    ],
    tags: ['JavaScript', 'Cloudflare Workers', 'Firebase', 'Chart.js', 'PWA'],
    link: 'https://github.com/phanducc/myPortfolio',
    linkLabel: 'Xem mã nguồn trên GitHub',
    linkIcon: 'mi-code',
  },
};
