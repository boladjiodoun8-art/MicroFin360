import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';

export async function POST(request: NextRequest) {
  const token = (await cookies()).get('mf360_session')?.value;
  if (!token) return NextResponse.json({ message: 'Session expirée. Veuillez vous reconnecter.' }, { status: 401 });
  const base = process.env.API_INTERNAL_URL || process.env.NEXT_PUBLIC_API_URL;
  if (!base) return NextResponse.json({ message: 'Service indisponible.' }, { status: 503 });
  const body = await request.json().catch(() => null);
  if (!body || typeof body.code !== 'string' || typeof body.name !== 'string') return NextResponse.json({ message: 'Code et nom de l’agence obligatoires.' }, { status: 400 });
  try {
    const upstream = await fetch(`${base}/api/v1/branches`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' });
    const result = await upstream.json().catch(() => ({}));
    return NextResponse.json(result, { status: upstream.status });
  } catch {
    return NextResponse.json({ message: 'Le serveur est momentanément indisponible.' }, { status: 503 });
  }
}
