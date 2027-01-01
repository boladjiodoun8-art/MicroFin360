import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import LoginForm from './ui/login-form';

export default async function Home() {
  const token = (await cookies()).get('mf360_session')?.value;
  if (token) {
    const base = process.env.API_INTERNAL_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
    let identity: any = null;
    try {
      const response = await fetch(`${base}/api/v1/auth/me`, {
        headers: { Authorization: `Bearer ${token}` }, cache: 'no-store',
      });
      if (response.ok) identity = await response.json();
    } catch {}
    if (identity?.data) redirect(identity.data.role === 'SUPER_ADMIN' ? '/platform' : '/dashboard');
  }
  return <LoginForm />;
}
