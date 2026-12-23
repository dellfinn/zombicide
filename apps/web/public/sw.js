const SHELL_CACHE = "vigilia-shell-v1";
const RUNTIME_CACHE = "vigilia-runtime-v2";
const ACTIVE_CACHES = new Set([SHELL_CACHE, RUNTIME_CACHE]);

const PRECACHE_URLS = [
  "/",
  "/manifest.webmanifest",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon-maskable-512.png",
  "/icons/apple-touch-icon.png",
];

const BYPASS_PREFIXES = [
  "/socket.io",
  "/audio/",
  "/health",
  "/__dev_log",
  "/__debug",
  "/__vite_ping",
  "/@vite",
  "/@fs",
  "/@id",
  "/node_modules",
  "/src/",
];

const CACHE_FIRST_PREFIXES = ["/assets/", "/draco/", "/icons/"];

/** @param {string} pathname */
function shouldBypass(pathname) {
  return BYPASS_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

/** @param {string} pathname */
function isCacheFirst(pathname) {
  if (pathname === "/manifest.webmanifest") return true;
  return CACHE_FIRST_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

/**
 * @typedef {{
 *   waitUntil(promise: Promise<unknown>): void;
 * }} SwExtendableEvent
 *
 * @typedef {{
 *   request: Request;
 *   respondWith(response: Promise<Response>): void;
 * }} SwFetchEvent
 *
 * @typedef {{
 *   data?: { type?: string };
 * }} SwMessageEvent
 *
 * @typedef {{
 *   location: Location;
 *   skipWaiting(): Promise<void>;
 *   clients: { claim(): Promise<void> };
 *   addEventListener(type: "install", listener: (event: SwExtendableEvent) => void): void;
 *   addEventListener(type: "activate", listener: (event: SwExtendableEvent) => void): void;
 *   addEventListener(type: "message", listener: (event: SwMessageEvent) => void): void;
 *   addEventListener(type: "fetch", listener: (event: SwFetchEvent) => void): void;
 * }} SwScope
 */

/** @type {SwScope} */
const sw = /** @type {unknown} */ (self);

/**
 * @param {Cache} cache
 * @param {Request} request
 * @param {Response} response
 */
async function safeCachePut(cache, request, response) {
  if (response.status !== 200 || response.type !== "basic") return;
  try {
    await cache.put(request, response.clone());
  } catch {
    // Falhas de cache (ex.: quota ou resposta não cacheável) não devem bloquear a rede.
  }
}

/**
 * @param {Request} request
 * @param {string | null} fallbackUrl
 * @returns {Promise<Response>}
 */
async function networkFirst(request, fallbackUrl) {
  const cache = await caches.open(RUNTIME_CACHE);
  try {
    const response = await fetch(request);
    await safeCachePut(cache, request, response);
    return response;
  } catch (error) {
    const cached = await cache.match(request);
    if (cached !== undefined) return cached;
    if (fallbackUrl !== null) {
      const shellCache = await caches.open(SHELL_CACHE);
      const fallback = await shellCache.match(fallbackUrl);
      if (fallback !== undefined) return fallback;
    }
    throw error;
  }
}

/**
 * @param {Request} request
 * @returns {Promise<Response>}
 */
async function cacheFirst(request) {
  const cache = await caches.open(RUNTIME_CACHE);
  const cached = await cache.match(request);
  if (cached !== undefined) return cached;
  const response = await fetch(request);
  await safeCachePut(cache, request, response);
  return response;
}

async function handleInstall() {
  try {
    const cache = await caches.open(SHELL_CACHE);
    await cache.addAll(PRECACHE_URLS);
  } catch {
    // Não bloqueia a instalação se algum recurso opcional falhar em dev.
  }
  await sw.skipWaiting();
}

async function handleActivate() {
  const keys = await caches.keys();
  await Promise.all(keys.filter((key) => !ACTIVE_CACHES.has(key)).map((key) => caches.delete(key)));
  await sw.clients.claim();
}

sw.addEventListener("install", (event) => {
  event.waitUntil(handleInstall());
});

sw.addEventListener("activate", (event) => {
  event.waitUntil(handleActivate());
});

sw.addEventListener("message", (event) => {
  if (event.data?.type === "SKIP_WAITING") {
    void sw.skipWaiting();
  }
});

sw.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  if (request.headers.has("range")) return;

  const url = new URL(request.url);
  if (url.origin !== sw.location.origin) return;
  if (shouldBypass(url.pathname)) return;

  if (request.mode === "navigate") {
    event.respondWith(networkFirst(request, "/"));
    return;
  }

  if (isCacheFirst(url.pathname)) {
    event.respondWith(cacheFirst(request));
    return;
  }

  event.respondWith(networkFirst(request, null));
});
