/*
 * 인터넷이 끊겨도 앱 화면과 지난 노트는 열리게 담아 둬요.
 * (자막은 크롬이 구글 서버로 글자를 받아오니까 인터넷이 있어야 해요. 시연 보기는 끊겨도 돼요)
 *
 * 판을 올리면 VERSION 을 바꿔요. 안 바꾸면 폰에 옛 화면이 남아요.
 */
const VERSION = 'sudo-v181';
const SHELL = [
  './', 'index.html', 'manifest.json',
  'assets/icons/icon-192.png', 'assets/icons/icon-512.png', 'assets/brand/splash-face.png', 'assets/brand/splash-brow-l.png', 'assets/brand/splash-brow-r.png', 'assets/icons/icon.svg', 'assets/icons/favicon-32.png',
  ...['mic', 'star', 'pin', 'bell', 'camera', 'rewind', 'calendar', 'memo', 'pencil', 'lock', 'mirror', 'check', 'speech', 'ear', 'globe', 'book', 'bulb', 'frame', 'school']
    .map((n) => `assets/emoji/${n}.png`),
  ...['mic', 'star', 'pin', 'bell', 'memo', 'calendar', 'speech', 'pencil', 'bulb', 'book', 'check'].map((n) => `assets/emoji/mono/${n}.png`),
  // 화면 글자 번역 표: 언어를 고르자마자 그 말로 (끊겨도)
  ...['zh', 'vi', 'ru', 'mn', 'uz', 'ja', 'tl', 'th'].map((l) => `assets/i18n/${l}.json`),
  // 로그인·AI 받아쓰기 코드도 미리 담아서 처음 끊긴 채로 열어도 돼요
  'assets/vendor/supabase-2.121.0.js', 'assets/vendor/genai-3.12.0.js', 'assets/icons/apple-touch-icon.png', 'assets/icons/icon-maskable-512.png',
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
  if (new URL(e.request.url).pathname.startsWith('/api/')) return; // AI 서버 응답은 담아 두지 않아요
  const same = new URL(e.request.url).origin === location.origin;
  const net = fetch(e.request).then((res) => {
    if (res.ok && same) {
      const copy = res.clone();
      caches.open(VERSION).then((c) => c.put(e.request, copy));
    }
    return res;
  });
  // 학교 와이파이가 느리면 3초까지만 기다리고 담아 둔 화면을 먼저 보여 줘요 (새 판은 받아 두었다가 다음에 열 때 보여요)
  const slow = new Promise((ok) => setTimeout(ok, 3000)).then(() => (same ? caches.match(e.request) : null)).then((r) => r || net);
  e.respondWith(Promise.race([net, slow]).catch(() => caches.match(e.request).then((r) => r || caches.match('index.html'))));
});
