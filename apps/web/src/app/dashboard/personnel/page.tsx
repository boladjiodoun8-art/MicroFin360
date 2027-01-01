import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import StaffManagement from '../../ui/staff-management';
const base=()=>process.env.API_INTERNAL_URL||process.env.NEXT_PUBLIC_API_URL||'http://localhost:4000';
export default async function StaffPage(){
 const token=(await cookies()).get('mf360_session')?.value;if(!token)redirect('/');
 const headers={Authorization:`Bearer ${token}`};
 const [meRes,usersRes,branchesRes]=await Promise.all([fetch(`${base()}/api/v1/auth/me`,{headers,cache:'no-store'}),fetch(`${base()}/api/v1/users`,{headers,cache:'no-store'}),fetch(`${base()}/api/v1/branches`,{headers,cache:'no-store'})]);
 if(!meRes.ok)redirect('/');const me=await meRes.json();const role=me.data?.role;const fixedBranchId=role==='BRANCH_MANAGER'?(me.data?.branchId||me.data?.branchAssignments?.find((a:any)=>a.isPrimary)?.branch?.id||me.data?.branchAssignments?.[0]?.branch?.id):undefined;
 const canManage=['ADMIN','DIRECTOR','BRANCH_MANAGER'].includes(role);
 if(!canManage)return <main className="main"><h1 className="heading">Accès réservé</h1><p className="sub">La gestion du personnel est réservée aux responsables autorisés.</p><a className="backlink" href="/dashboard">Retour au tableau de bord</a></main>;
 const users=usersRes.ok?await usersRes.json():[];const branches=branchesRes.ok?await branchesRes.json():[];
 const allowedRoles=role==='BRANCH_MANAGER'?['CREDIT_AGENT','CASHIER','TONTINIER']:['ADMIN','DIRECTOR','BRANCH_MANAGER','CREDIT_AGENT','CASHIER','TONTINIER'];
 return <div className="shell"><aside className="sidebar"><a className="brand" href="/dashboard">GEST<span>mFin360</span></a><div className="navlabel">ESPACE INSTITUTION</div><nav className="nav"><a href="/dashboard">Vue d’ensemble</a><a href="/dashboard/agences">Agences</a><a className="active" href="/dashboard/personnel">Personnel</a></nav><div className="sidefoot">Accès et affectations des collaborateurs</div></aside><main className="main"><header className="top"><div><div className="eyebrow">ORGANISATION · ÉQUIPE</div><h1 className="heading">Personnel</h1><p className="sub">Les utilisateurs et leurs responsabilités dans votre périmètre.</p></div><a className="backlink" href="/dashboard">Retour au tableau de bord</a></header>
 {!usersRes.ok&&<div className="notice">La liste du personnel n’a pas pu être chargée. Vérifiez vos droits d’administration.</div>}
 <section className="section"><div className="sectionhead"><div><h2>Collaborateurs</h2><p className="sub">{users.length} compte(s) enregistré(s).</p></div></div><div className="tablewrap staffpanel"><StaffManagement initialStaff={users} branches={branches} canManage={canManage} allowedRoles={allowedRoles} fixedBranchId={fixedBranchId}/></div></section></main></div>;
}
