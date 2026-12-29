import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const token = (await cookies()).get('mf360_session')?.value;
  if (!token) return NextResponse.json({ message: 'Session expirée. Reconnectez-vous.' }, { status: 401 });
  const { id } = await context.params;
  if (!id || !/^[a-f0-9-]{36}$/i.test(id)) return NextResponse.json({ message: 'Référence de crédit invalide.' }, { status: 400 });
  const apiBase = process.env.API_INTERNAL_URL || process.env.NEXT_PUBLIC_API_URL;
  if (!apiBase) return NextResponse.json({ message: 'Service de remboursement non configuré.' }, { status: 503 });
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) return NextResponse.json({ message: 'Données de remboursement invalides.' }, { status: 400 });
  const idempotencyKey = request.headers.get('idempotency-key');
  if (!idempotencyKey || idempotencyKey.length < 16 || idempotencyKey.length > 120) return NextResponse.json({ message: 'Clé de sécurité manquante.' }, { status: 400 });
  try {
    const upstream = await fetch(`${apiBase}/api/v1/credits/${encodeURIComponent(id)}/payments`, {
      method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', 'Idempotency-Key': idempotencyKey },
      body: JSON.stringify(body), cache: 'no-store',
    });
    const data = await upstream.json().catch(() => ({ message: 'Réponse du service de remboursement inexploitable.' }));
    return NextResponse.json(data, { status: upstream.status });
  } catch {
    return NextResponse.json({ message: 'Le service de remboursement est momentanément indisponible.' }, { status: 503 });
  }
}
