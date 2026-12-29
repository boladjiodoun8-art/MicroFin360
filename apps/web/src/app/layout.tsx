import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'MicroFin360 — Plateforme de gestion de microfinance',
  description: 'MicroFin360 : pilotez votre institution, vos clients et vos crédits depuis un espace unique.',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="fr"><body>{children}</body></html>;
}