'use strict';

const scope = new URL(self.registration.scope);
const launch = new URL('jogo/', scope);
const entry = new URL('jogo/index.html', scope);
const cachePrefix = 'trilhas-de-sao-joao:' + scope.pathname + ':';
const version = '0.16.1';
const cacheName = cachePrefix + 'v' + version;
const files = [
  'jogo/index.html',
  'jogo/style.css',
  'jogo/simulation.js',
  'jogo/routes.js',
  'jogo/goals.js',
  'jogo/train.js',
  'jogo/vegetation.js',
  'jogo/characters.js',
  'jogo/figure.js',
  'jogo/animation.js',
  'jogo/obstacles.js',
  'jogo/daylight.js',
  'jogo/relics.js',
  'jogo/powers.js',
  'jogo/scene-sao-joao.js',
  'jogo/scene-serra.js',
  'jogo/renderer.js',
  'jogo/skylife.js',
  'jogo/sceneryfx.js',
  'jogo/wagons.js',
  'jogo/visual/pedras-e-materiais.webp',
  'jogo/visual/vagoes-materiais.webp',
  'jogo/visual/lia-ciclo.webp',
  'jogo/visual/lia-movimentos.webp',
  'jogo/visual/guara-reto.webp',
  'jogo/music.js',
  'jogo/audio.js',
  'jogo/game.js',
  'jogo/install.js',
  'jogo/manifest.webmanifest',
  'jogo/visual/campo-das-vertentes.webp',
  'jogo/visual/serra-do-lenheiro.webp',
  'jogo/visual/capa.webp',
  'jogo/icons/icon-192.png',
  'jogo/icons/icon-512.png',
  'jogo/icons/icon-maskable-192.png',
  'jogo/icons/icon-maskable-512.png',
  'jogo/icons/apple-touch-icon-180.png',
].map((file) => new URL(file, scope).href);
const fileSet = new Set(files);

function insideScope(url) {
  return url.origin === scope.origin && url.pathname.startsWith(scope.pathname);
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    await cache.addAll(files.map((file) => new Request(file, { cache: 'reload' })));
  })());
});

// Automatic updates wait for existing tabs. The explicit update link may activate a ready release.
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(
      names.filter((name) => name.startsWith(cachePrefix) && name !== cacheName)
        .map((name) => caches.delete(name)),
    );
    await self.clients.claim();
  })());
});

async function cachedFile(file) {
  return caches.match(file, { cacheName });
}

async function navigation(request, url) {
  if (url.pathname === launch.pathname || url.pathname === entry.pathname) {
    return (await cachedFile(entry.href)) || fetch(request);
  }

  try {
    return await fetch(request);
  } catch (error) {
    // Redirect so the game document's relative scripts and art use their normal paths.
    if (await cachedFile(entry.href)) return Response.redirect(launch.href, 302);
    throw error;
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (!insideScope(url)) return;

  if (request.mode === 'navigate') {
    event.respondWith(navigation(request, url));
    return;
  }

  url.search = '';
  if (fileSet.has(url.href) && !request.headers.has('Range')) {
    event.respondWith((async () => (await cachedFile(url.href)) || fetch(request))());
  }
});

self.addEventListener('message', (event) => {
  const port = event.ports[0];
  const source = event.source?.url;
  if (event.data?.type === 'APPLY_UPDATE' && source) {
    const url = new URL(source);
    if (url.origin === scope.origin && url.pathname === scope.pathname && url.searchParams.has('atualizar')) {
      event.waitUntil(self.skipWaiting());
    }
    return;
  }
  if (event.data?.type !== 'CHECK_OFFLINE' || !port || !source || !insideScope(new URL(source))) return;

  event.waitUntil((async () => {
    let ready = false;
    try {
      const entries = await Promise.all(files.map((file) => cachedFile(file)));
      ready = entries.every(Boolean);
    } catch {
      // The browser can restrict or clear its local storage.
    }
    port.postMessage({ type: 'OFFLINE_STATUS', ready, version });
  })());
});
