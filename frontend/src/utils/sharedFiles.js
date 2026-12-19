const SHARED = 'shared-files'; // written by public/sw.js

/** Takes the files another app just shared with MediTrack. They are removed from the cache. */
export const takeSharedFiles = async () => {
  if (!('caches' in globalThis)) return [];
  const cache = await caches.open(SHARED);
  const keys = await cache.keys();
  const files = await Promise.all(
    keys.map(async (key) => {
      const response = await cache.match(key);
      const name = decodeURIComponent(response.headers.get('X-File-Name') || 'shared file');
      return new File([await response.blob()], name, { type: response.headers.get('Content-Type') });
    })
  );
  await caches.delete(SHARED);
  return files;
};
