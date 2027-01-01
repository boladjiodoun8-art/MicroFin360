import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import BranchCreateForm from '../../ui/branch-create-form';

type Branch = { id: string; code: string; name: string; address?: string | null; isActive: boolean; _count?: { users: number; staffAssignments: number; clients: number; credits: number } };
const base = () => process.env.API_INTERNAL_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

export default async function AgenciesPage() {
  const token = (await cookies()).get('mf360_session')?.value;
  if (!token) redirect('/');
  const meResponse = await fetch(`${base()}/api/v1/auth/me`, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' });
  if (!meResponse.ok) redirect('/');
  const me = await meResponse.json();
  const role = me.data?.role;
  if (!['ADMIN', 'DIRECTOR', 'BRANCH_MANAGER'].includes(role)) redirect('/dashboard');
  const response = await fetch(`${base()}/api/v1/branches`, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' });
  if (!response.ok) return <main className="main"><h1 className="heading">Agences</h1><div className="notice">Impossible de charger les agences pour le moment.</div></main>;
  const branches = await response.json() as Branch[];
  return <div className="shell"><aside className="sidebar"><a className="brand" href="/dashboard">GEST<span>mFin360</span></a><div className="navlabel">ESPACE INSTITUTION</div><nav className="nav"><a href="/dashboard">Vue d’ensemble</a><a className="active" href="/dashboard/agences">Agences</a></nav><div className="sidefoot">Gestion des agences de votre institution</div></aside>
    <main className="main"><header className="top"><div><div className="eyebrow">ORGANISATION · AGENCES</div><h1 className="heading">Vos agences</h1><p className="sub">Gérez les points de service de votre institution.</p></div><a className="backlink" href="/dashboard">Retour au tableau de bord</a></header>
      {(role === 'ADMIN' || role === 'DIRECTOR') && <section className="section"><div className="sectionhead"><h2>Créer une agence</h2></div><div className="tablewrap formpanel"><BranchCreateForm/></div></section>}
      <section className="section"><div className="sectionhead"><div><h2>Agences enregistrées</h2><p className="sub">{branches.length} agence(s) dans votre périmètre d’accès.</p></div></div>
        <div className="branchgrid">{branches.map(branch => <article className="card branchcard" key={branch.id}><div className="branchhead"><span className="branchcode">{branch.code}</span><span className={branch.isActive ? 'livepill' : 'offpill'}>{branch.isActive ? 'Active' : 'Inactive'}</span></div><h3>{branch.name}</h3><p className="sub">{branch.address || 'Adresse non renseignée'}</p><div className="branchstats"><span><strong>{branch._count?.staffAssignments ?? branch._count?.users ?? 0}</strong> collaborateurs</span><span><strong>{branch._count?.clients ?? 0}</strong> clients</span><span><strong>{branch._count?.credits ?? 0}</strong> crédits</span></div><a className="backlink" href={`/dashboard/agences/${branch.id}`}>Ouvrir cette agence →</a></article>)}</div>
        {!branches.length && <div className="empty">Aucune agence n’est encore enregistrée.</div>}
      </section>
    </main></div>;
}
