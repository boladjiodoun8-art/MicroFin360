import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';

const base = () => process.env.API_INTERNAL_URL || process.env.NEXT_PUBLIC_API_URL;
const allowed = (parts: string[], method: string) => {
  const path = parts.join('/');
  if (method === 'GET') return path === 'cash/sessions/current';
  if (method !== 'POST') return false;
  return path === 'cash/sessions' || path === 'cash/movements' || /^cash\/sessions\/[a-f0-9-]+\/close$/i.test(path);
};

async function proxy(request: NextRequest, parts: string[], method: 'GET' | 'POST') {
  const token = (await cookies()).get('mf360_session')?.value;
  if (!token) return NextResponse.json({ message: 'Session expirée. Reconnectez-vous.' }, { status: 401 });
  if (!allowed(parts, method)) return NextResponse.json({ message: 'Action non autorisée.' }, { status: 404 });
  const apiBase = base();
  if (!apiBase) return NextResponse.json({ message: 'Service de caisse non configuré.' }, { status: 503 });
  try {
    const body = method === 'POST' ? await request.json().catch(() => null) : undefined;
    if (method === 'POST' && (!body || typeof body !== 'object' || Array.isArray(body))) return NextResponse.json({ message: 'Données invalides.' }, { status: 400 });
    const upstream = await fetch(`${apiBase}/api/v1/${parts.map(encodeURIComponent).join('/')}`, {
      method, headers: { Authorization: `Bearer ${token}`, ...(method === 'POST' ? { 'Content-Type': 'application/json' } : {}) },
      ...(method === 'POST' ? { body: JSON.stringify(body) } : {}), cache: 'no-store',
    });
    const data = await upstream.json().catch(() => ({ message: 'Réponse du service de caisse inexploitable.' }));
    return NextResponse.json(data, { status: upstream.status });
  } catch {
    return NextResponse.json({ message: 'Le service de caisse est momentanément indisponible.' }, { status: 503 });
  }
}
export async function GET(request: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  const { path } = await context.params;
  return proxy(request, path, 'GET');
}
export async function POST(request: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  const { path } = await context.params;
  return proxy(request, path, 'POST');
}
