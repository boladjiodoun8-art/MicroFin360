import { NextRequest, NextResponse } from 'next/server';

export async function POST(request: NextRequest) {
  const base = process.env.API_INTERNAL_URL || process.env.NEXT_PUBLIC_API_URL;
  if (!base) return NextResponse.json({ message: 'Service d’activation momentanément indisponible.' }, { status: 503 });
  const body = await request.json().catch(() => null);
  if (!body || typeof body.token !== 'string' || typeof body.password !== 'string') {
    return NextResponse.json({ message: 'Lien ou mot de passe invalide.' }, { status: 400 });
  }
  try {
    const upstream = await fetch(`${base}/api/v1/auth/accept-invitation`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body), cache: 'no-store',
    });
    const result = await upstream.json().catch(() => ({}));
    if (!upstream.ok || !result?.data?.accessToken) {
      return NextResponse.json({ message: result?.message || 'Activation impossible.' }, { status: upstream.status || 400 });
    }
    const response = NextResponse.json({ success: true });
    response.cookies.set('mf360_session', result.data.accessToken, {
      httpOnly: true, secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax', path: '/', maxAge: 15 * 60,
    });
    return response;
  } catch {
    return NextResponse.json({ message: 'Le serveur est momentanément indisponible.' }, { status: 503 });
  }
}
