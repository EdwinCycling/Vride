const CACHE = 'icsa-shell-v189';
const SHELL = [
  '/assets/world-regional-ridges.js?v=1',
  '/assets/ride-regional-sets.js?v=3', '/assets/ride-time.js?v=2', '/assets/ride-time-scene.js?v=4', '/assets/sahara-dunes.js', '/assets/wind-canyon-verge.js', '/assets/stelvio-rock-relief.js', '/assets/alpine-valley-relief.js?v=1', '/assets/stelvio-snow.js?v=2', '/assets/ride-rock-projection.js?v=5', '/assets/leuven-landmarks.js?v=2',
  '/assets/leuven-house-design.js?v=1',
  '/assets/leuven-distant-skirts.js?v=1',
  '/assets/leuven-neighborhood.js?v=7', '/assets/leuven-streets/klokgevel-Lite.glb', '/assets/leuven-streets/wegwijzer-Lite.glb',
  '/assets/leuven-streets/lantaarn-Lite.glb', '/assets/leuven-streets/bank-Lite.glb',
  '/assets/leuven-streets/laadpoort-Lite.glb', '/assets/leuven-streets/zaagtand-Lite.glb',
  '/assets/leuven-streets/dwerggeit.glb', '/assets/leuven-streets/konijn-wildkleur.glb',
  '/assets/pine-stream.js?v=3', '/assets/world-cut-banks.js?v=4',
  '/assets/ride-race-steer-ui.js?v=1', '/assets/ride-race-steer-ui.css?v=1',
  '/assets/mountain-pass.js', '/assets/mountain-pass-plan.js', '/assets/mountain-pass-art.js', '/assets/oval-finish-gantry.js',
  '/assets/ride-bike-catalog.js?v=1', '/assets/ride-bike-settings.css?v=1',
  '/assets/ride-hud-layout.css?v=5', '/assets/ride-kpi-labels.js?v=1', '/assets/ride-cornering.js?v=1', '/assets/ride-hud-layout.js?v=2', '/assets/ride-climb-detail.css?v=2', '/assets/ride-climb-detail.js?v=4',
  '/assets/bicycle-dimensions.js?v=1', '/assets/rider-studio.js?v=3', '/', '/index.html', '/ride.html', '/account.html', '/account-bootstrap.js', '/account-ui.js',
  '/firebase/account-page.js', '/firebase/config.js', '/firebase/vride-firebase.js', '/firebase/storage-policy.mjs', '/firebase/cloud-storage-watcher.mjs', '/firebase/realtime-presence.mjs',
  '/i18n.js', '/i18n.js?v=15', '/locales.json?v=15', '/controls.css', '/manifest.webmanifest',
  '/assets/track-lap-engine.js', '/assets/one-km-track-scene.js', '/assets/track-lap-ui.js', '/assets/track-lap.css', '/assets/graphics-settings.js?v=1', '/assets/activity-analysis-chart.js?v=2', '/assets/activity-detail-dashboard.js?v=1', '/assets/activity-detail-dashboard.css?v=2', '/assets/tacx-fec.mjs?v=1', '/assets/ride-diagnostics.js?v=2', '/assets/ride-frame-pacing.js?v=1',
  '/assets/world-windy.js?v=3', '/assets/world-scenery.js?v=7', '/assets/world-scenery.js?v=6', '/assets/world-scenery.js?v=5', '/assets/world-landscape-art.js?v=3', '/assets/landscape-habitats.js?v=1', '/assets/landscape-homestead.js?v=1', '/assets/landscape-sky.js?v=1', '/assets/vride-regional-habitats.webp?v=1', '/assets/vride-cloudbanks.webp?v=1', '/assets/vride-flemish-foliage.webp?v=1', '/assets/ride-settlement-kit.js?v=4', '/assets/strava-sahara.js?v=1', '/assets/world-road-materials.js?v=2', '/assets/world-roadbed.js?v=2', '/assets/ride-surface.js?v=4', '/assets/world-crossing-heights.js?v=2', '/assets/world-crossing-bridge.js?v=1', '/assets/standalone-roadbed.js?v=1', '/assets/world-habitat-relief.js?v=1', '/assets/stelvio-road-support.js?v=4', '/assets/ride-load-transition.js?v=2', '/assets/world-road-streaming.js?v=1', '/assets/world-roadside.js?v=2', '/assets/world-circuits.js?v=24', '/assets/world-route-comparison.js?v=1', '/assets/world-coast.js?v=5', '/assets/world-mountain-terrain.js?v=9', '/assets/ride-terrain-buffers.js?v=1', '/assets/world-terrain-worker.js?v=3', '/world-atlas.css?v=11', '/assets/world-circuit-lap-hud.js?v=2', '/assets/ride-roadside-life.js?v=10', '/assets/ride-wildlife-crossing.js?v=2', '/assets/ride-roadside-models.js?v=6', '/assets/vendor/three/0.160.0/examples/jsm/loaders/GLTFLoader.js', '/assets/vendor/three/0.160.0/examples/jsm/utils/SkeletonUtils.js', '/assets/ride-history.css?v=2', '/assets/ride-history-ui.js?v=3', '/assets/ride-metric-preferences.js?v=1', '/assets/ride-climb-records.js?v=1', '/assets/ride-history-data.js?v=1', '/assets/world-atlas-picker.js?v=1', '/assets/climb-event-ui.js?v=2', '/assets/race-hud.js?v=2', '/assets/race-hud.css?v=1', '/assets/race-simulation.js?v=5', '/assets/world-tuesday-loop.js?v=1', '/assets/world-map-graph.js?v=38', '/assets/pienza-forward.js?v=1', '/assets/world-gpx-route-data.js?v=4', '/assets/stelvio-route-data.js?v=1', '/assets/road-corridor.js?v=6', '/assets/world-route-runtime.js?v=20', '/assets/world-route-runtime.js?v=16', '/assets/world-route-geometry.js?v=16', '/assets/world-junctions.js?v=2', '/assets/world-connector-curves.js?v=1', '/assets/world-connector-detours.js?v=1', '/assets/world-time-trials.js?v=5', '/assets/cycling-physics.js?v=4',
  '/assets/vendor/three/0.160.0/build/three.module.js',
  '/assets/vendor/three/0.160.0/examples/jsm/objects/Sky.js',
  '/assets/vendor/three/0.160.0/examples/jsm/postprocessing/EffectComposer.js',
  '/assets/vendor/three/0.160.0/examples/jsm/postprocessing/MaskPass.js',
  '/assets/vendor/three/0.160.0/examples/jsm/postprocessing/OutputPass.js',
  '/assets/vendor/three/0.160.0/examples/jsm/postprocessing/Pass.js',
  '/assets/vendor/three/0.160.0/examples/jsm/postprocessing/RenderPass.js',
  '/assets/vendor/three/0.160.0/examples/jsm/postprocessing/ShaderPass.js',
  '/assets/vendor/three/0.160.0/examples/jsm/postprocessing/UnrealBloomPass.js',
  '/assets/vendor/three/0.160.0/examples/jsm/shaders/CopyShader.js',
  '/assets/vendor/three/0.160.0/examples/jsm/shaders/LuminosityHighPassShader.js',
  '/assets/vendor/three/0.160.0/examples/jsm/shaders/OutputShader.js',
  '/assets/vendor/three/0.160.0/examples/jsm/utils/BufferGeometryUtils.js',
  '/assets/icsa-logo.svg', '/assets/icsa-home-ride-hero.png',
  '/assets/icons/icon-32.png', '/assets/icons/icon-180.png',
  '/assets/icons/icon-192.png', '/assets/icons/icon-512.png',
  '/assets/icons/maskable-192.png', '/assets/icons/maskable-512.png'
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('icsa-') && key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});

const cacheResponse = (event, request, response) => {
  if (!response.ok) return response;
  const copy = response.clone();
  event.waitUntil(caches.open(CACHE).then(cache => cache.put(request, copy)).catch(() => {}));
  return response;
};

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  if (url.pathname === '/version.js') {
    event.respondWith(fetch(request));
    return;
  }
  if (url.pathname.startsWith('/firebase/') || ['/account-bootstrap.js', '/account-ui.js', '/locales.json'].includes(url.pathname)) {
    event.respondWith(fetch(request).then(response => {
      return cacheResponse(event, request, response);
    }).catch(() => caches.match(request)));
    return;
  }
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).then(response => {
      return cacheResponse(event, request, response);
    }).catch(async () => (await caches.match(request)) || (url.pathname.endsWith('/ride.html') ? caches.match('/ride.html') : caches.match('/index.html'))));
    return;
  }
  event.respondWith(caches.match(request).then(cached => cached || fetch(request).then(response => {
    return cacheResponse(event, request, response);
  })));
});


