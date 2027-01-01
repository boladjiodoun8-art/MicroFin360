import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';

const base = () => process.env.API_INTERNAL_URL || process.env.NEXT_PUBLIC_API_URL;

export async function POST(request: NextRequest) {
  const token = (await cookies()).get('mf360_session')?.value;
  if (!token) {
    return NextResponse.json({ message: 'Session expirée. Reconnectez-vous.' }, { status: 401 });
  }

  const apiBase = base();
  if (!apiBase) {
    return NextResponse.json({ message: 'Le service de gestion des crédits n’est pas configuré.' }, { status: 503 });
  }

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return NextResponse.json({ message: 'Les données du dossier sont invalides.' }, { status: 400 });
  }

  try {
    const upstream = await fetch(`${apiBase}/api/v1/credits`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      cache: 'no-store',
    });
    const data = await upstream.json().catch(() => ({
      message: 'Le service de crédit a retourné une réponse inexploitable.',
    }));
    return NextResponse.json(data, { status: upstream.status });
  } catch {
    return NextResponse.json(
      { message: 'Le service de gestion des crédits est momentanément indisponible.' },
      { status: 503 },
    );
  }
}
