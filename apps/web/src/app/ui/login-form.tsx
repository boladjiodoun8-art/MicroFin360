'use client';
import { FormEvent, useState } from 'react';

export default function LoginForm() {
  const [mode,setMode]=useState<'login'|'register'>('login');
  const [email,setEmail]=useState(''); const [password,setPassword]=useState('');
  const [firstName,setFirstName]=useState(''); const [lastName,setLastName]=useState('');
  const [institutionName,setInstitutionName]=useState(''); const [countryCode,setCountryCode]=useState('BJ'); const [currency,setCurrency]=useState('XOF');
  const [error,setError]=useState(''); const [busy,setBusy]=useState(false);
  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError('');
    try {
      const endpoint=mode==='login'?'/api/session':'/api/register';
      const body=mode==='login'?{email,password}:{email,password,firstName,lastName,institutionName,countryCode,currency};
      const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
      const result=await response.json();
      if(!response.ok) throw new Error(Array.isArray(result.message)?result.message.join(' '):result.message||'Opération impossible.');
      window.location.assign('/dashboard');
    } catch(e) { setError(e instanceof Error?e.message:'Une erreur est survenue.'); }
    finally { setBusy(false); }
  }
  return <main className="loginpage"><section className="loginvisual"><div className="brand">MicroFin<span>360</span></div><div><h1>Pilotez votre institution avec plus de clarté.</h1><p>Clients, crédits et opérations réunis dans un espace de gestion conçu pour les institutions de microfinance.</p></div><small>MICROFIN360 · GESTION & PERFORMANCE</small></section><section className="loginform"><form className="formbox" onSubmit={submit}><div className="eyebrow">ESPACE ADMINISTRATEUR</div><h2>{mode==='login'?'Bienvenue.':'Créer votre espace.'}</h2><p>{mode==='login'?'Connectez-vous à votre espace MicroFin360.':'Enregistrez votre institution et créez le compte administrateur.'}</p>{error&&<div className="error" role="alert">{error}</div>}{mode==='register'&&<><div className="field"><label htmlFor="institution">Nom de l’institution</label><input id="institution" required minLength={2} value={institutionName} onChange={e=>setInstitutionName(e.target.value)} placeholder="Nom de votre institution"/></div><div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:12}}><div className="field"><label htmlFor="first">Prénom</label><input id="first" required value={firstName} onChange={e=>setFirstName(e.target.value)}/></div><div className="field"><label htmlFor="last">Nom</label><input id="last" required value={lastName} onChange={e=>setLastName(e.target.value)}/></div></div><div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:12}}><div className="field"><label htmlFor="country">Pays (ISO)</label><input id="country" required minLength={2} maxLength={2} value={countryCode} onChange={e=>setCountryCode(e.target.value.toUpperCase())}/></div><div className="field"><label htmlFor="currency">Devise (ISO)</label><input id="currency" required minLength={3} maxLength={3} value={currency} onChange={e=>setCurrency(e.target.value.toUpperCase())}/></div></div></>}<div className="field"><label htmlFor="email">Adresse e-mail</label><input id="email" type="email" autoComplete="username" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="nom@institution.com"/></div><div className="field"><label htmlFor="password">Mot de passe</label><input id="password" type="password" autoComplete={mode==='login'?'current-password':'new-password'} minLength={mode==='register'?12:1} required value={password} onChange={e=>setPassword(e.target.value)} placeholder={mode==='register'?'12 caractères minimum':'Votre mot de passe'}/></div><button className="primary" disabled={busy}>{busy?'Veuillez patienter…':mode==='login'?'Se connecter':'Créer mon espace'}</button><p style={{textAlign:'center',marginTop:20}}>{mode==='login'?'Première utilisation de MicroFin360 ?':'Vous avez déjà un compte ?'} <button type="button" onClick={()=>{setMode(mode==='login'?'register':'login');setError('');}} style={{border:0,background:'none',color:'#155eef',fontWeight:700,cursor:'pointer'}}>{mode==='login'?'Créer mon espace':'Se connecter'}</button></p></form></section></main>;
}