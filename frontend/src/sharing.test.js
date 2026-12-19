import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { takeSharedFiles } from './utils/sharedFiles';

const source = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');

// A small stand-in for the browser's Cache API.
const fakeCaches = () => {
  const all = new Map();
  return {
    open: async (name) => {
      if (!all.has(name)) all.set(name, new Map());
      const cache = all.get(name);
      return {
        put: async (key, response) => cache.set(key, response),
        keys: async () => [...cache.keys()],
        match: async (key) => cache.get(key)?.clone(),
      };
    },
    delete: async (name) => all.delete(name),
    names: () => [...all.keys()],
  };
};

describe('files shared from WhatsApp', () => {
  const handlers = {};
  beforeEach(() => {
    vi.stubGlobal('caches', fakeCaches());
    const self = { addEventListener: (name, fn) => { handlers[name] = fn; }, clients: {} };
    // Response.redirect needs an absolute address outside a browser.
    const FakeResponse = class extends Response {
      static redirect(url, status) { return { url, status }; }
    };
    new Function('self', 'Response', source)(self, FakeResponse);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('reach the upload screen with their names and types, once', async () => {
    const body = new FormData();
    body.append('files', new File(['%PDF-1.4 a'], 'डॉक्टर.pdf', { type: 'application/pdf' }));
    body.append('files', new File(['img'], 'photo.jpg', { type: 'image/jpeg' }));
    let answer;
    handlers.fetch({
      request: new Request('https://app.example/share-target', { method: 'POST', body }),
      respondWith: (promise) => { answer = promise; },
    });
    expect(await answer).toEqual({ url: '/upload?shared=1', status: 303 });

    const files = await takeSharedFiles();
    expect(files.map((f) => [f.name, f.type])).toEqual([['डॉक्टर.pdf', 'application/pdf'], ['photo.jpg', 'image/jpeg']]);
    expect(await files[0].text()).toBe('%PDF-1.4 a');
    expect(caches.names()).toEqual([]);
    expect(await takeSharedFiles()).toEqual([]);
  });

  it('leaves every other request alone, so nothing medical is cached', () => {
    const respondWith = vi.fn();
    for (const [path, method] of [['/api/reports', 'GET'], ['/share-target', 'GET'], ['/api/uploads', 'POST']]) {
      handlers.fetch({ request: new Request(`https://app.example${path}`, { method }), respondWith });
    }
    expect(respondWith).not.toHaveBeenCalled();
  });
});
