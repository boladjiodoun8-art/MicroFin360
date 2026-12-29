import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import LoginForm from './ui/login-form';

export default async function Home() {
  const token = (await cookies()).get('mf360_session')?.value;
  if (token) {
    const base = process.env.API_INTERNAL_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
    let authenticated = false;
    try {
      const response = await fetch(`${base}/api/v1/auth/me`, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' });
      authenticated = response.ok;
    } catch {}
    if (authenticated) {\n      try {\n        const identity = await response.json();\n        redirect(identity.data?.role === 'SUPER_ADMIN' ? '/platform' : '/dashboard');\n      } catch (error) {\n        if (error instanceof Error && error.message === 'NEXT_REDIRECT') throw error;\n      }\n    }
  }
  return <LoginForm />;
}