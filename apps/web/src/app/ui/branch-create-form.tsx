'use client';
import { FormEvent, useState } from 'react';

export default function BranchCreateForm() {
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setMessage(''); setFailed(false);
    try {
      const response = await fetch('/api/branches', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code, name, address }) });
      const result = await response.json();
      if (!response.ok) throw new Error(Array.isArray(result.message) ? result.message.join(' ') : result.message || 'Création impossible.');
      setCode(''); setName(''); setAddress(''); setMessage('Agence créée avec succès.'); window.location.reload();
    } catch (error) { setFailed(true); setMessage(error instanceof Error ? error.message : 'Une erreur est survenue.'); }
    finally { setBusy(false); }
  }
  return <form className="branchform" onSubmit={submit}>
    <div className="formgrid">
      <div className="field"><label htmlFor="branch-code">Code agence</label><input id="branch-code" required maxLength={20} value={code} onChange={e => setCode(e.target.value.toUpperCase())} placeholder="Ex. COT-01"/></div>
      <div className="field"><label htmlFor="branch-name">Nom de l’agence</label><input id="branch-name" required minLength={2} value={name} onChange={e => setName(e.target.value)} placeholder="Ex. Cotonou Centre"/></div>
    </div>
    <div className="field"><label htmlFor="branch-address">Adresse (facultatif)</label><input id="branch-address" value={address} onChange={e => setAddress(e.target.value)} placeholder="Quartier, ville"/></div>
    {message && <p className={failed ? 'error' : 'successmsg'} role="status">{message}</p>}
    <button className="primary compact" disabled={busy}>{busy ? 'Création…' : 'Créer l’agence'}</button>
  </form>;
}
