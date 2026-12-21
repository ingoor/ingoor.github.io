// Replaces the offline copy of the app at its old address: removes itself, then reloads open pages,
// which forwards them to the new address. Saved plans are not touched.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    await self.registration.unregister();
    const pages = await self.clients.matchAll({ type: "window" });
    await Promise.all(pages.map((c) => c.navigate(c.url).catch(() => {})));
  })());
});
