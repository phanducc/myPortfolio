// Đăng ký Service Worker sau khi trang ổn định để không ảnh hưởng TBT/FCP lần đầu.
(function () {
  if (!('serviceWorker' in navigator)) return;
  window.addEventListener('load', function () {
    setTimeout(function () {
      navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(function () {
        // Bỏ qua khi trình duyệt chưa cho phép Service Worker
      });
    }, 4000);
  }, { once: true });
})();
