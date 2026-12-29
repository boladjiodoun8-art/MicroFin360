'use client';

import { useState } from 'react';

export default function InstitutionStatusControl({ id, isActive }: { id: string; isActive: boolean }) {
  const [active, setActive] = useState(isActive);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  async function changeStatus() {
    const next = !active;
    const reason = window.prompt(next
      ? 'Motif de réactivation de cette institution (8 caractères minimum) :'
      : 'Motif de suspension de cette institution (8 caractères minimum) :');
    if (!reason?.trim() || reason.trim().length < 8) return;
    if (!window.confirm(next
      ? 'Confirmer la réactivation de cette institution ?'
      : 'Confirmer la suspension ? Les utilisateurs de cette institution ne pourront plus ouvrir de session.')) return;

    setBusy(true);
    setMessage('');
    try {
      const response = await fetch(`/api/platform/institutions/${encodeURIComponent(id)}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive: next, reason: reason.trim() }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.message || 'Modification impossible.');
      setActive(next);
      setMessage(next ? 'Institution réactivée.' : 'Institution suspendue.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Une erreur est survenue.');
    } finally {
      setBusy(false);
    }
  }

  return <div className="institutionstatus">
    <span className={active ? 'livepill' : 'offpill'}>{active ? 'Active' : 'Suspendue'}</span>
    <button className="actionbtn" type="button" disabled={busy} onClick={changeStatus}>
      {busy ? 'Traitement…' : active ? 'Suspendre' : 'Réactiver'}
    </button>
    {message && <small role="status">{message}</small>}
  </div>;
}
