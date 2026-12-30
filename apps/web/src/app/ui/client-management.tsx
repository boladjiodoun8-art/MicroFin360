'use client';
import { FormEvent, useMemo, useState } from 'react';
type Branch={id:string;name:string;code:string};
type Agent={id:string;firstName:string;lastName:string;role:string;status:string;branchId?:string|null;branchAssignments?:{branch:{id:string}}[]};
type Client={id:string;clientNumber:string;firstName:string;lastName:string;phone?:string|null;email?:string|null;occupation?:string|null;status:string;createdAt:string;branchId?:string|null;assignedAgent?:{id:string;firstName:string;lastName:string}|null};
export default function ClientManagement({initialClients,total,agents=[],branches=[],role}:{initialClients:Client[];total:number;agents?:Agent[];branches?:Branch[];role:string}){
 const [items,setItems]=useState(initialClients);const [assignmentValues,setAssignmentValues]=useState<Record<string,string>>({});
 const [branchId,setBranchId]=useState(branches.length===1?branches[0].id:'');
 const [term,setTerm]=useState('');const [first,setFirst]=useState('');const [last,setLast]=useState('');const [phone,setPhone]=useState('');const [occupation,setOccupation]=useState('');
 const [busy,setBusy]=useState(false);const [notice,setNotice]=useState('');const [error,setError]=useState(false);
 const filtered=useMemo(()=>items.filter(c=>(c.firstName+' '+c.lastName+' '+c.clientNumber+' '+(c.phone||'')).toLowerCase().includes(term.toLowerCase())),[items,term]);
 async function assignAgent(client:Client){
  const assignedAgentId=assignmentValues[client.id]??client.assignedAgent?.id??'';setBusy(true);setNotice('');
  try{const r=await fetch('/api/clients/'+client.id+'/assignment',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({assignedAgentId:assignedAgentId||null})});const d=await r.json();if(!r.ok)throw new Error(Array.isArray(d.message)?d.message.join(' '):d.message||'Affectation impossible');
   const agent=agents.find(a=>a.id===assignedAgentId);setItems(v=>v.map(c=>c.id===client.id?{...c,assignedAgent:agent?{id:agent.id,firstName:agent.firstName,lastName:agent.lastName}:null}:c));setNotice('Affectation du client enregistrée.');setError(false);
  }catch(e){setError(true);setNotice(e instanceof Error?e.message:'Une erreur est survenue.')}finally{setBusy(false)}
 }
 async function submit(e:FormEvent){
  e.preventDefault();setBusy(true);setNotice('');setError(false);
  try{const r=await fetch('/api/clients',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({firstName:first,lastName:last,phone:phone||undefined,occupation:occupation||undefined,branchId:branchId||undefined})});const d=await r.json();if(!r.ok)throw new Error(Array.isArray(d.message)?d.message.join(' '):d.message||'Création impossible');
   const client=d.data as Client;setItems(v=>[client,...v]);setFirst('');setLast('');setPhone('');setOccupation('');setNotice('Client enregistré avec succès.');
  }catch(e){setError(true);setNotice(e instanceof Error?e.message:'Une erreur est survenue.')}finally{setBusy(false)}
 }
 const canAssign=['ADMIN','DIRECTOR','BRANCH_MANAGER'].includes(role);
 return <>
  <div className="clienttoolbar"><input aria-label="Rechercher un client" placeholder="Rechercher par nom, téléphone ou référence…" value={term} onChange={e=>setTerm(e.target.value)}/><span className="sub">{filtered.length} affiché(s) · {total} au total</span></div>
  {notice&&<p className={error?'error':'successmsg'} role="status">{notice}</p>}
  <div className="tablewrap"><table><thead><tr><th>Référence</th><th>Nom complet</th><th>Téléphone</th><th>Activité</th>{canAssign&&<th>Chargé affecté</th>}<th>Statut</th><th>Inscription</th></tr></thead><tbody>
   {filtered.map(c=><tr key={c.id}><td>{c.clientNumber}</td><td><strong>{c.firstName} {c.lastName}</strong></td><td>{c.phone||'—'}</td><td>{c.occupation||'—'}</td>
    {canAssign&&<td><div className="credit-assignment"><select aria-label={'Chargé affecté au client '+c.clientNumber} value={assignmentValues[c.id]??c.assignedAgent?.id??''} onChange={e=>setAssignmentValues(v=>({...v,[c.id]:e.target.value}))}><option value="">Non affecté</option>{agents.filter(a=>a.status==='ACTIVE'&&a.role==='CREDIT_AGENT'&&(a.branchId===c.branchId||a.branchAssignments?.some(x=>x.branch.id===c.branchId))).map(a=><option key={a.id} value={a.id}>{a.firstName} {a.lastName}</option>)}</select><button className="actionbtn" disabled={busy} onClick={()=>assignAgent(c)}>Enregistrer</button></div></td>}
    <td><span className="livepill">{c.status==='ACTIVE'?'Actif':c.status}</span></td><td>{new Date(c.createdAt).toLocaleDateString('fr-FR')}</td></tr>)}
  </tbody></table>{!filtered.length&&<div className="empty">Aucun client correspondant. Modifiez votre recherche ou ajoutez un client.</div>}</div>
  <section className="staffcreate"><h2>Enregistrer un nouveau client</h2><p className="sub">Les informations de base pourront être complétées dans son dossier.</p><form onSubmit={submit}><div className="formgrid">
   {canAssign&&<div className="field"><label>Agence de rattachement</label><select required={branches.length>0} value={branchId} onChange={e=>setBranchId(e.target.value)}><option value="">Sélectionner une agence</option>{branches.map(b=><option key={b.id} value={b.id}>{b.code} — {b.name}</option>)}</select></div>}
   <div className="field"><label>Prénom</label><input required minLength={1} value={first} onChange={e=>setFirst(e.target.value)}/></div>
   <div className="field"><label>Nom</label><input required minLength={1} value={last} onChange={e=>setLast(e.target.value)}/></div>
   <div className="field"><label>Téléphone</label><input value={phone} onChange={e=>setPhone(e.target.value)} placeholder="+229…"/></div>
   <div className="field"><label>Activité</label><input value={occupation} onChange={e=>setOccupation(e.target.value)} placeholder="Commerce, artisanat…"/></div>
  </div>{notice&&<p className={error?'error':'successmsg'}>{notice}</p>}<button className="primary compact" disabled={busy}>{busy?'Enregistrement…':'Enregistrer le client'}</button></form></section>
 </>;
}
