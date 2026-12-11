importScripts('/push-sw.js');
const CACHE_NAME = 'ayetin-vakti-v7';

// Kurulumda önceden indirilecek dosyalar (biri bulunamazsa kurulum durmaz)
const assetsToCache = [
    '/',
    '/index.html',
    '/manifest.json',
    '/icon.png',
    '/esma.html',
    '/menu.js',
    '/finish.js',
    '/analytics.js',
    // Sayfalar (GitHub Pages'te repo adı aynen kullanılır, büyük/küçük harf önemli)
    '/5-5-namaz/',
    '/Zikirmatik/',
    '/ayarlar/',
    '/namaz-ogretmeni/',
    '/gunun-ayeti/',
    '/kuran-oku/',
    '/Namaz-vakitleri/',
    '/Haftanin-Hutbesi/',
    '/ayet-asistan/',
    '/kible-pusulasi/',
    '/dini-gunler/',
    '/Islami-Tabu/',
    '/Yakindaki-Camiler/',
    '/zekat-hesaplama/',
    '/elif-ba/',
    '/gunluk-dualar/',
    '/Ramazan-ozel-imsakiye/',
    '/Siyer-i-Nebi/',
    '/kaza-namazi/',
    '/amel-defteri/',
    '/Ilmihal/'
];

// Önbellekte olmayan bir sayfa internetsiz açılırsa gösterilecek bilgi sayfası
const OFFLINE_HTML = '<!doctype html><html lang="tr"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<title>Çevrimdışı | Ayetin Vakti</title>' +
    '<style>:root{color-scheme:light dark}body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;' +
    'display:flex;min-height:100vh;align-items:center;justify-content:center;margin:0;padding:24px;box-sizing:border-box;' +
    'text-align:center;background:#f8fafc;color:#0f172a}@media(prefers-color-scheme:dark){body{background:#0b1120;color:#f8fafc}}' +
    'a{display:inline-block;margin-top:18px;padding:12px 22px;border-radius:12px;background:#10b981;color:#fff;text-decoration:none;font-weight:600}' +
    'p{max-width:320px;line-height:1.6;opacity:.85}</style></head><body><div><h2>İnternet yok</h2>' +
    '<p>Bu sayfa henüz cihazına kaydedilmemiş. İnternete bağlanınca bir kez açtığında, sonraki sefer internetsiz de açılır.</p>' +
    '<a href="/">Ana sayfaya dön</a></div></body></html>';

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME).then((cache) =>
            Promise.allSettled(assetsToCache.map((url) => cache.add(url)))
        )
    );
    self.skipWaiting();
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys().then((keys) =>
            Promise.all(keys.map((key) => (key !== CACHE_NAME ? caches.delete(key) : undefined)))
        )
    );
    self.clients.claim();
});

// "?ts=..." gibi her istekte değişen parametreyi önbellek anahtarından çıkarır
function cacheKeyFor(request) {
    const url = new URL(request.url);
    if (url.searchParams.has('ts')) {
        url.searchParams.delete('ts');
        return url.toString();
    }
    return request;
}

const STATIC_RE = /\.(js|css|png|jpg|jpeg|svg|ico|webp|json)$/;

// İnternet yokken önbellekten sun
async function fromCache(request, key) {
    let hit = await caches.match(key);
    if (hit) return hit;
    const url = new URL(request.url);
    // Dosya adresindeki sürüm parametresi (?v=5 gibi) farklıysa yine de aynı dosyayı sun.
    // Veri isteklerinde (vakit, ayet vb.) bunu yapmayız; yanlış şehre/tarihe ait veri gösterilmesin.
    if (url.origin === self.location.origin && STATIC_RE.test(url.pathname)) {
        hit = await caches.match(request, { ignoreSearch: true });
        if (hit) return hit;
    }
    if (request.mode === 'navigate') {
        // "/elif-ba" ile "/elif-ba/" aynı sayfa
        if (url.origin === self.location.origin && !url.pathname.endsWith('/') && !url.pathname.endsWith('.html')) {
            hit = await caches.match(url.origin + url.pathname + '/');
            if (hit) return hit;
        }
        return new Response(OFFLINE_HTML, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
    }
    return Response.error();
}

// Önce internetten dene, başarılıysa önbelleği güncelle; internet yoksa önbellekten sun.
// Sayfa açarken internet 4 saniyede yanıt vermezse (zayıf sinyal) kayıtlı sürümü göster.
self.addEventListener('fetch', (event) => {
    const request = event.request;
    if (request.method !== 'GET') return;

    const url = new URL(request.url);
    // Ses dosyaları (hafız tilaveti vb.) önbelleğe alınmaz
    if (url.pathname.endsWith('.mp3')) return;

    const key = cacheKeyFor(request);
    const network = fetch(request).then((res) => {
        if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(key, copy));
        }
        return res;
    });
    const withFallback = network.catch(() => fromCache(request, key));

    if (request.mode !== 'navigate') {
        event.respondWith(withFallback);
        return;
    }
    const slowCached = new Promise((resolve) => {
        setTimeout(() => {
            caches.match(key).then((hit) => { if (hit) resolve(hit); });
        }, 4000);
    });
    event.respondWith(Promise.race([withFallback, slowCached]));
});
