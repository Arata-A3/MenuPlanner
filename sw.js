// 更新が届くように「ネットワーク優先・つながらないときは保存分」で動かす
// VERSION は version.json の version と同じ値にする（tests/static.test.js で確かめる）
const VERSION = '2.12';
const CACHE_NAME = `menu-planner-v${VERSION}`;
const FONT_CACHE = 'menu-planner-fonts-v1'; // 字体のファイルを変えたら上げる
const V = `?v=${VERSION}`;
const urlsToCache = [
  './',
  './index.html',
  `./style.css${V}`,
  `./data.js${V}`,
  `./data-extra.js${V}`,
  `./meta.js${V}`,
  `./enrich.js${V}`,
  `./icons.js${V}`,
  `./version-history.js${V}`,
  `./app.js${V}`,
  `./version.json${V}`,
  `./icon-192.png${V}`,
  `./icon-512.png${V}`,
  `./icon-maskable-512.png${V}`,
  `./apple-touch-icon.png${V}`,
  `./manifest.webmanifest${V}`,
  `./fonts/fonts.css${V}`
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => cache.addAll(urlsToCache.map(u => new Request(u, { cache: 'no-cache' }))))
  );
  self.skipWaiting();
});

// 同じドメイン（arata-a3.github.io）のほかのアプリや PPP と保存場所を共有しているので、自分の名前で始まる古い保存だけを消す
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith('menu-planner-') && k !== CACHE_NAME && k !== FONT_CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;

  // 字体のファイルは中身が変わらないので、保存分があればそれを使う
  if (/\/fonts\/[^/]+\.woff2$/.test(new URL(req.url).pathname)) {
    event.respondWith(
      caches.open(FONT_CACHE).then(cache => cache.match(req).then(hit => hit || fetch(req).then(res => {
        if (res.ok) cache.put(req, res.clone());
        return res;
      })))
    );
    return;
  }

  // ブラウザの保存分を使わずに取りに行く（navigate のリクエストは init 付きで作り直せないので URL から作る）
  const fresh = req.mode === 'navigate'
    ? new Request(req.url, { cache: 'no-cache', credentials: 'same-origin' })
    : new Request(req, { cache: 'no-cache' });

  event.respondWith(
    fetch(fresh)
      .then(response => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(req, copy));
        }
        return response;
      })
      .catch(() => caches.match(req, { ignoreSearch: true })
        .then(cached => cached || (req.mode === 'navigate' ? caches.match('./index.html') : undefined))
        .then(cached => cached || Response.error()))
  );
});

// ホーム画面から開いたときに、字体のファイルを全部保存する
self.addEventListener('message', event => {
  if (!event.data || event.data.type !== 'cache-fonts') return;
  event.waitUntil(
    fetch(`./fonts/fonts.css${V}`)
      .then(res => res.text())
      .then(css => {
        const files = [...new Set([...css.matchAll(/url\(([^)]+\.woff2)\)/g)].map(m => `./fonts/${m[1]}`))];
        return caches.open(FONT_CACHE).then(cache => Promise.all(files.map(f =>
          cache.match(f).then(hit => hit || cache.add(f).catch(() => { }))
        )));
      })
      .catch(() => { })
  );
});
