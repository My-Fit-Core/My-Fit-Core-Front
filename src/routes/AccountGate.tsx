import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { apiRequest, ApiError } from '@/apis/client';
import MyProfileProvider from './MyProfileProvider';
import type { AccountProfile } from '@/apis/profile';
import AccountCheckScreen from '@/components/login/AccountCheckScreen';
import { auth, demoLogin } from '@/services/auth';
import { RefreshAccountProfileContext } from './AccountProfileContext';

export default function AccountGate({ children }: { children: ReactNode }) {
  const { pathname, search } = useLocation();
  const [user, setUser] = useState<string | null | undefined>(undefined);
  const [reauthRequired, setReauthRequired] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{
    key: string;
    profile?: AccountProfile;
    signal?: AbortSignal;
    error?: string;
  }>();
  const refreshProfile = useCallback(() => setAttempt((current) => current + 1), []);
  const key = JSON.stringify([user, attempt]);

  useEffect(() => {
    if (!auth) return;
    const { data } = auth.onAuthStateChange((event, session) => {
      setUser(session?.user.id ?? null);
      if (!session) setResult(undefined);
      if (event === 'SIGNED_IN' && session) setReauthRequired(false);
    });
    return () => data.subscription.unsubscribe();
  }, []);
  useEffect(() => {
    if (!user) return;
    const controller = new AbortController();
    apiRequest<AccountProfile>('/me', { userId: user, signal: controller.signal })
      .then((profile) => {
        if (profile.id !== user || typeof profile.onboarding_completed !== 'boolean')
          throw Error('프로필을 확인할 수 없습니다.');
        if (!controller.signal.aborted) setResult({ key, profile, signal: controller.signal });
      })
      .catch((e: Error) => {
        if (controller.signal.aborted) return;
        if (e instanceof ApiError && e.status === 401) {
          setReauthRequired(true);
          setResult({ key, error: '로그인 정보를 확인하지 못했어요. 다시 로그인해 주세요.' });
          void auth?.signOut({ scope: 'local' });
          return;
        }
        setResult({ key, error: e.message });
      });
    return () => {
      controller.abort();
    };
  }, [key, user]);
  if (demoLogin) return children;
  if (
    user === null &&
    reauthRequired &&
    (pathname !== '/login' || new URLSearchParams(search).get('oauth') !== 'reauth')
  ) {
    return <Navigate replace to="/login?oauth=reauth" />;
  }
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
        {result.error} <button onClick={refreshProfile}>다시 시도</button>{' '}
        <button onClick={() => auth?.signOut({ scope: 'local' })}>로그아웃</button>
      </div>
    );
  if (!result.profile || !result.signal) return <AccountCheckScreen />;
  if (!result.profile.onboarding_completed && pathname !== '/onboarding')
    return <Navigate replace to="/onboarding" />;
  if (
    result.profile.onboarding_completed &&
    ['/', '/login', '/splash', '/auth/callback', '/onboarding'].includes(pathname)
  )
    return <Navigate replace to="/home" />;
  return (
    <RefreshAccountProfileContext.Provider value={refreshProfile}>
      <MyProfileProvider key={key} initial={result.profile} signal={result.signal}>
        {children}
      </MyProfileProvider>
    </RefreshAccountProfileContext.Provider>
  );
}
