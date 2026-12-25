// オフラインでも開けるようにする。画像や動画を差し替えたら、VERSION を1つ上げる
const VERSION = 'mee-8';
const IMGS = ['base', 'morning', 'day', 'snack', 'snack_choco', 'snack_matcha', 'donut_ichigo', 'donut_choco', 'donut_matcha', 'night', 'head', 'face', 'belly', 'limbs', 'ear_l', 'ear_r', 'arm_l', 'arm_r', 'bg_morning', 'bg_day', 'bg_evening', 'bg_night'];
const FILES = ['./', 'style.css', 'lines.js', 'app.js', 'activity.js', 'diary.js', 'manifest.webmanifest', 'dance.webm', 'walk.webm', 'train.webm', 'joy.webm', 'posu.webm', 'img/icon-192.png', ...IMGS.map(n => `img/${n}.webp`)];
const media = /\.(webp|png|webm)$/;
self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('mee-') && k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())));
const ranged = async (req, res) => {          // 動画は一部分だけ求められることがある
  const m = /bytes=(\d+)-(\d*)/.exec(req.headers.get('range') || '');
  if (!m) return res;
  const b = await res.blob(), from = +m[1], to = m[2] ? Math.min(+m[2], b.size - 1) : b.size - 1;
  return new Response(b.slice(from, to + 1), { status: 206, headers: { 'Content-Type': res.headers.get('Content-Type') || 'video/webm', 'Content-Range': `bytes ${from}-${to}/${b.size}`, 'Content-Length': to - from + 1, 'Accept-Ranges': 'bytes' } });
};
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url), font = /fonts\.(googleapis|gstatic)\.com$/.test(u.host);
  if (e.request.method !== 'GET' || (u.origin !== location.origin && !font)) return;
  e.respondWith((async () => {
    const c = await caches.open(VERSION);
    if (font || media.test(u.pathname)) {
      const hit = await c.match(e.request.url); if (hit) return ranged(e.request, hit);
      const r = await fetch(e.request); if (r.status === 200 || r.type === 'opaque') c.put(e.request.url, r.clone()); return r;
    }
    try { const r = await fetch(e.request, { cache: 'no-cache' }); if (r.ok) c.put(e.request.url, r.clone()); return r; }   // 文字やプログラムは最新を優先
    catch { return await c.match(e.request.url, { ignoreSearch: true }) || await c.match('./') || Response.error(); }
  })());
});
