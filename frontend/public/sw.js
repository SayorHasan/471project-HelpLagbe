// Never cache authenticated pages, API responses or customer photos.
self.addEventListener("fetch", event => {
  if (event.request.mode !== "navigate" || new URL(event.request.url).origin !== self.location.origin) return;
  event.respondWith(fetch(event.request).catch(() => new Response(
    '<!doctype html><meta name="viewport" content="width=device-width"><title>HelpLagbe</title><main style="font:18px system-ui;padding:8%"><h1>HelpLagbe</h1>You are offline. Reconnect to see current bookings and payments. <a href="">Try again</a></main>',
    { headers:{"Content-Type":"text/html; charset=utf-8"} })));
});
self.addEventListener("push", event => {
  const notice = event.data?.json() || {};
  event.waitUntil(self.registration.showNotification(notice.title || "HelpLagbe", {
    body: notice.body, icon:"/icon-192.png", tag:"workspace",
  }));
});
self.addEventListener("notificationclick", event => {
  event.notification.close();
  event.waitUntil(self.clients.matchAll({ type:"window" }).then(tabs =>
    tabs.length ? tabs[0].focus() : self.clients.openWindow("/")));
});
