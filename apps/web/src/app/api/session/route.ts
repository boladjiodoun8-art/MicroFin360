import { NextRequest, NextResponse } from 'next/server';

export async function POST(request: NextRequest) {
  const base = process.env.API_INTERNAL_URL || process.env.NEXT_PUBLIC_API_URL;
  if (!base) return NextResponse.json({ code: 'PLATFORM_NOT_CONFIGURED', message: 'L’espace MicroFin360 n’est pas encore activé. La configuration du service de connexion est en cours.' }, { status: 503 });
  const body = await request.json().catch(() => null);
  if (!body || typeof body.email !== 'string' || typeof body.password !== 'string') {
    return NextResponse.json({ message: 'Identifiants invalides.' }, { status: 400 });
  }
  try {
    const upstream = await fetch(`${base}/api/v1/auth/login`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: body.email, password: body.password }), cache: 'no-store',
    });
    const result = await upstream.json().catch(() => ({}));
    if (!upstream.ok || !result?.data?.accessToken) {
      return NextResponse.json({ message: result?.message || 'E-mail ou mot de passe incorrect.' }, { status: upstream.status || 401 });
    }
    const response = NextResponse.json({ success: true, role: result.data.user?.role });
    response.cookies.set('mf360_session', result.data.accessToken, {
      httpOnly: true, secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax', path: '/', maxAge: 15 * 60,
    });
    return response;
  } catch {
    return NextResponse.json({ message: 'Le serveur de connexion est momentanément indisponible.' }, { status: 503 });
  }
}