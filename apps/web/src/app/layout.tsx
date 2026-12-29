import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'GESTmFin360 — Gestion et pilotage des institutions de microfinance',
  description: 'GESTmFin360 : organisez vos institutions, agences, équipes et opérations financières depuis un espace sécurisé.',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="fr"><body>{children}</body></html>;
}