/* 오프라인 캐시(서비스 워커): 같은 주소의 GET 요청만 다룬다.
 * - 화면·스크립트·문서: 인터넷이 되면 항상 새것을 받고(network-first), 안 되면 저장해 둔 것을 쓴다
 * - 그림·소리·글꼴: 저장해 둔 것이 있으면 바로 쓰고(cache-first), 없으면 받아서 저장한다
 * - 서버(Supabase)나 다른 주소의 요청은 건드리지 않는다. 주소 끝에 ?nosw 를 붙이면 등록하지 않는다.
 * 빌드할 때 __BUILD_ID__ 가 배포 번호로 바뀌어, 새 배포가 오면 예전 저장본을 지운다. */
const CACHE = "pkr-edu-__BUILD_ID__";
const MEDIA = /\.(png|jpe?g|webp|gif|mp3|ogg|wav|woff2?|ttf)$/i;

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches
      .keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith("pkr-edu-") && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

function put(cache, request, response) {
  if (response && response.ok && response.type === "basic") {
    // 저장 공간이 모자라면 조용히 건너뛴다
    return cache.put(request, response.clone()).catch(() => {});
  }
}

self.addEventListener("fetch", event => {
  const req = event.request;
  if (req.method !== "GET") {
    return;
  }
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) {
    return;
  }
  if (MEDIA.test(url.pathname)) {
    event.respondWith(
      caches.open(CACHE).then(cache =>
        cache.match(req).then(hit => {
          if (hit) {
            return hit;
          }
          return fetch(req).then(res => {
            put(cache, req, res);
            return res;
          });
        }),
      ),
    );
    return;
  }
  event.respondWith(
    caches.open(CACHE).then(cache =>
      fetch(req)
        .then(res => {
          put(cache, req, res);
          return res;
        })
        .catch(() => cache.match(req).then(hit => hit || Promise.reject(new Error("offline")))),
    ),
  );
});
