/* Service Worker Web Push event handlers imported by Workbox SW */

self.addEventListener('push', (event) => {
  let payload = {
    title: 'Arbiter Coffee Shop',
    body: 'You have a new update.',
    url: '/',
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      payload = { ...payload, ...parsed };
    } catch {
      payload.body = event.data.text() || payload.body;
    }
  }

  const options = {
    body: payload.body,
    icon: '/icons/logo192.png',
    badge: '/icons/logo96.png',
    vibrate: [200, 100, 200],
    data: { url: payload.url || '/' },
    ...(payload.tag ? { tag: String(payload.tag), renotify: true } : {}),
  };

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      let hasFocusedClient = false;
      for (const client of clients) {
        if (client.focused || client.visibilityState === 'visible') {
          hasFocusedClient = true;
        }
        client.postMessage({ type: 'ARBITER_PUSH_RECEIVED', payload });
      }
      if (hasFocusedClient) {
        return undefined;
      }
      return self.registration.showNotification(payload.title, options);
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || '/';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ('focus' in client) {
          client.navigate(targetUrl);
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    }),
  );
});
