// 오프라인에서도 앱이 열리도록 화면 파일을 캐시한다. 온라인이면 항상 최신본을 쓴다.
const CACHE = 'webbook-v1';
const SHELL = [
  './', 'index.html', 'style.css', 'config.js', 'parser.js', 'storage.js',
  'drive.js', 'app.js', 'manifest.webmanifest', 'icon.svg',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', e => {
  const { request } = e;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  e.respondWith(
    fetch(request)
      .then(res => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(request, copy));
        }
        return res;
      })
      .catch(() => caches.match(request, { ignoreSearch: true }).then(r => r || Response.error()))
  );
});
