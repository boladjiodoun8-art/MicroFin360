import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import ClientManagement from '../../ui/client-management';
const base=()=>process.env.API_INTERNAL_URL||process.env.NEXT_PUBLIC_API_URL||'http://localhost:4000';
const roleNames:Record<string,string>={ADMIN:'Administrateur institution',DIRECTOR:'Directeur général',BRANCH_MANAGER:'Chef d’agence',CREDIT_AGENT:'Chargé de crédit'};
export default async function ClientsPage(){
 const token=(await cookies()).get('mf360_session')?.value;if(!token)redirect('/');
 const headers={Authorization:`Bearer ${token}`};
 const meRes=await fetch(`${base()}/api/v1/auth/me`,{headers,cache:'no-store'});if(!meRes.ok)redirect('/');
 const me=await meRes.json();const account=me.data;const role=account?.role;
 if(!['ADMIN','DIRECTOR','BRANCH_MANAGER','CREDIT_AGENT'].includes(role))redirect('/dashboard');
 const response=await fetch(`${base()}/api/v1/clients?page=1&limit=100`,{headers,cache:'no-store'});
 const result=response.ok?await response.json():{data:[],meta:{total:0}};
 const agent=role==='CREDIT_AGENT';const manager=role==='BRANCH_MANAGER';
 const nav=agent?[['Mon espace','/dashboard'],['Ma journée','/dashboard/ma-journee'],['Mes clients','/dashboard/clients'],['Mes dossiers','/dashboard/credits']]:manager?[['Mon espace','/dashboard'],['Ma journée','/dashboard/ma-journee'],['Clients de mon agence','/dashboard/clients'],['Dossiers de crédit','/dashboard/credits'],['Mon personnel','/dashboard/personnel']]:[['Vue d’ensemble','/dashboard'],['Ma journée','/dashboard/ma-journee'],['Clients','/dashboard/clients'],['Dossiers de crédit','/dashboard/credits'],['Caisse & remboursements','/dashboard/caisse'],['Agences','/dashboard/agences'],['Personnel','/dashboard/personnel'],['Produits de crédit','/dashboard/produits']];
 return <div className="shell"><aside className="sidebar"><a className="brand" href="/dashboard">GEST<span>mFin360</span></a><div className="navlabel">VOTRE ESPACE DE TRAVAIL</div><nav className="nav">{nav.map(([label,href])=><a key={href} className={href==='/dashboard/clients'?'active':''} href={href}>{label}</a>)}</nav><div className="sidefoot">{account.tenant?.name||'Votre institution'}<br/>{roleNames[role]}</div></aside><main className="main"><header className="top"><div><div className="eyebrow">PORTEFEUILLE · CLIENTS</div><h1 className="heading">{agent?'Mes clients':manager?'Clients de mon agence':'Gestion des clients'}</h1><p className="sub">{agent?'Consultez les clients relevant de vos missions.':manager?'Suivez les clients de votre agence.':'Enregistrez, recherchez et suivez les clients de votre institution.'}</p></div><a className="backlink" href="/dashboard">Retour à mon espace</a></header>{!response.ok&&<div className="notice">Impossible de charger les clients. Vérifiez votre session et vos affectations.</div>}<section className="section"><div className="sectionhead"><div><h2>Répertoire clients</h2><p className="sub">Les données affichées respectent les droits de votre fonction.</p></div></div><div className="tablewrap clientpanel"><ClientManagement initialClients={result.data||[]} total={result.meta?.total||0}/></div></section></main></div>;
}
