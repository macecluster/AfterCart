const CACHE = 'aftercart-shell-v1'
self.addEventListener('install', event => event.waitUntil(caches.open(CACHE).then(cache => cache.add('/offline.html'))))
self.addEventListener('activate', event => event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('aftercart-shell-') && key !== CACHE).map(key => caches.delete(key))))))
self.addEventListener('fetch', event => {
  const request = event.request
  if (request.mode !== 'navigate' || new URL(request.url).pathname.startsWith('/v1/')) return
  event.respondWith(fetch(request).catch(() => caches.match('/offline.html')))
})
