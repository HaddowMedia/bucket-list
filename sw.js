// Offline play. Every page load takes one whole snapshot of the code and data, so versions never mix.
// There is no version number to bump: a snapshot is named after its own contents.
// The origin is shared with another website, so only this folder and `bucketlist-` caches are touched.
const SCOPE = self.registration.scope;
const APP = 'bucketlist-app-';
const META = 'bucketlist-meta';
const PEAKS = 'bucketlist-peaks';
const WAIT = 4000; // how long a slow network is given before the saved copy is used

// Everything needed to play. Add new files under src/ or data/ here (tests/e2e.cjs checks).
const CORE = [
  'index.html', 'manifest.webmanifest',
  'src/ui/style.css', 'src/ui/main.js', 'src/ui/dom.js', 'src/ui/store.js', 'src/ui/screen-climb.js',
  'src/ui/screen-home.js', 'src/ui/screen-life.js', 'src/ui/screen-peaks.js', 'src/ui/portrait.js', 'src/ui/graves.js', 'src/ui/map.js',
  'src/engine/index.js', 'src/engine/config.js', 'src/engine/goal.js', 'src/engine/goals.js', 'src/engine/life.js', 'src/engine/rng.js', 'src/engine/story.js',
  'src/engine/rules.js', 'src/engine/trip.js', 'src/engine/util.js',
  'data/areas.json', 'data/mountains.json', 'data/locations.json', 'data/professions.json', 'data/parents.json', 'data/events.json', 'data/promises.json',
  'assets/icons/icon-192.png', 'assets/icons/icon-512.png', 'assets/icons/icon-maskable-512.png', 'assets/icons/apple-touch-icon.png',
];
const INDEX = `${SCOPE}index.html`;
const CURRENT = `${SCOPE}__current`;
const clientKey = (id) => `${SCOPE}__client/${id}`;

async function readMeta(key) {
  const hit = await (await caches.open(META)).match(key);
  return hit?.json();
}
const writeMeta = async (key, value) => (await caches.open(META)).put(key, new Response(JSON.stringify(value)));
const current = () => readMeta(CURRENT);

// Refuses error pages and sign-in pages dressed as the real file.
async function fetchCore(path) {
  const res = await fetch(SCOPE + path, { cache: 'no-cache' });
  const html = (res.headers.get('content-type') ?? '').includes('text/html');
  if (!res.ok || res.redirected || html !== path.endsWith('.html')) throw new Error(`${path}: ${res.status}`);
  const body = await res.arrayBuffer();
  if (path.endsWith('.json')) JSON.parse(new TextDecoder().decode(body));
  return { path, body, headers: res.headers };
}

// Downloads (or revalidates) every core file. All of them arrive, or nothing changes.
async function refresh() {
  const files = await Promise.all(CORE.map(fetchCore));
  const digests = await Promise.all(files.map((f) => crypto.subtle.digest('SHA-256', f.body)));
  const all = await crypto.subtle.digest('SHA-256', await new Blob(digests).arrayBuffer());
  const name = APP + [...new Uint8Array(all)].slice(0, 8).map((b) => b.toString(16).padStart(2, '0')).join('');
  const cache = await caches.open(name);
  // Hosts mark files as fresh for minutes. Left alone, the browser would reuse them without asking here.
  await Promise.all(files.map((f) => {
    const headers = new Headers(f.headers);
    headers.set('cache-control', 'no-cache');
    return cache.put(SCOPE + f.path, new Response(f.body, { headers }));
  }));
  await writeMeta(CURRENT, name);
  return name;
}

// Drops snapshots that no open page is using.
async function tidy(newest) {
  const meta = await caches.open(META);
  const open = new Set((await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).map((c) => clientKey(c.id)));
  const keep = new Set([newest, await current()]);
  for (const request of await meta.keys()) {
    if (!request.url.startsWith(clientKey(''))) continue;
    const { name, at } = await (await meta.match(request)).json();
    // A page still loading is not yet listed, so young entries are spared.
    if (open.has(request.url) || Date.now() - at < 60000) keep.add(name);
    else await meta.delete(request);
  }
  for (const key of await caches.keys()) {
    if (key.startsWith(APP) && !keep.has(key)) await caches.delete(key);
  }
}

async function navigate(event) {
  const fresh = refresh();
  event.waitUntil(fresh.catch(() => {})); // a slow download still counts next time
  let name;
  try {
    name = await Promise.race([fresh, new Promise((_, no) => setTimeout(no, WAIT))]);
  } catch {
    name = await current();
  }
  const page = name && await (await caches.open(name)).match(INDEX, { ignoreVary: true });
  if (!page) return fetch(event.request);
  await writeMeta(clientKey(event.resultingClientId), { name, at: Date.now() });
  event.waitUntil(tidy(name));
  return page;
}

// Code and data come from the snapshot this page started with.
async function fromSnapshot(event, url) {
  const name = (await readMeta(clientKey(event.clientId)))?.name ?? await current();
  const hit = name && await (await caches.open(name)).match(url, { ignoreVary: true });
  return hit || fetch(event.request);
}

// Pictures: the network's copy when there is one, the saved copy when there is not.
async function picture(event) {
  const cache = await caches.open(PEAKS);
  const saved = await cache.match(event.request.url, { ignoreVary: true });
  const network = fetch(event.request.url, { cache: 'no-cache' }).then(async (res) => {
    if (res.ok) await cache.put(event.request.url, res.clone()).catch(() => {});
    return res;
  });
  event.waitUntil(network.catch(() => {}));
  if (!saved) return network;
  const slow = new Promise((done) => setTimeout(done, WAIT, saved));
  return Promise.race([network.then((res) => (res.ok ? res : saved)), slow]).catch(() => saved);
}

// Fills in missing pictures behind the game, a few at a time. Failures are tried again next visit.
async function warm(urls) {
  const cache = await caches.open(PEAKS);
  const queue = urls.filter((url) => url.startsWith(`${SCOPE}assets/peaks/`));
  const worker = async () => {
    while (queue.length) {
      const url = queue.pop();
      try {
        if (await cache.match(url, { ignoreVary: true })) continue;
        const res = await fetch(url, { cache: 'no-cache' });
        if (res.ok) await cache.put(url, res);
      } catch { /* this one can wait */ }
    }
  };
  await Promise.all(Array.from({ length: 4 }, worker));
}

self.addEventListener('install', (event) => {
  event.waitUntil(refresh().then(() => self.skipWaiting()));
});

self.addEventListener('message', (event) => {
  if (Array.isArray(event.data?.warm)) event.waitUntil(warm(event.data.warm));
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || !request.url.startsWith(SCOPE)) return;
  const url = request.url.split(/[?#]/)[0];
  const path = url.slice(SCOPE.length);
  if (request.mode === 'navigate') {
    if (path === '' || path === 'index.html') event.respondWith(navigate(event));
  } else if (path.startsWith('assets/peaks/')) event.respondWith(picture(event));
  else if (CORE.includes(path)) event.respondWith(fromSnapshot(event, url));
});
