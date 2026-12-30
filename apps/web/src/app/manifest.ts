import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'GESTmFin360',
    short_name: 'GESTmFin360',
    description: 'Gestion et pilotage des institutions de microfinance',
    start_url: '/dashboard',
    scope: '/',
    display: 'standalone',
    background_color: '#F3F6FA',
    theme_color: '#102B46',
    lang: 'fr',
    orientation: 'any',
  };
}
