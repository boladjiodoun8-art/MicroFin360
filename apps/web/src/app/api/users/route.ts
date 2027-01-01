import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
const apiBase = () => process.env.API_INTERNAL_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
async function proxy(request: NextRequest, method: 'GET' | 'POST') {
  const token = (await cookies()).get('mf360_session')?.value;
  if (!token) return NextResponse.json({ message: 'Session expirée. Veuillez vous reconnecter.' }, { status: 401 });
  try {
    const body = method === 'POST' ? await request.json() : undefined;
    const response = await fetch(`${apiBase()}/api/v1/users`, { method, headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}), cache: 'no-store' });
    const data = await response.json().catch(() => ({}));
    return NextResponse.json(data, { status: response.status });
  } catch { return NextResponse.json({ message: 'Service momentanément indisponible.' }, { status: 503 }); }
}
export async function GET(request: NextRequest) { return proxy(request, 'GET'); }
export async function POST(request: NextRequest) { return proxy(request, 'POST'); }
