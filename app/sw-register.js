// Đăng ký Service Worker sau khi trang ổn định để không ảnh hưởng TBT/FCP lần đầu.
(() => {
  if (!('serviceWorker' in navigator)) return;
  window.addEventListener(
    'load',
    () => {
      setTimeout(() => {
        navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
          // Bỏ qua khi trình duyệt chưa cho phép Service Worker
        });
      }, 4000);
    },
    { once: true },
  );
})();
