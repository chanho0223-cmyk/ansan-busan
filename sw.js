/* (재)안산시부산향우회 회원관리 앱 v2.0.4 — 오프라인 서비스 워커 (외부 네트워크 요청 없음)
   - index.html·네비게이션 요청: network-first (항상 최신 화면 시도 → 오프라인일 때만 캐시 폴백)
   - ads.json(하단 흐르는 광고 데이터): network-first (항상 최신 광고 시도 → 오프라인일 때만 캐시 폴백)
   - 그 밖의 같은 출처 자산(아이콘·향우회기 등): cache-first (백그라운드 갱신) */
var CACHE = 'ansan-busan-v2.0.4';
var ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './ads.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
  './icons/icon-maskable-512.png',
  './icons/icon-64.png',
  './assets/splash-flag.jpg',
  './assets/emblem-round.jpg'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) {
      return Promise.all(ASSETS.map(function (url) {
        return cache.add(new Request(url, { cache: 'reload' })).catch(function () {});
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

function isIndexRequest(request, url) {
  if (request.mode === 'navigate') return true;
  var accept = '';
  try { accept = request.headers.get('accept') || ''; } catch (e) {}
  if (accept.indexOf('text/html') >= 0) return true;
  var scopePath = new URL('./', self.location.href).pathname;
  if (url.pathname === scopePath || url.pathname === scopePath + 'index.html') return true;
  return /\/index\.html$/.test(url.pathname);
}

function isAdsRequest(url) {
  var scopePath = new URL('./', self.location.href).pathname;
  return url.pathname === scopePath + 'ads.json';
}

function putInCache(request, res) {
  try {
    if (res && res.ok) {
      var copy = res.clone();
      caches.open(CACHE).then(function (cache) { cache.put(request, copy); });
    }
  } catch (e) {}
}

self.addEventListener('fetch', function (event) {
  if (event.request.method !== 'GET') return;
  var url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return; /* 같은 출처의 파일만 처리 */

  /* 1) index.html · 페이지 이동 요청 → network-first (오프라인 시 캐시 폴백) */
  if (isIndexRequest(event.request, url)) {
    event.respondWith(
      fetch(url.href, { cache: 'no-store', credentials: 'same-origin' }).then(function (res) {
        if (res && res.ok) {
          try {
            var copy = res.clone();
            caches.open(CACHE).then(function (cache) {
              cache.put('./index.html', copy);
              cache.put('./', copy.clone());
            });
          } catch (e) {}
        }
        return res;
      }).catch(function () {
        return caches.match('./index.html', { ignoreSearch: true }).then(function (c) {
          return c || caches.match('./') || Response.error();
        });
      })
    );
    return;
  }

  /* 2) ads.json (하단 흐르는 광고 데이터) → network-first (항상 최신 광고, 오프라인일 때만 캐시 폴백)
        앱은 ads.json?t=timestamp 로 요청하므로 ignoreSearch로 캐시를 찾는다 */
  if (isAdsRequest(url)) {
    event.respondWith(
      fetch(url.href, { cache: 'no-store', credentials: 'same-origin' }).then(function (res) {
        if (res && res.ok) {
          try {
            var copy = res.clone();
            caches.open(CACHE).then(function (cache) {
              cache.put(url.pathname, copy);
            });
          } catch (e) {}
        }
        return res;
      }).catch(function () {
        return caches.match(url.pathname, { ignoreSearch: true }).then(function (c) {
          return c || caches.match('./ads.json', { ignoreSearch: true }) || Response.error();
        });
      })
    );
    return;
  }

  /* 3) 그 밖의 같은 출처 자산 → cache-first (없으면 네트워크 후 캐시) */
  event.respondWith(
    caches.match(event.request, { ignoreSearch: true }).then(function (cached) {
      if (cached) return cached;
      return fetch(event.request).then(function (res) {
        putInCache(event.request, res);
        return res;
      }).catch(function () {
        return caches.match('./index.html').then(function (c) { return c || Response.error(); });
      });
    })
  );
});
