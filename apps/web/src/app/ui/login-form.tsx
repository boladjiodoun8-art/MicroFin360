'use client';
import { FormEvent, useState } from 'react';

export default function LoginForm() {
  const [email,setEmail]=useState(''); const [password,setPassword]=useState('');
  const [error,setError]=useState(''); const [busy,setBusy]=useState(false);
  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError('');
    try {
      const response=await fetch('/api/session',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password})});
      const result=await response.json();
      if(!response.ok) throw new Error(result.message || 'Connexion impossible.');
      window.location.assign('/dashboard');
    } catch(e) { setError(e instanceof Error?e.message:'Une erreur est survenue.'); }
    finally { setBusy(false); }
  }
  return <main className="loginpage"><section className="loginvisual"><div className="brand">MICROFIN<span>360</span></div><div><h1>Pilotez votre institution avec plus de clarté.</h1><p>Clients, crédits et opérations réunis dans un espace de gestion conçu pour les institutions de microfinance.</p></div><small>MICROFIN360 · GESTION & PERFORMANCE</small></section><section className="loginform"><form className="formbox" onSubmit={submit}><div className="eyebrow">ESPACE INSTITUTION</div><h2>Bienvenue.</h2><p>Connectez-vous à votre espace MicroFin360.</p>{error&&<div className="error" role="alert">{error}</div>}<div className="field"><label htmlFor="email">Adresse e-mail</label><input id="email" type="email" autoComplete="username" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="nom@institution.com"/></div><div className="field"><label htmlFor="password">Mot de passe</label><input id="password" type="password" autoComplete="current-password" required value={password} onChange={e=>setPassword(e.target.value)} placeholder="Votre mot de passe"/></div><button className="primary" disabled={busy}>{busy?'Connexion…':'Se connecter'}</button></form></section></main>;
}