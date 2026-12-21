/*
 * 인터넷이 끊겨도 앱 화면과 지난 노트는 열리게 담아 둬요.
 * (자막은 크롬이 구글 서버로 글자를 받아오니까 인터넷이 있어야 해요. 시연 보기는 끊겨도 돼요)
 *
 * 판을 올리면 VERSION 을 바꿔요. 안 바꾸면 폰에 옛 화면이 남아요.
 */
const VERSION = 'sudo-v93';
const SHELL = [
  './', 'index.html', 'manifest.json',
  'assets/icons/icon-192.png', 'assets/icons/icon-512.png',
  ...['mic', 'star', 'pin', 'bell', 'camera', 'rewind', 'calendar', 'memo', 'pencil', 'lock', 'mirror', 'check', 'speech', 'ear', 'globe', 'book', 'bulb', 'frame', 'school', 'mark']
    .map((n) => `assets/emoji/${n}.png`),
  ...['mic', 'star', 'pin', 'bell', 'memo', 'calendar', 'speech', 'pencil', 'bulb', 'book', 'check'].map((n) => `assets/emoji/mono/${n}.png`),
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
// 새 판이 있으면 새 것을, 끊겼으면 담아 둔 것을 보여 줘요
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    fetch(e.request).then((res) => {
      if (res.ok && new URL(e.request.url).origin === location.origin) {
        const copy = res.clone();
        caches.open(VERSION).then((c) => c.put(e.request, copy));
      }
      return res;
    }).catch(() => caches.match(e.request).then((r) => r || caches.match('index.html')))
  );
});
