'use client';

import { useEffect } from 'react';

export default function OfflineSupport() {
  useEffect(() => {
    if ('serviceWorker' in navigator) {
      if (process.env.NODE_ENV === 'production') {
        void navigator.serviceWorker.register('/sw.js', { scope: '/' })
          .then(async (registration) => {
            await navigator.serviceWorker.ready;
            const worker = registration.active ?? navigator.serviceWorker.controller;
            worker?.postMessage({ type: 'CACHE_CURRENT_PAGE', url: window.location.href });
          })
          .catch(() => {
            // The site stays usable online if service workers are unavailable.
          });
      } else {
        void navigator.serviceWorker.getRegistrations().then((registrations) => {
          const appRegistration = registrations.find((registration) =>
            registration.scope === `${window.location.origin}/`
          );
          if (!appRegistration) return;

          const reloadKey = 'shubyte_dev_service_worker_removed';
          const shouldReload = !window.sessionStorage.getItem(reloadKey);
          window.sessionStorage.setItem(reloadKey, '1');
          void appRegistration.unregister().then(() => {
            void caches.keys().then((keys) => Promise.all(
              keys.filter((key) => key.startsWith('shubyte-public-')).map((key) => caches.delete(key))
            )).then(() => {
              if (shouldReload) window.location.reload();
            });
          });
        }).catch(() => {
          // Development works without service worker cleanup.
        });
      }
    }

    const handleProductClick = (event: MouseEvent) => {
      if (navigator.onLine || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

      const target = event.target;
      if (!(target instanceof Element)) return;
      const anchor = target.closest<HTMLAnchorElement>('a[href]');
      if (!anchor || anchor.target === '_blank' || anchor.hasAttribute('download')) return;

      const destination = new URL(anchor.href, window.location.href);
      if (destination.origin !== window.location.origin || !destination.pathname.startsWith('/products/')) return;

      event.preventDefault();
      event.stopPropagation();
      window.location.assign(`/offline.html?requested=${encodeURIComponent(destination.pathname)}`);
    };

    document.addEventListener('click', handleProductClick, true);
    return () => document.removeEventListener('click', handleProductClick, true);
  }, []);

  return null;
}
