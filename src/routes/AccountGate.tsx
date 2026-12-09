import { useEffect, useState, type ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { apiRequest, ApiError } from '@/apis/client';
import AccountCheckScreen from '@/components/login/AccountCheckScreen';
import { auth, demoLogin } from '@/services/auth';

export default function AccountGate({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const [user, setUser] = useState<string | null | undefined>(undefined);
  const [attempt, retry] = useState(0);
  const [result, setResult] = useState<{ key: string; completed?: boolean; error?: string }>();
  const entry = ['/', '/login', '/splash', '/auth/callback'].includes(pathname);
  const phase = entry ? 'entry' : pathname === '/onboarding' ? 'onboarding' : 'app';
  const key = JSON.stringify([user, phase, attempt]);
  useEffect(() => {
    if (!auth) return;
    const { data } = auth.onAuthStateChange((_event, session) => setUser(session?.user.id ?? null));
    return () => data.subscription.unsubscribe();
  }, []);
  useEffect(() => {
    if (!user) return;
    let active = true;
    apiRequest<{ id: string; onboarding_completed: boolean }>('/me')
      .then((profile) => {
        if (profile.id !== user || typeof profile.onboarding_completed !== 'boolean')
          throw Error('프로필을 확인할 수 없습니다.');
        if (active) setResult({ key, completed: profile.onboarding_completed });
      })
      .catch((e: Error) => {
        if (!active) return;
        if (e instanceof ApiError && e.status === 401) {
          void auth?.signOut({ scope: 'local' });
        }
        setResult({ key, error: e.message });
      });
    return () => {
      active = false;
    };
  }, [key, user]);
  if (demoLogin) return children;
  if (pathname === '/auth/callback' && user === null)
    return <Navigate replace to="/login?oauth=incomplete" />;
  if (!auth || user === null)
    return ['/login', '/', '/splash'].includes(pathname) ? (
      children
    ) : (
      <Navigate replace to="/login" />
    );
  if (!user || result?.key !== key) return <AccountCheckScreen />;
  if (result.error)
    return (
      <div role="alert">
        {result.error} <button onClick={() => retry(attempt + 1)}>다시 시도</button>{' '}
        <button onClick={() => auth?.signOut({ scope: 'local' })}>로그아웃</button>
      </div>
    );
  if (!result.completed && pathname !== '/onboarding') return <Navigate replace to="/onboarding" />;
  if (
    result.completed &&
    ['/', '/login', '/splash', '/auth/callback', '/onboarding'].includes(pathname)
  )
    return <Navigate replace to="/home" />;
  return children;
}
