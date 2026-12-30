import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import LogoutButton from '../ui/logout-button';
import InstitutionStatusControl from '../ui/platform-institution-status';
import PlatformInvitationForm from '../ui/platform-invitation-form';
import RoleAiAssistant from '../ui/role-ai-assistant';

type Person = { id: string; firstName: string; lastName: string; email: string; role: string; status: string };
type Branch = { id: string; code: string; name: string; address?: string | null; isActive: boolean; personnel: Person[] };
type Institution = {
  id: string; name: string; slug: string; countryCode: string; currency: string;
  isActive: boolean; createdAt: string; userCount: number; branchCount: number;
  directors: Person[]; branches: Branch[];
};
type Overview = { institutions: number; activeInstitutions: number; users: number; recentInstitutions: Institution[] };
type Directory = { items: Institution[]; pagination: { page: number; limit: number; total: number; pages: number } };
type PageProps = { searchParams: Promise<{ q?: string; page?: string }> };
const roleNames: Record<string, string> = {
  ADMIN: 'Administrateur institution', DIRECTOR: 'Directeur général',
  BRANCH_MANAGER: 'Chef d’agence', CREDIT_AGENT: 'Chargé de crédit',
  CASHIER: 'Caissier', TONTINIER: 'Tontinier', SUPER_ADMIN: 'ADMIN GESTmFin360',
};

