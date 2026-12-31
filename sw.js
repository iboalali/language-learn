// Serves the app from the cache so it opens offline, and refreshes the cache from the network in the background.
// Bump VERSION when files are added or removed, so old caches are cleared. Card pictures and voice clips are added from js/data.js.
const VERSION = 'v16';
const CACHE = `first-words-${VERSION}`;
const FILES = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/style.css',
  'js/voices.js',
  'js/sounds.js',
  'js/data.js',
  'js/zip.js',
  'js/recordings.js',
  'js/player.js',
  'js/mirror.js',
  'js/parrot.js',
  'js/parrot-worklet.js',
  'js/rnnoise.wasm',
  'js/app.js',
  'js/touch.js',
  'js/fullscreen.js',
  'icons/favicon.png',
  'icons/apple-touch-icon.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-192.png',
  'icons/icon-maskable-512.png',
];

// The pictures and clips follow the word list, so they are read from it rather than listed here.
importScripts('js/voices.js', 'js/sounds.js', 'js/data.js');
const ENTRIES = [MIX, PARROT, ...CATEGORIES, ...CATEGORIES.flatMap((c) => c.items)];
FILES.push(...new Set(ENTRIES.flatMap((entry) => [entry.img, ...Object.values(entry.audio), ...(entry.sounds || [])])));

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(FILES))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;

  event.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const key = request.mode === 'navigate' ? './' : request;
      const cached = await cache.match(key, { ignoreSearch: true });
      const range = request.headers.get('range');
      // The cache only accepts complete files, so a range request fetches the whole file.
      const fresh = fetch(range ? request.url : request)
        .then((response) => {
          if (response.ok) cache.put(key, response.clone());
          return response;
        })
        .catch(() => cached);
      if (cached) {
        event.waitUntil(fresh);
        return range ? partial(cached, range) : cached;
      }
      return range ? partial(await fresh, range) : fresh;
    })
  );
});

// Safari plays audio only from answers to its range requests that have status 206.
async function partial(response, range) {
  const match = /^bytes=(\d+)-(\d*)$/.exec(range);
  if (!match || response?.status !== 200) return response;
  const body = await response.blob();
  const start = Number(match[1]);
  const end = Math.min(match[2] ? Number(match[2]) : Infinity, body.size - 1);
  if (start > end) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${body.size}` } });
  return new Response(body.slice(start, end + 1), {
    status: 206,
    headers: {
      'Content-Type': response.headers.get('Content-Type') || 'audio/mpeg',
      'Content-Length': String(end - start + 1),
      'Content-Range': `bytes ${start}-${end}/${body.size}`,
      'Accept-Ranges': 'bytes',
    },
  });
}
