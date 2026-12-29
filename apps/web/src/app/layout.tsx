import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'MicroFin360 — Gestion de microfinance',
  description: 'La gestion complète de votre microfinance, au même endroit.',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="fr"><body>{children}</body></html>;
}