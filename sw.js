/* ==========================================================================
   EE STUDIO v6.5 — CHROME ANDROID 2026 INSTALLABLE & UPDATE-SAFE SW
   ==========================================================================
   * Pre-caches the offline app shell (./, ./index.html, ./manifest.json,
     ./icons/*.png) during install so Chrome Android mints a native WebAPK.
   * Uses Network-First on HTML navigations so every GitHub index.html push
     loads immediately while still working cleanly offline.
   ========================================================================== */

const CACHE_NAME = "ee-studio-pwa-v65";
const CORE_SHELL_ASSETS = [
  "./",
  "./index.html",
  "./manifest.json",
  "./manifest.webmanifest",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-512-maskable.png",
  "./icons/apple-touch-icon.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) =>
        Promise.allSettled(
          CORE_SHELL_ASSETS.map((url) =>
            fetch(url, { cache: "no-cache" })
              .then((res) => (res && res.ok ? cache.put(url, res) : null))
              .catch(() => null)
          )
        )
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (!req || req.method !== "GET") return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.searchParams.has("_ee_chk") || url.searchParams.has("_v")) return;

  // Network-First for HTML / navigation -> always pulls latest GitHub deploy
  if (req.mode === "navigate" || url.pathname.endsWith("/") || url.pathname.endsWith(".html")) {
    event.respondWith(
      fetch(req, { cache: "no-cache" })
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put("./index.html", copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(req).then((m) => m || caches.match("./index.html") || caches.match("./")))
    );
    return;
  }

  // Cache-First with network fill for local PWA icons & manifest
  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req).then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => {});
        }
        return res;
      });
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetQid = event.notification?.data?.questionId || "";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clientsList) => {
      for (const client of clientsList) {
        if ("focus" in client) {
          client.focus();
          if (targetQid) client.postMessage({ type: "EE_OPEN_CONCEPT", questionId: targetQid });
          return;
        }
      }
      if (self.clients.openWindow) return self.clients.openWindow("./index.html");
    })
  );
});
