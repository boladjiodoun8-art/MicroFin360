import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';

const base = () => process.env.API_INTERNAL_URL || process.env.NEXT_PUBLIC_API_URL;
const allowed = ['submit', 'analyze', 'approve', 'refuse', 'cancel', 'disburse'];

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; action: string }> },
) {
  const token = (await cookies()).get('mf360_session')?.value;
  if (!token) {
    return NextResponse.json({ message: 'Session expirée. Reconnectez-vous.' }, { status: 401 });
  }

  const { id, action } = await params;
  if (!id || !allowed.includes(action)) {
    return NextResponse.json({ message: 'Action non autorisée.' }, { status: 400 });
  }

  const apiBase = base();
  if (!apiBase) {
    return NextResponse.json({ message: 'Le service de gestion des crédits n’est pas configuré.' }, { status: 503 });
  }

  const body = await request.json().catch(() => ({}));
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return NextResponse.json({ message: 'Les données transmises sont invalides.' }, { status: 400 });
  }

  try {
    const upstream = await fetch(
      `${apiBase}/api/v1/credits/${encodeURIComponent(id)}/${action}`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        cache: 'no-store',
      },
    );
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
