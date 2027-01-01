import { cookies } from 'next/headers';
import { redirect, notFound } from 'next/navigation';
import StaffManagement from '../../../ui/staff-management';
type Branch={id:string;code:string;name:string;address?:string|null;isActive:boolean;_count?:{users:number;staffAssignments:number;clients:number;credits:number}};
type Staff={id:string;email:string;firstName:string;lastName:string;role:string;status:string;branchId?:string|null;branch?:{id:string;code:string;name:string}|null;branchAssignments?:{isPrimary:boolean;branch:{id:string;code:string;name:string}}[]};
const base=()=>process.env.API_INTERNAL_URL||process.env.NEXT_PUBLIC_API_URL||'http://localhost:4000';
export default async function AgencyDetail({params}:{params:Promise<{id:string}>}) {
 const {id}=await params;const token=(await cookies()).get('mf360_session')?.value;if(!token)redirect('/');
 const headers={Authorization:`Bearer ${token}`};
 const [meRes,branchRes,usersRes,branchesRes]=await Promise.all([
  fetch(`${base()}/api/v1/auth/me`,{headers,cache:'no-store'}),
  fetch(`${base()}/api/v1/branches/${id}`,{headers,cache:'no-store'}),
  fetch(`${base()}/api/v1/users`,{headers,cache:'no-store'}),
  fetch(`${base()}/api/v1/branches`,{headers,cache:'no-store'})
 ]);
 if(!meRes.ok)redirect('/');if(!branchRes.ok)notFound();
 const me=await meRes.json();const role=me.data?.role;if(!['ADMIN','DIRECTOR','BRANCH_MANAGER'].includes(role))redirect('/dashboard');const branch=await branchRes.json() as Branch;
 const users=usersRes.ok?await usersRes.json() as Staff[]:[];const branches=branchesRes.ok?await branchesRes.json() as Branch[]:[];
 const staff=users.filter(u=>u.branchId===id||u.branchAssignments?.some(a=>a.branch.id===id));
 const canManage=['ADMIN','DIRECTOR','BRANCH_MANAGER'].includes(role);
 const allowedRoles=role==='BRANCH_MANAGER'?['CREDIT_AGENT','CASHIER','TONTINIER']:['BRANCH_MANAGER','CREDIT_AGENT','CASHIER','TONTINIER'];
 return <div className="shell"><aside className="sidebar"><a className="brand" href="/dashboard">GEST<span>mFin360</span></a><div className="navlabel">ESPACE INSTITUTION</div><nav className="nav"><a href="/dashboard">Vue d’ensemble</a><a className="active" href="/dashboard/agences">Agences</a><a href="/dashboard/personnel">Personnel</a></nav><div className="sidefoot">Fiche et équipe de l’agence</div></aside>
 <main className="main"><header className="top"><div><div className="eyebrow">ORGANISATION · FICHE AGENCE</div><h1 className="heading">{branch.name}</h1><p className="sub">{branch.code} · {branch.address||'Adresse non renseignée'}</p></div><a className="backlink" href="/dashboard/agences">← Toutes les agences</a></header>
 <section className="cards"><article className="card"><div className="cardlabel">Personnel</div><div className="value">{staff.length}</div><div className="hint">Comptes rattachés à cette agence</div></article><article className="card"><div className="cardlabel">Clients</div><div className="value">{branch._count?.clients??0}</div><div className="hint">Clients enregistrés</div></article><article className="card"><div className="cardlabel">Dossiers de crédit</div><div className="value">{branch._count?.credits??0}</div><div className="hint">Dossiers de l’agence</div></article><article className="card"><div className="cardlabel">État</div><div className="value">{branch.isActive?'Active':'Inactive'}</div><div className="hint">Statut de l’agence</div></article></section>
 <section className="section"><div className="sectionhead"><div><h2>Équipe de l’agence</h2><p className="sub">Consultez les collaborateurs et créez les accès de l’équipe.</p></div></div><div className="tablewrap staffpanel"><StaffManagement initialStaff={staff} branches={[branch]} canManage={canManage} allowedRoles={allowedRoles} fixedBranchId={id}/></div></section>
 {!usersRes.ok&&<div className="notice">La liste du personnel est momentanément indisponible.</div>}
 </main></div>;
}
