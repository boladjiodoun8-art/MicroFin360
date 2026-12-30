import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import CreditManagement from '../../ui/credit-management';
const base=()=>process.env.API_INTERNAL_URL||process.env.NEXT_PUBLIC_API_URL||'http://localhost:4000';
async function get(path:string,token:string){try{const r=await fetch(`${base()}/api/v1/${path}`,{headers:{Authorization:`Bearer ${token}`},cache:'no-store'});return r.ok?await r.json():{data:[]}}catch{return{data:[]}}}
const labels:Record<string,string>={ADMIN:'Administrateur institution',DIRECTOR:'Directeur général',BRANCH_MANAGER:'Chef d’agence',CREDIT_AGENT:'Chargé de crédit'};
export default async function CreditsPage(){
 const token=(await cookies()).get('mf360_session')?.value;if(!token)redirect('/');
 const [me,credits,clients,products]=await Promise.all([get('auth/me',token),get('credits?limit=100',token),get('clients?limit=100',token),get('credit-products',token)]);
 const account=me.data;if(!account)redirect('/');const role=account.role;
 if(!['ADMIN','DIRECTOR','BRANCH_MANAGER','CREDIT_AGENT'].includes(role))redirect('/dashboard');
 const currency=account.tenant?.currency||'XOF';const agent=role==='CREDIT_AGENT';const manager=role==='BRANCH_MANAGER';
 const nav=agent?[['Mon espace','/dashboard'],['Ma journée','/dashboard/ma-journee'],['Mes clients','/dashboard/clients'],['Mes dossiers','/dashboard/credits']]:manager?[['Mon espace','/dashboard'],['Ma journée','/dashboard/ma-journee'],['Clients de mon agence','/dashboard/clients'],['Dossiers de crédit','/dashboard/credits'],['Mon personnel','/dashboard/personnel']]:[['Vue d’ensemble','/dashboard'],['Ma journée','/dashboard/ma-journee'],['Clients','/dashboard/clients'],['Dossiers de crédit','/dashboard/credits'],['Caisse & remboursements','/dashboard/caisse'],['Agences','/dashboard/agences'],['Personnel','/dashboard/personnel'],['Produits de crédit','/dashboard/produits']];
 return <div className="shell"><aside className="sidebar"><a className="brand" href="/dashboard">GEST<span>mFin360</span></a><div className="navlabel">VOTRE ESPACE DE TRAVAIL</div><nav className="nav">{nav.map(([label,href])=><a key={href} className={href==='/dashboard/credits'?'active':''} href={href}>{label}</a>)}</nav><div className="sidefoot">{account.tenant?.name||'Votre institution'}<br/>{labels[role]}</div></aside><main className="main"><header className="top"><div><div className="eyebrow">FINANCEMENT · PORTEFEUILLE</div><h1 className="heading">{agent?'Mes dossiers de crédit':manager?'Crédits de mon agence':'Dossiers de crédit'}</h1><p className="sub">Suivi des demandes, analyse et décisions selon vos autorisations.</p></div><a className="backlink" href="/dashboard">Retour à mon espace</a></header>{!credits.data&&<div className="notice">Les dossiers n’ont pas pu être chargés.</div>}<section className="section"><CreditManagement initial={credits.data||[]} clients={clients.data||[]} products={products.data||[]} currency={currency} role={role}/></section></main></div>;
}
