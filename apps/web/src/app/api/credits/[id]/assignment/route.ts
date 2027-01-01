import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';
const base=()=>process.env.API_INTERNAL_URL||process.env.NEXT_PUBLIC_API_URL||'';
export async function PATCH(request:NextRequest,context:{params:Promise<{id:string}>}){
 const token=(await cookies()).get('mf360_session')?.value;if(!token)return NextResponse.json({message:'Session expirée. Reconnectez-vous.'},{status:401});
 const {id}=await context.params;const body=await request.json().catch(()=>null);if(!body||!(body.assignedAgentId===null||typeof body.assignedAgentId==='string'))return NextResponse.json({message:'Affectation invalide.'},{status:400});
 try{const upstream=await fetch(`${base()}/api/v1/credits/${encodeURIComponent(id)}/assignment`,{method:'PATCH',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},body:JSON.stringify(body),cache:'no-store'});const data=await upstream.json().catch(()=>({message:'Réponse inexploitable.'}));return NextResponse.json(data,{status:upstream.status})}catch{return NextResponse.json({message:'Service momentanément indisponible.'},{status:503})}
}
