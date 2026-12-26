// Notifications de l'application COOHOSTY. Aucune page n'est gardée en mémoire : les données des clients restent sur le site.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));

self.addEventListener('push', event => {
  let notice = {};
  try { notice = event.data.json(); } catch { /* texte par défaut ci-dessous */ }
  event.waitUntil((async () => {
    await self.registration.showNotification(notice.title || 'COOHOSTY', {
      body: notice.body || 'Ouvrez l’application pour voir la nouveauté.', tag: notice.tag || 'coohosty', renotify: true,
      icon: '/app-admin/icon-192.png', badge: '/app-admin/badge-96.png', data: { url: notice.url || '/admin/commandes' },
    });
    for (const client of await self.clients.matchAll({ type: 'window' })) client.postMessage('orders-changed');
  })());
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || '/admin/commandes', self.location.origin);
  // Seules les pages de l'administration peuvent être ouvertes depuis une notification.
  const url = target.origin === self.location.origin && target.pathname.startsWith('/admin') ? target.href : `${self.location.origin}/admin/commandes`;
  event.waitUntil((async () => {
    const open = (await self.clients.matchAll({ type: 'window' })).find(client => 'focus' in client);
    if (open) { try { await open.focus(); if ('navigate' in open) { await open.navigate(url); return; } } catch { /* nouvelle fenêtre ci-dessous */ } }
    await self.clients.openWindow(url);
  })());
});
