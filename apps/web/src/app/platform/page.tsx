import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import LogoutButton from '../ui/logout-button';
import InstitutionStatusControl from '../ui/platform-institution-status';

type Institution = {
  id: string; name: string; countryCode: string; currency: string;
  isActive: boolean; createdAt: string; userCount: number;
};
type Overview = { institutions: number; activeInstitutions: number; users: number; recentInstitutions: Institution[] };

export default async function PlatformHome() {
  const token = (await cookies()).get('mf360_session')?.value;
  if (!token) redirect('/');
  const base = process.env.API_INTERNAL_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
  let response: Response;
  try {
    response = await fetch(`${base}/api/v1/auth/me`, {
      headers: { Authorization: `Bearer ${token}` }, cache: 'no-store',
    });
  } catch { redirect('/'); }
  if (!response.ok) redirect('/');
  const identity = await response.json();
  if (identity.data?.role !== 'SUPER_ADMIN') redirect('/dashboard');

  let overview: Overview = { institutions: 0, activeInstitutions: 0, users: 0, recentInstitutions: [] };
  let available = false;
  try {
    const result = await fetch(`${base}/api/v1/platform/overview`, {
      headers: { Authorization: `Bearer ${token}` }, cache: 'no-store',
    });
    if (result.ok) { const payload = await result.json(); overview = payload.data; available = true; }
  } catch {}

  return <div className="shell">
    <aside className="sidebar">
      <div className="brand">MicroFin<span>360</span></div>
      <div className="navlabel">ESPACE PROPRIÉTAIRE</div>
      <nav className="nav"><a className="active" href="/platform">Vue d’ensemble</a><a href="/platform">Institutions</a></nav>
      <div className="sidefoot">Administration centrale<br/>Accès propriétaire · MicroFin360</div>
    </aside>
    <main className="main">
      <header className="top">
        <div><div className="eyebrow">CONSOLE PROPRIÉTAIRE · MICROFIN360</div><h1 className="heading">Bienvenue, {identity.data.firstName}.</h1><p className="sub">Supervision de la plateforme et de ses institutions clientes.</p></div>
        <div className="accounttools"><div className="userpill"><strong>Propriétaire · SUPER ADMIN</strong><span>{identity.data.email}</span></div><LogoutButton/></div>
      </header>
      {!available && <div className="notice">Les indicateurs de la plateforme sont momentanément indisponibles.</div>}
      <section className="cards">
        <article className="card"><div className="cardlabel">Institutions enregistrées</div><div className="value">{overview.institutions}</div><div className="hint">Espaces créés sur MicroFin360</div></article>
        <article className="card"><div className="cardlabel">Institutions actives</div><div className="value">{overview.activeInstitutions}</div><div className="hint">Espaces actuellement activés</div></article>
        <article className="card"><div className="cardlabel">Utilisateurs institutionnels</div><div className="value">{overview.users}</div><div className="hint">Hors comptes propriétaires</div></article>
      </section>
      <section className="section">
        <div className="sectionhead"><div><h2>Institutions récentes</h2><p className="sub">Vue administrative limitée aux informations de compte et d’inscription.</p></div></div>
        <div className="tablewrap">{overview.recentInstitutions.length ? <table><thead><tr><th>Institution</th><th>Pays</th><th>Devise</th><th>Utilisateurs</th><th>Gestion</th><th>Création</th></tr></thead><tbody>
          {overview.recentInstitutions.map((item) => <tr key={item.id}><td>{item.name}</td><td>{item.countryCode}</td><td>{item.currency}</td><td>{item.userCount}</td><td><InstitutionStatusControl id={item.id} isActive={item.isActive}/></td><td>{new Date(item.createdAt).toLocaleDateString('fr-FR')}</td></tr>)}
        </tbody></table> : <div className="empty">Aucune institution enregistrée pour le moment. Les nouvelles institutions apparaîtront ici après leur inscription.</div>}</div>
      </section>
      <p className="sub" style={{marginTop:24}}>Les données financières et les opérations internes des institutions restent isolées de cet espace propriétaire.</p>
    </main>
  </div>;
}
