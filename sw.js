// Service Worker: macht die Pfoten-Patrouille 3D offline-fähig und schnell startbar.
// • Beim Installieren werden ALLE Spieldateien gespeichert (Cache).
// • Danach kommt alles sofort aus dem Cache – auch im Flugmodus.
// • Updates: Eine neue Version wird im Hintergrund geladen und wartet, bis im Menü
//   „Neue Version installieren“ getippt wird – nie mitten in einem Level.
//
// WICHTIG bei jeder Änderung am Spiel: VERSION erhöhen (gleich wie in js/config.js)
// und neue Dateien unten in FILES eintragen.
const VERSION = '2.16.0';
const CACHE = 'pfoten-patrouille-3d-' + VERSION;
const SFX = ['jump', 'jump2', 'coin', 'star', 'key', 'door', 'stomp', 'hit', 'hurt', 'bark', 'meow', 'squeak', 'sniff', 'click',
  'checkpoint', 'splash', 'boing', 'boss_hit', 'boss_roar', 'shoot', 'step', 'decoy', 'whoosh', 'page', 'thunder', 'secret', 'fanfare', 'pop'];
const MUSIC = ['menu', 'intro', 'level_a', 'level_b', 'boss', 'sieg'];
const MODELS = ["2story_mat.glb", "2story_sign_mat.glb", "3story_balcony_mat.glb", "3story_slim_mat.glb", "bench_1.glb", "bomb.glb", "bouncer.glb", "brummbaron.glb", "bush_1.glb", "cannonball.glb", "cloud_1.glb", "cloud_2.glb", "coin.glb", "commontree_1.glb", "commontree_2.glb", "commontree_3.glb", "cube_crate.glb", "flyer.glb", "gem_pink.glb", "goal_flag.glb", "house_1.glb", "house_2.glb", "house_3.glb", "house_4.glb", "inn.glb", "jumper.glb", "key.glb", "marketstand_1.glb", "roborumpel.glb", "robot.glb", "rock_1.glb", "shooter.glb", "star.glb", "streetlight.glb", "walker.glb", "well.glb"];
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
  'js/assets3d.js',
  'js/game3d/game3d.js',
  'js/game3d/world3d.js',
  'js/game3d/landmarks.js',
  'js/game3d/textures.js',
  'js/heroes3d.js',
  'js/city/city.js',
  'js/city/map.js',
  'js/city/people.js',
  'js/city/vehicles.js',
  'js/city/transit.js',
  'js/city/transitsys.js',
  'js/city/sound.js',
  'js/city/flight.js',
  'js/city/climb.js',
  'js/city/missions.js',
  'js/city/buildings.js',
  'js/city/props.js',
  'assets/models/animals/shiba.glb',
  'assets/models/animals/cat.glb',
  ...["barrel.glb", "bench_1.glb", "birchtree_1.glb", "birchtree_2.glb", "birchtree_autumn_1.glb", "birchtree_autumn_2.glb", "birchtree_snow_1.glb", "birchtree_snow_2.glb", "bush_1.glb", "bush_2.glb", "bush_snow_1.glb", "commontree_3.glb", "commontree_4.glb", "commontree_5.glb", "commontree_autumn_3.glb", "commontree_autumn_4.glb", "commontree_autumn_5.glb", "commontree_snow_3.glb", "commontree_snow_4.glb", "commontree_snow_5.glb", "flowers.glb", "gazebo.glb", "marketstand_1.glb", "marketstand_2.glb", "pinetree_1.glb", "pinetree_2.glb", "pinetree_snow_1.glb", "pinetree_snow_2.glb", "plant_1.glb", "plant_3.glb", "trashcan.glb"].map((m) => `assets/models/city/${m}`),
  'assets/city/klosterneuburg.json',
  'js/three/three.module.js',
  'js/three/three.core.js',
  'js/three/GLTFLoader.js',
  'js/three/SkeletonUtils.js',
  'js/three/BufferGeometryUtils.js',
  'js/three/meshopt_decoder.module.js',
  ...MODELS.map((m) => `assets/models/${m}`),
  ...['man1', 'man2', 'man3', 'woman1', 'woman2', 'woman3'].map((m) => `assets/models/people/${m}.glb`),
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
    for (const k of await caches.keys()) if (k.startsWith('pfoten-patrouille-3d-') && k !== CACHE) await caches.delete(k);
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
  // Die 2D-Comic-Version im Unterordner 2d/ hat einen eigenen Service Worker.
  if (url.pathname.startsWith(scope.pathname + '2d/')) return;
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
