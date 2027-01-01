import type { Metadata } from 'next';
import './globals.css';
import OfflineSupport from './offline-support';

export const metadata: Metadata = {
  title: 'GESTmFin360 — Gestion et pilotage des institutions de microfinance',
  description: 'GESTmFin360 : organisez vos institutions, agences, équipes et opérations financières depuis un espace sécurisé.',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="fr"><body><OfflineSupport />{children}</body></html>;
}