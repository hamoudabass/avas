const version = 'avas-pilot-2'
const files = [
  './',
  'index.html',
  'main.css',
  'main.js',
  'queue.js',
  'map.js',
  'qr.js',
  'ali.json',
  'icon.svg',
  'icon192.png',
  'icon512.png',
  'app.webmanifest',
]
const paths = files.map((f) => new URL(f, self.registration.scope).href)
self.oninstall = (e) =>
  e.waitUntil(caches.open(version).then((c) => c.addAll(files)))
self.onactivate = (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith('avas-pilot-') && k !== version)
            .map((k) => caches.delete(k)),
        ),
      ),
  )
self.onfetch = (e) => {
  const url = e.request.url
  if (e.request.method !== 'GET') return
  if (url === new URL('config.js', self.registration.scope).href) {
    e.respondWith(
      fetch(e.request).catch(
        () =>
          new Response('export const firebaseConfig=null', {
            headers: { 'Content-Type': 'text/javascript' },
          }),
      ),
    )
  } else if (paths.includes(url)) {
    e.respondWith(fetch(e.request).catch(() => caches.match(e.request)))
  }
}
