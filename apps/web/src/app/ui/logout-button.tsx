'use client';

type OfflineRecord = { status?: string };
function readOfflineQueue(scope: string): Promise<OfflineRecord[]> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('gestmfin360-offline-' + scope, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('queue')) db.createObjectStore('queue', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('keys')) db.createObjectStore('keys');
    };
    request.onsuccess = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('queue')) { db.close(); resolve([]); return; }
      const tx = db.transaction('queue', 'readonly');
      const query = tx.objectStore('queue').getAll();
      query.onsuccess = () => { const records = query.result as OfflineRecord[]; db.close(); resolve(records); };
      query.onerror = () => { db.close(); reject(query.error); };
    };
    request.onerror = () => reject(request.error);
  });
}
function removeOfflineQueue(scope: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase('gestmfin360-offline-' + scope);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('Le stockage local est encore utilisé.'));
  });
}

export default function LogoutButton({ userScope }: { userScope: string }) {
  async function logout() {
    try {
      if (userScope && 'indexedDB' in window) {
        const records = await readOfflineQueue(userScope);
        const pending = records.filter(item => item.status === 'PENDING').length;
        const attention = records.filter(item => item.status === 'CONFLICT' || item.status === 'REJECTED').length;
        if (pending || attention) {
          const message = [
            'Des collectes hors ligne nécessitent encore une attention.',
            pending ? pending + ' collecte(s) restent provisoires et ne sont pas encore comptabilisées.' : '',
            attention ? attention + ' collecte(s) sont en conflit ou rejetées.' : '',
            'Si vous vous déconnectez, ces données resteront chiffrées sur cet appareil et seront retrouvables uniquement avec le même compte et la même institution. Elles ne seront pas transférées au prochain utilisateur.',
            'Voulez-vous tout de même vous déconnecter ?'
          ].filter(Boolean).join('\n\n');
          if (!window.confirm(message)) return;
        } else {
          await removeOfflineQueue(userScope).catch(() => undefined);
        }
      }
      await fetch('/api/logout', { method: 'POST' });
      window.location.assign('/');
    } catch {
      window.alert('Impossible de vérifier les collectes hors ligne. Pour protéger les opérations en attente, la déconnexion a été annulée.');
    }
  }
  return <button className="logout" onClick={logout}>Déconnexion</button>;
}
