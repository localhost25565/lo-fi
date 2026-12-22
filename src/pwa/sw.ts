/**
 * Service worker: precaches every file of the build on install, so the whole
 * game works offline, then serves from the cache first. The build
 * (scripts/build.ts) fills in PRECACHE and CACHE_VERSION.
 */

declare const PRECACHE: string[];
declare const CACHE_VERSION: string;

// The DOM types don't include service worker events; these are the parts used here.
type SwExtendableEvent = Event & { waitUntil(promise: Promise<unknown>): void };
type SwFetchEvent = SwExtendableEvent & {
  request: Request;
  respondWith(response: Promise<Response>): void;
};
type ServiceWorkerScope = {
  addEventListener(
    type: "install" | "activate",
    listener: (event: SwExtendableEvent) => void,
  ): void;
  addEventListener(type: "fetch", listener: (event: SwFetchEvent) => void): void;
  skipWaiting(): Promise<void>;
  clients: { claim(): Promise<void> };
  location: Location;
};

const worker = self as unknown as ServiceWorkerScope;
const CACHE = `lo-fi-${CACHE_VERSION}`;

worker.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      // Always asks the site: a copy the browser kept from the last version would mix the two.
      .then((cache) =>
        cache.addAll(PRECACHE.map((file) => new Request(file, { cache: "no-cache" }))),
      )
      .then(() => worker.skipWaiting()),
  );
});

worker.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      // The version before this one stays: a game still open on it loads its screens from there.
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith("lo-fi-") && key !== CACHE)
            .slice(0, -1)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => worker.clients.claim()),
  );
});

worker.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET" || new URL(request.url).origin !== worker.location.origin) return;
  event.respondWith(
    caches.open(CACHE).then(async (cache) => {
      // Pages fall back to the cached game page, so the game opens offline.
      const cached =
        (await cache.match(request, { ignoreSearch: request.mode === "navigate" })) ??
        (request.mode === "navigate" ? await cache.match("./") : undefined);
      return cached ?? (await caches.match(request)) ?? fetch(request);
    }),
  );
});
