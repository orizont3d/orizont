// The app's service worker, registered only when the field data tool (?f=teren) opens: the app shell works without a
// network (the page, the built scripts and styles, the fonts), so a collector who loses the signal keeps the form and
// the queue. The accounts service is never cached (its answers carry the session). Map tiles: served from the cache
// only when a tile cache (od-tiles) already exists on this device; this worker never downloads an area ahead and
// never fills that cache itself (the tile providers' terms; the panel says when there is no offline map).
// Tested by apps/viewer/src/adopt/teren/sw.test.ts (the routing), without a browser.
const VERSION = 'od-shell-v1';
const TILES = 'od-tiles';
const SHELL = ['./', './index.html'];

function odRoute(url, method, mode, origin) {
  if (method !== 'GET') return 'pass';
  const u = new URL(url);
  if (/\/\d+\/\d+\/\d+(@2x)?\.(pbf|mvt|png|jpe?g|webp)$/.test(u.pathname)) return 'tile';
  if (u.origin !== origin) return 'pass';
  if (mode === 'navigate') return 'shell';
  if (/\/(assets|fonts|brand)\//.test(u.pathname) || /\/(favicon\.svg|apple-touch-icon\.png|manifest\.webmanifest)$/.test(u.pathname)) return 'asset';
  return 'pass';
}
self.odRoute = odRoute;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).catch(() => undefined).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('od-shell-') && k !== VERSION).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

async function shell(req) {
  const c = await caches.open(VERSION);
  try {
    const res = await fetch(req);
    if (res.ok && /\/(index\.html)?$/.test(new URL(req.url).pathname)) c.put('./index.html', res.clone()); // not about.html
    return res;
  } catch {
    return (await c.match('./index.html')) || (await c.match('./')) || Response.error();
  }
}

async function asset(req) {
  const c = await caches.open(VERSION);
  const hit = await c.match(req);
  const fresh = fetch(req).then((res) => { if (res.ok) c.put(req, res.clone()); return res; });
  if (hit) { fresh.catch(() => undefined); return hit; }
  return fresh;
}

async function tile(req) {
  try {
    return await fetch(req);
  } catch (err) {
    if (await caches.has(TILES)) {
      const hit = await (await caches.open(TILES)).match(req, { ignoreSearch: true });
      if (hit) return hit;
    }
    throw err;
  }
}

// The page sends what it loaded before this worker took over (the entry script, the styles, the fonts), so a reload
// without a network finds them too. Only what odRoute calls an asset is kept.
self.addEventListener('message', (e) => {
  const d = e.data;
  if (!d || d.type !== 'od-cache' || !Array.isArray(d.urls)) return;
  const urls = d.urls.filter((u) => typeof u === 'string' && odRoute(u, 'GET', 'no-cors', self.location.origin) === 'asset').slice(0, 200);
  e.waitUntil(caches.open(VERSION).then((c) => Promise.all(urls.map((u) => c.match(u).then((hit) => hit || c.add(u).catch(() => undefined))))));
});

self.addEventListener('fetch', (e) => {
  const r = e.request;
  const kind = odRoute(r.url, r.method, r.mode, self.location.origin);
  if (kind === 'shell') e.respondWith(shell(r));
  else if (kind === 'asset') e.respondWith(asset(r));
  else if (kind === 'tile') e.respondWith(tile(r));
});
