const key = "lumi-shell-10";
self.oninstall = (e) =>
  e.waitUntil(
    caches
      .open(key)
      .then((c) =>
        c.addAll([
          "./",
          "index.html",
          "main.mjs",
          "model.mjs",
          "family.mjs",
          "storage.mjs",
          "style.css",
          "moon.png",
          "manifest.webmanifest",
        ]),
      ),
  );
self.onfetch = (e) => {
  if (e.request.method === "GET")
    e.respondWith(
      fetch(e.request).catch(() =>
        caches.open(key).then((c) => c.match(e.request)),
      ),
    );
};

self.onactivate = (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith("lumi-shell-") && k !== key)
            .map((k) => caches.delete(k)),
        ),
      ),
  );
