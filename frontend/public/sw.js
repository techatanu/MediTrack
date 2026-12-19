// Receives files shared from other apps (WhatsApp, Gallery) when MediTrack is installed.
// It caches nothing else: medical records must not be left on the device.
const SHARED = 'shared-files';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

const keepSharedFiles = async (request) => {
  const files = (await request.formData()).getAll('files').slice(0, 20);
  await caches.delete(SHARED);
  const cache = await caches.open(SHARED);
  await Promise.all(
    files.map((file, i) =>
      cache.put(
        `/shared/${i}`,
        new Response(file, {
          headers: { 'Content-Type': file.type, 'X-File-Name': encodeURIComponent(file.name) },
        })
      )
    )
  );
  return Response.redirect('/upload?shared=1', 303);
};

self.addEventListener('fetch', (event) => {
  const { pathname } = new URL(event.request.url);
  if (event.request.method === 'POST' && pathname === '/share-target') {
    event.respondWith(keepSharedFiles(event.request));
  }
});
