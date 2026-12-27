const key = "lumi-shell-17";
self.oninstall = (e) =>
  e.waitUntil(
    caches
      .open(key)
      .then((c) =>
        c.addAll([
          "./",
          "index.html",
          "login.mjs",
          "main.mjs",
          "model.mjs",
          "trends.mjs",
          "family.mjs",
          "storage.mjs",
          "notifications.mjs",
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

self.onpush = (event) => {
  event.waitUntil(
    self.registration.showNotification("Lumi", {
      body: "Your reminder is ready. Open Lumi to check the latest log.",
      icon: "./moon.png",
      tag: "lumi-care",
    }),
  );
};
self.onnotificationclick = (event) => {
  event.notification.close();
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window" });
      const existing = windows.find((client) =>
        client.url.startsWith(self.registration.scope),
      );
      if (existing) return existing.focus();
      return self.clients.openWindow(self.registration.scope);
    })(),
  );
};
