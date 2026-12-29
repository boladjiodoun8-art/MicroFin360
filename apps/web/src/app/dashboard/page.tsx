import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import LogoutButton from '../ui/logout-button';

type Account = {
  firstName: string; lastName: string; email: string; role: string;
  tenant?: { name: string; currency: string };
  branch?: { id: string; name: string; code: string } | null;
  branchAssignments?: { isPrimary: boolean; branch: { id: string; name: string; code: string } }[];
};
type Credit = { id: string; creditNumber: string; status: string; principalAmount: string | number; client?: { firstName: string; lastName: string }; createdAt: string };
type Summary = { activeClients: number; activeCredits: number; overdueCredits: number; outstandingPortfolio: number; repaymentsToday: number; repaymentTransactionsToday: number };
const base = () => process.env.API_INTERNAL_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
async function api(path: string, token: string) {
  return fetch(`${base()}/api/v1/${path}`, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' });
}
const roles: Record<string, string> = { ADMIN: 'Administrateur', DIRECTOR: 'Direction', BRANCH_MANAGER: 'Responsable d’agence', CREDIT_AGENT: 'Agent de crédit', CASHIER: 'Caissier', TONTINIER: 'Tontinier' };
const statuses: Record<string, string> = { DRAFT: 'Brouillon', REQUESTED: 'Soumis', UNDER_ANALYSIS: 'En analyse', APPROVED: 'Approuvé', REFUSED: 'Refusé', DISBURSED: 'Décaissé', ACTIVE: 'Actif', OVERDUE: 'En retard', COMPLETED: 'Clôturé', CANCELLED: 'Annulé', DEFAULTED: 'Défaut' };

export default async function Dashboard() {
  const token = (await cookies()).get('mf360_session')?.value;
  if (!token) redirect('/');
  const meResponse = await api('auth/me', token);
  if (!meResponse.ok) redirect('/');
  const me = await meResponse.json();
  const account = me.data as Account;
  const [clientsResponse, creditsResponse, summaryResponse] = await Promise.all([
    api('clients?limit=1', token), api('credits?limit=5', token), api('dashboard/summary', token),
  ]);
  const clients = clientsResponse.ok ? await clientsResponse.json() : { meta: { total: 0 } };
  const credits = creditsResponse.ok ? await creditsResponse.json() : { data: [] };
  const summary: Summary = summaryResponse.ok ? await summaryResponse.json() : {
    activeClients: 0, activeCredits: 0, overdueCredits: 0, outstandingPortfolio: 0, repaymentsToday: 0, repaymentTransactionsToday: 0,
  };
  const currency = account.tenant?.currency || 'XOF';
  const money = (value: string | number) => new Intl.NumberFormat('fr-FR', { style: 'currency', currency, maximumFractionDigits: 0 }).format(Number(value) || 0);
  const branchNames = account.branchAssignments?.map(a => a.branch.name) ?? [];
  const workspace = account.role === 'ADMIN' || account.role === 'DIRECTOR' ? 'Toutes les agences' : (branchNames.join(', ') || account.branch?.name || 'Aucune agence affectée');
  return <div className="shell">
    <aside className="sidebar">
      <div className="brand">GEST<span>mFin360</span></div>
      <div className="navlabel">ESPACE INSTITUTION</div>
      <nav className="nav"><a className="active" href="/dashboard">Vue d’ensemble</a><a href="/dashboard/ma-journee">Ma journée</a><a href="/dashboard/clients">Clients</a><a href="/dashboard/credits">Dossiers de crédit</a><a href="/dashboard/caisse">Caisse & remboursements</a><a href="/dashboard/agences">Agences</a>{account.role === 'ADMIN' && <a href="/dashboard/personnel">Personnel</a>}{['ADMIN','DIRECTOR'].includes(account.role) && <a href="/dashboard/produits">Produits de crédit</a>}</nav>
      <div className="sidefoot">{account.tenant?.name || 'Votre institution'}<br/>Gestion sécurisée · GESTmFin360</div>
    </aside>
    <main className="main">
      <header className="top">
        <div><div className="eyebrow">TABLEAU DE BORD · {account.tenant?.name || 'INSTITUTION'}</div><h1 className="heading">Bonjour, {account.firstName}.</h1><p className="sub">Votre activité en un coup d’œil.</p></div>
        <div className="accounttools"><div className="userpill"><strong>{roles[account.role] || account.role}</strong><span>{workspace}</span></div><LogoutButton/></div>
      </header>
      {!summaryResponse.ok && <div className="notice">Les indicateurs opérationnels sont momentanément indisponibles. Les autres données restent consultables.</div>}
      <section className="cards">
        <article className="card"><div className="cardlabel">Clients actifs</div><div className="value">{new Intl.NumberFormat('fr-FR').format(summary.activeClients)}</div><div className="hint">Clients dans votre périmètre d’accès</div></article>
        <article className="card"><div className="cardlabel">Crédits en cours</div><div className="value">{new Intl.NumberFormat('fr-FR').format(summary.activeCredits)}</div><div className="hint">Crédits décaissés et actifs</div></article>
        <article className="card"><div className="cardlabel">Encours du portefeuille</div><div className="value value-money">{money(summary.outstandingPortfolio)}</div><div className="hint">Solde restant à recouvrer</div></article>
        <article className="card"><div className="cardlabel">Remboursements du jour</div><div className="value value-money">{money(summary.repaymentsToday)}</div><div className="hint">{summary.repaymentTransactionsToday} opération(s) confirmée(s)</div></article>
      </section>
      <section className="section">
        <div className="sectionhead"><div><h2>Suivi du portefeuille</h2><p className="sub">Situation actuelle de votre périmètre.</p></div><div className="riskpill">{summary.overdueCredits} crédit(s) en retard</div></div>
        <div className="tablewrap"><table><thead><tr><th>Indicateur</th><th>Valeur</th><th>Lecture</th></tr></thead><tbody>
          <tr><td>Clients actifs</td><td>{summary.activeClients}</td><td>Comptes clients actifs</td></tr>
          <tr><td>Crédits en cours</td><td>{summary.activeCredits}</td><td>Crédits décaissés ou actifs</td></tr>
          <tr><td>Crédits en retard</td><td>{summary.overdueCredits}</td><td>À suivre en priorité</td></tr>
          <tr><td>Encours restant</td><td>{money(summary.outstandingPortfolio)}</td><td>Solde total à recouvrer</td></tr>
        </tbody></table></div>
      </section>
      <section className="section">
        <div className="sectionhead"><div><h2>Dossiers de crédit récents</h2><p className="sub">Les dernières demandes enregistrées dans votre espace.</p></div></div>
        <div className="tablewrap">{credits.data?.length ? <table><thead><tr><th>Référence</th><th>Client</th><th>Montant</th><th>Statut</th><th>Date</th></tr></thead><tbody>{(credits.data as Credit[]).map(c => <tr key={c.id}><td>{c.creditNumber}</td><td>{c.client ? `${c.client.firstName} ${c.client.lastName}` : '—'}</td><td>{money(c.principalAmount)}</td><td><span className="status">{statuses[c.status] || c.status}</span></td><td>{new Date(c.createdAt).toLocaleDateString('fr-FR')}</td></tr>)}</tbody></table> : <div className="empty">Aucun dossier de crédit à afficher pour le moment.</div>}</div>
      </section>
    </main>
  </div>;
}
