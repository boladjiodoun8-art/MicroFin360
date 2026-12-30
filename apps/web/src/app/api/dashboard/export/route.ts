import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';

const base = () => process.env.API_INTERNAL_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
const xml = (value: unknown) => String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');

export async function GET() {
  const token = (await cookies()).get('mf360_session')?.value;
  if (!token) return NextResponse.json({ message: 'Session expirée.' }, { status: 401 });
  try {
    const upstream = await fetch(`${base()}/api/v1/dashboard/export`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
    });
    if (!upstream.ok) {
      const error = await upstream.json().catch(() => ({ message: 'Export indisponible.' }));
      return NextResponse.json(error, { status: upstream.status });
    }
    const data = await upstream.json();
    const rows: [string, unknown][] = [
      ['Indicateur', 'Valeur'],
      ['Clients actifs', data.activeClients],
      ['Crédits actifs', data.activeCredits],
      ['Crédits en retard', data.overdueCredits],
      ['Portefeuille restant dû', data.outstandingPortfolio],
      ['Remboursements du jour', data.repaymentsToday],
      ['Nombre de remboursements du jour', data.repaymentTransactionsToday],
      ['Généré le', data.generatedAt],
    ];
    const worksheet = rows.map((row, index) => `<Row><Cell><Data ss:Type="String">${xml(row[0])}</Data></Cell><Cell><Data ss:Type="${index === 0 || index === 7 ? 'String' : 'Number'}">${xml(row[1])}</Data></Cell></Row>`).join('');
    const document = `<?xml version="1.0" encoding="UTF-8"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Worksheet ss:Name="Tableau de bord"><Table>${worksheet}</Table></Worksheet></Workbook>`;
    return new NextResponse(document, {
      headers: {
        'Content-Type': 'application/vnd.ms-excel; charset=utf-8',
        'Content-Disposition': 'attachment; filename="GESTmFin360-tableau-de-bord.xls"',
        'Cache-Control': 'private, no-store',
      },
    });
  } catch {
    return NextResponse.json({ message: 'Service momentanément indisponible.' }, { status: 503 });
  }
}
