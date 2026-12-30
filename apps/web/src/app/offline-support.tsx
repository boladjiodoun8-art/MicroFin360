'use client';

import { useEffect, useState } from 'react';

export default function OfflineSupport() {
  const [online, setOnline] = useState(true);

  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener('online', update);
    window.addEventListener('offline', update);

    if ('serviceWorker' in navigator) {
      const register = () => navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => undefined);
      if (document.readyState === 'complete') void register();
      else window.addEventListener('load', register, { once: true });
      return () => {
        window.removeEventListener('online', update);
        window.removeEventListener('offline', update);
        window.removeEventListener('load', register);
      };
    }

    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);

  if (online) return null;

  return (
    <div role="status" aria-live="assertive" style={{
      position: 'sticky', top: 0, zIndex: 10000, width: '100%',
      padding: '10px 16px', background: '#FFF3D9', color: '#704600',
      borderBottom: '1px solid #E9C879', textAlign: 'center',
      fontSize: 13, fontWeight: 700,
    }}>
      Mode hors connexion — les opérations financières ne sont pas confirmées par le serveur.
    </div>
  );
}
