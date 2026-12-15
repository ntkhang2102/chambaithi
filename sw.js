/* Lưu app vào máy để dùng khi không có mạng. Đổi VERSION mỗi lần cập nhật. */
var VERSION = 'cbt-1.19.0';
var FILES = ['./', 'index.html', 'css/app.css', 'js/layout.js', 'js/templates.js', 'js/scanner.js', 'js/xlsx.js', 'js/report.js', 'js/app.js', 'js/sync.js', 'js/firebase-config.js', 'js/worker.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', 'icons/favicon-64.png', 'icons/logo-round.png'];
self.addEventListener('install', function (e) { e.waitUntil(caches.open(VERSION).then(function (c) { return c.addAll(FILES.map(function (f) { return new Request(f, { cache: 'reload' }); })); }).then(function () { return self.skipWaiting(); })); });
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return k !== VERSION; }).map(function (k) { return caches.delete(k); })); }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  // Ưu tiên mạng để luôn có bản mới; mất mạng thì dùng bản đã lưu
  if (/\/sw\.js$/.test(new URL(e.request.url).pathname)) return; // dùng để kiểm tra bản mới, không lưu
  // no-cache: luôn hỏi lại máy chủ, không dùng bản cũ còn trong bộ nhớ đệm trình duyệt
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(function (r) {
    var cp = r.clone(); caches.open(VERSION).then(function (c) { c.put(e.request, cp); }); return r;
  }).catch(function () { return caches.match(e.request, { ignoreSearch: true }).then(function (r) { return r || caches.match('index.html'); }); }));
});
