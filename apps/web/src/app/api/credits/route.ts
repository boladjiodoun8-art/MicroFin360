import {cookies} from 'next/headers';
import {NextRequest,NextResponse} from 'next/server';
const base=()=>process.env.API_INTERNAL_URL||process.env.NEXT_PUBLIC_API_URL||'http://localhost:4000';
export async function POST(request:NextRequest){const token=(await cookies()).get('mf360_session')?.value;if(!token)return NextResponse.json({message:'Session expirée. Reconnectez-vous.'},{status:401});const body=await request.json();const response=await fetch(`${base()}/api/v1/credits`,{method:'POST',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},body:JSON.stringify(body),cache:'no-store'});const data=await response.json();return NextResponse.json(data,{status:response.status});}
