// Service Worker: macht die Pfoten-Patrouille offline-fähig und schnell startbar.
// • Beim Installieren werden ALLE Spieldateien gespeichert (Cache).
// • Danach kommt alles sofort aus dem Cache – auch im Flugmodus.
// • Updates: Eine neue Version wird im Hintergrund geladen und wartet, bis im Menü
//   „Neue Version installieren“ getippt wird – nie mitten in einem Level.
//
// WICHTIG bei jeder Änderung am Spiel: VERSION erhöhen (gleich wie in js/config.js)
// und neue Dateien unten in FILES eintragen.
const VERSION = '1.0.0';
const CACHE = 'pfoten-patrouille-' + VERSION;
const SFX = ['jump', 'jump2', 'coin', 'star', 'key', 'door', 'stomp', 'hit', 'hurt', 'bark', 'meow', 'squeak', 'sniff', 'click',
  'checkpoint', 'splash', 'boing', 'boss_hit', 'boss_roar', 'shoot', 'step', 'decoy', 'whoosh', 'page', 'thunder', 'secret', 'fanfare', 'pop'];
const MUSIC = ['menu', 'intro', 'level_a', 'level_b', 'boss', 'sieg'];
const FILES = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/style.css',
  'js/main.js',
  'js/config.js',
  'js/data.js',
  'js/storage.js',
  'js/audio.js',
  'js/art.js',
  'js/intro.js',
  'js/game/game.js',
  'js/game/world.js',
  'js/game/entities.js',
  'assets/art/overrides.json',
  'assets/icons/icon-180.png',
  'assets/icons/icon-192.png',
  'assets/icons/icon-512.png',
  'assets/icons/maskable-512.png',
  'assets/icons/favicon-32.png',
  'assets/icons/splash-1536x2048.png',
  'assets/icons/splash-2048x1536.png',
  ...SFX.map((s) => `assets/audio/sfx_${s}.m4a`),
  ...MUSIC.map((m) => `assets/audio/musik_${m}.m4a`),
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))));
  // kein skipWaiting(): die neue Version wartet, bis die App sie aktiviert
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (/^pfoten-patrouille-\d+\.\d/.test(k) && k !== CACHE) await caches.delete(k);   // nur eigene Versionen, nicht die 3D-Version
    await self.clients.claim();
  })());
});

self.addEventListener('message', (e) => {
  if (e.data === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  // Nur Anfragen innerhalb dieses Spiels beantworten (wichtig, falls es in einem Unterordner liegt)
  const scope = new URL(self.registration.scope);
  if (!url.pathname.startsWith(scope.pathname)) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    if (req.mode === 'navigate') {
      const hit = await cache.match('index.html');
      if (hit) return hit;
    }
    const hit = await cache.match(req, { ignoreSearch: true });
    if (hit) return hit;
    try {
      const res = await fetch(req);
      if (res.ok && res.type === 'basic') cache.put(req, res.clone());
      return res;
    } catch (err) {
      if (req.mode === 'navigate') {
        const fallback = await cache.match('./');
        if (fallback) return fallback;
      }
      throw err;
    }
  })());
});