export default async function PlatformHome({ searchParams }: PageProps) {
  const params = await searchParams;
  const query = (params.q || '').trim().slice(0, 100);
  const currentPage = Math.max(1, Number.parseInt(params.page || '1', 10) || 1);
  const token = (await cookies()).get('mf360_session')?.value;
  if (!token) redirect('/');
  const base = process.env.API_INTERNAL_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
  let response: Response;
  try {
    response = await fetch(`${base}/api/v1/auth/me`, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' });
  } catch { redirect('/'); }
  if (!response.ok) redirect('/');
  const identity = await response.json();
  if (identity.data?.role !== 'SUPER_ADMIN') redirect('/dashboard');

  let overview: Overview = { institutions: 0, activeInstitutions: 0, users: 0, recentInstitutions: [] };
  let directory: Directory = { items: [], pagination: { page: currentPage, limit: 20, total: 0, pages: 0 } };
  let available = false;
  try {
    const [summaryResponse, directoryResponse] = await Promise.all([
      fetch(`${base}/api/v1/platform/overview`, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' }),
      fetch(`${base}/api/v1/platform/institutions?search=${encodeURIComponent(query)}&page=${currentPage}&limit=20`, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' }),
    ]);
    if (summaryResponse.ok) { const payload = await summaryResponse.json(); overview = payload.data; available = true; }
    if (directoryResponse.ok) directory = (await directoryResponse.json()).data;
  } catch {}

  return <div className="shell">
    <aside className="sidebar">
      <div className="brand">GEST<span>mFin360</span></div>
      <div className="navlabel">ESPACE ADMIN GESTmFin360</div>
      <nav className="nav"><a className="active" href="/platform">Vue d’ensemble</a><a href="#institutions">Institutions & organisations</a></nav>
      <div className="sidefoot">Administration centrale<br/>Administration de GESTmFin360</div>
    </aside>
    <main className="main">
      <header className="top">
        <div><div className="eyebrow">CONSOLE ADMIN · GESTmFin360</div><h1 className="heading">Bienvenue, {identity.data.firstName}.</h1><p className="sub">Administration centrale des institutions, directions générales, agences et équipes.</p></div>
        <div className="accounttools"><div className="userpill"><strong>ADMIN GESTmFin360</strong><span>{identity.data.email}</span></div><LogoutButton userScope={(identity.data.tenantId || 'platform') + '-' + identity.data.id}/></div>
      </header>
      {!available && <div className="notice">Les indicateurs de la plateforme sont momentanément indisponibles.</div>}
      <section className="cards">
        <article className="card"><div className="cardlabel">Institutions enregistrées</div><div className="value">{overview.institutions}</div><div className="hint">Espaces créés sur GESTmFin360</div></article>
        <article className="card"><div className="cardlabel">Institutions actives</div><div className="value">{overview.activeInstitutions}</div><div className="hint">Espaces actuellement activés</div></article>
        <article className="card"><div className="cardlabel">Utilisateurs institutionnels</div><div className="value">{overview.users}</div><div className="hint">Directions et personnels des institutions</div></article>
      </section>
      <section className="section" id="institutions">
        <div className="sectionhead"><div><h2>Institutions et organigrammes</h2><p className="sub">Chaque institution, sa direction générale, ses agences et les collaborateurs affectés.</p></div></div>
        <form className="platformsearch" action="/platform" method="get">
          <input name="q" defaultValue={query} placeholder="Rechercher une institution…" aria-label="Rechercher une institution"/>
          <button type="submit">Rechercher</button>
          {query && <a href="/platform">Effacer</a>}
        </form>
        <div className="directorymeta">{directory.pagination.total} institution(s) · Page {directory.pagination.page} sur {Math.max(1, directory.pagination.pages)}</div>
        {directory.items.length ? <div className="institution-tree">{directory.items.map((item) => <details className="institution-node" key={item.id} open={directory.items.length <= 3}>
          <summary><span className="tree-icon">▣</span><span className="institution-name"><strong>{item.name}</strong><small>{item.slug} · {item.countryCode} · {item.currency}</small></span><span className={item.isActive ? 'status' : 'status status-muted'}>{item.isActive ? 'Active' : 'Suspendue'}</span><span className="tree-count">{item.branchCount} agence(s) · {item.userCount} utilisateur(s)</span></summary>
          <div className="institution-content">
            <div className="tree-group"><div className="tree-group-title">Direction générale</div>
              <PlatformInvitationForm institutionId={item.id} roles={['ADMIN','DIRECTOR']}/>
              {item.directors.length ? item.directors.map(person => <div className="tree-person" key={person.id}><strong>{person.firstName} {person.lastName}</strong><span>Directeur général · {person.email}</span></div>) : <div className="tree-empty">Directeur général non encore désigné.</div>}
            </div>
            <div className="tree-group"><div className="tree-group-title">Agences et équipes</div>
              {item.branches.length ? item.branches.map(branch => <div className="branch-node" key={branch.id}>
                <div className="branch-heading"><strong>{branch.name}</strong><span>{branch.code}</span><span className={branch.isActive ? 'status' : 'status status-muted'}>{branch.isActive ? 'Active' : 'Inactive'}</span></div>
                <div className="branch-team">{branch.personnel.length ? branch.personnel.map(person => <div className="tree-person" key={person.id}><strong>{person.firstName} {person.lastName}</strong><span>{roleNames[person.role] || person.role} · {person.email}</span></div>) : <div className="tree-empty">Aucun collaborateur affecté à cette agence.</div>}<PlatformInvitationForm institutionId={item.id} branchId={branch.id} branchName={branch.name} roles={['BRANCH_MANAGER']}/></div>
              </div>) : <div className="tree-empty">Aucune agence enregistrée.</div>}
            </div>
            <div className="institution-actions"><span>{item.userCount} compte(s) · Créée le {new Date(item.createdAt).toLocaleDateString('fr-FR')}</span><InstitutionStatusControl id={item.id} isActive={item.isActive}/></div>
          </div>
        </details>)}</div> : <div className="empty">{query ? 'Aucun résultat pour cette recherche.' : 'Aucune institution enregistrée pour le moment.'}</div>}
        {directory.pagination.pages > 1 && <div className="platformpagination">
          {currentPage > 1 && <a href={`/platform?q=${encodeURIComponent(query)}&page=${currentPage - 1}`}>← Précédent</a>}
          {currentPage < directory.pagination.pages && <a href={`/platform?q=${encodeURIComponent(query)}&page=${currentPage + 1}`}>Suivant →</a>}
        </div>}
      </section>
      <p className="sub" style={{marginTop:24}}>La console propriétaire présente l’organisation et les effectifs. Les opérations et données financières restent cloisonnées dans chaque institution.</p>
      <RoleAiAssistant role='SUPER_ADMIN'/>
    </main>
  </div>;
}