'use client';
import { useState } from 'react';

type Message = { role: 'user' | 'assistant'; content: string };
const prompts: Record<string, string[]> = {
  SUPER_ADMIN: ['Fais le point sur la situation globale de GESTmFin360.', 'Quelles institutions nécessitent un suivi ?', 'Aide-moi à organiser le contrôle de la plateforme.'],
  ADMIN: ['Fais le point sur les indicateurs de mon institution.', 'Quelles sont les priorités à traiter aujourd’hui ?', 'Aide-moi à organiser le suivi des agences.'],
  DIRECTOR: ['Fais le point sur les indicateurs de l’institution.', 'Quelles sont les urgences à suivre aujourd’hui ?', 'Comment améliorer le suivi des agences ?'],
  BRANCH_MANAGER: ['Quelles sont les priorités de mon agence aujourd’hui ?', 'Aide-moi à contrôler les remises des agents.', 'Comment organiser le travail de mon équipe ?'],
  CREDIT_AGENT: ['Quelles échéances dois-je traiter en priorité ?', 'Aide-moi à préparer ma tournée de recouvrement.', 'Comment expliquer un retard à un client ?'],
  CASHIER: ['Quelles remises dois-je contrôler ?', 'Aide-moi à vérifier les écarts de caisse.', 'Quelles vérifications faire avant la clôture ?'],
  TONTINIER: ['Quelles fonctionnalités sont disponibles pour mon poste ?', 'Quelles informations dois-je préparer pour le module tontine ?'],
};
const roleLabels: Record<string, string> = { SUPER_ADMIN: 'ADMIN GESTmFin360', ADMIN: 'Administrateur institution', DIRECTOR: 'Directeur général', BRANCH_MANAGER: 'Chef d’agence', CREDIT_AGENT: 'Chargé de crédit', CASHIER: 'Caissier', TONTINIER: 'Tontinier' };

export default function RoleAiAssistant({ role }: { role: string }) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [expanded, setExpanded] = useState(true);
  const suggestions = prompts[role] || ['Comment puis-je utiliser GESTmFin360 ?'];

  async function send(text = draft) {
    const content = text.trim();
    if (!content || busy) return;
    const next: Message[] = [...messages, { role: 'user', content }];
    setMessages(next);
    setDraft('');
    setError('');
    setBusy(true);
    try {
      const response = await fetch('/api/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: next.slice(-8) }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.message || 'L’assistant est indisponible.');
      setMessages([...next, { role: 'assistant', content: result.answer }]);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Une erreur est survenue.');
      setMessages(next);
    } finally {
      setBusy(false);
    }
  }

  return <section className="section ai-assistant" id="assistant-ia">
    <div className="ai-head">
      <div><div className="ai-kicker">GESTmFin360 · INTELLIGENCE ASSISTÉE</div><h2>Assistant IA</h2><p className="sub">Un assistant qui comprend votre fonction et respecte votre périmètre d’accès.</p></div>
      <button className="ai-collapse" type="button" onClick={() => setExpanded(!expanded)}>{expanded ? 'Réduire' : 'Ouvrir'}</button>
    </div>
    {expanded && <div className="ai-body">
      <div className="ai-profile"><span className="ai-spark">✦</span><div><strong>Assistant GESTmFin360</strong><small>{roleLabels[role] || 'Espace personnel'} · Données autorisées uniquement</small></div><span className="ai-secure">Accès contrôlé</span></div>
      <div className="ai-messages" aria-live="polite">
        {!messages.length && <div className="ai-welcome"><strong>Bonjour ! Comment puis-je vous aider ?</strong><p>Je peux vous aider à comprendre vos indicateurs, organiser vos priorités et utiliser les fonctionnalités autorisées pour votre poste.</p></div>}
        {messages.map((message, index) => <div key={index} className={message.role === 'user' ? 'ai-message user' : 'ai-message assistant'}><span>{message.role === 'user' ? 'Vous' : 'Assistant IA'}</span><p>{message.content}</p></div>)}
        {busy && <div className="ai-typing">L’assistant analyse votre demande…</div>}
      </div>
      {error && <div className="error ai-error">{error}</div>}
      {!messages.length && <div className="ai-suggestions">{suggestions.map((item) => <button key={item} type="button" onClick={() => send(item)} disabled={busy}>{item}</button>)}</div>}
      <form className="ai-compose" onSubmit={(event) => { event.preventDefault(); void send(); }}>
        <textarea value={draft} onChange={(event) => setDraft(event.target.value)} maxLength={3000} rows={2} placeholder="Posez votre question à l’assistant…" aria-label="Votre question à l’assistant IA" />
        <button type="submit" disabled={busy || !draft.trim()}>{busy ? 'Analyse…' : 'Envoyer'}</button>
      </form>
      <p className="ai-disclaimer">L’assistant conseille et explique. Il ne valide ni ne réalise d’opérations financières.</p>
    </div>}
  </section>;
}
