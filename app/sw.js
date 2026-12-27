const key = "lumi-shell-2";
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
