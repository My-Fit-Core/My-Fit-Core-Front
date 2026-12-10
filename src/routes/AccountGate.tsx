import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { apiRequest, ApiError } from '@/apis/client';
import AccountCheckScreen from '@/components/login/AccountCheckScreen';
import { auth, demoLogin } from '@/services/auth';
import type { AccountProfile } from '@/apis/profile';
import { RefreshAccountProfileContext } from './AccountProfileContext';
import MyProfileProvider from './MyProfileProvider';
import AestheticsProvider from './AestheticsProvider';

type AccountSession = { userId: string; signal: AbortSignal };

export default function AccountGate({ children }: { children: ReactNode }) {
  const { pathname, search } = useLocation();
  const [session, setSession] = useState<AccountSession | null | undefined>(undefined);
  const [reauthRequired, setReauthRequired] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<
    { session: AccountSession; attempt: number } & (
      { profile: AccountProfile; signal: AbortSignal } | { error: string }
    )
  >();
  const refreshProfile = useCallback(() => setAttempt((current) => current + 1), []);

  useEffect(() => {
    if (!auth) return;
    let currentUserId: string | null | undefined;
    let lifetime: AbortController | undefined;
    const { data } = auth.onAuthStateChange((event, nextSession) => {
      const nextUserId = nextSession?.user.id ?? null;
      if (nextUserId !== currentUserId) {
        // Invalidate the previous account before React commits the new screen.
        lifetime?.abort();
        lifetime = new AbortController();
        currentUserId = nextUserId;
        setSession(nextUserId ? { userId: nextUserId, signal: lifetime.signal } : null);
        setResult(undefined);
      }
      if (event === 'SIGNED_IN' && nextSession) setReauthRequired(false);
    });
    return () => {
      lifetime?.abort();
      data.subscription.unsubscribe();
    };
  }, []);
  useEffect(() => {
    if (!session) return;
    const controller = new AbortController();
    const signal = AbortSignal.any([session.signal, controller.signal]);
    apiRequest<AccountProfile>('/me', { userId: session.userId, signal })
      .then((profile) => {
        signal.throwIfAborted();
        if (profile.id !== session.userId || typeof profile.onboarding_completed !== 'boolean')
          throw Error('프로필을 확인할 수 없습니다.');
        setResult({ session, attempt, profile, signal });
      })
      .catch((e: Error) => {
        if (signal.aborted) return;
        if (e instanceof ApiError && e.status === 401) {
          setReauthRequired(true);
          setResult({
            session,
            attempt,
            error: '로그인 정보를 확인하지 못했어요. 다시 로그인해 주세요.',
          });
          void auth?.signOut({ scope: 'local' });
          return;
        }
        setResult({ session, attempt, error: e.message });
      });
    return () => controller.abort();
  }, [attempt, session]);
  if (demoLogin) return children;
  if (
    session === null &&
    reauthRequired &&
    (pathname !== '/login' || new URLSearchParams(search).get('oauth') !== 'reauth')
  ) {
    return <Navigate replace to="/login?oauth=reauth" />;
  }
  if (pathname === '/auth/callback' && session === null)
    return <Navigate replace to="/login?oauth=incomplete" />;
  if (!auth || session === null)
    return ['/login', '/', '/splash'].includes(pathname) ? (
      children
    ) : (
      <Navigate replace to="/login" />
    );
  if (!session || result?.session !== session || result.attempt !== attempt)
    return <AccountCheckScreen />;
  if ('error' in result)
    return (
      <div role="alert">
        {result.error} <button onClick={refreshProfile}>다시 시도</button>{' '}
        <button onClick={() => auth?.signOut({ scope: 'local' })}>로그아웃</button>
      </div>
    );
  if (!result.profile.onboarding_completed && pathname !== '/onboarding')
    return <Navigate replace to="/onboarding" />;
  if (
    result.profile.onboarding_completed &&
    ['/', '/login', '/splash', '/auth/callback', '/onboarding'].includes(pathname)
  )
    return <Navigate replace to="/home" />;
  return (
    <RefreshAccountProfileContext.Provider value={refreshProfile}>
      <MyProfileProvider initial={result.profile} signal={result.signal}>
        {result.profile.onboarding_completed ? (
          <AestheticsProvider signal={result.signal}>{children}</AestheticsProvider>
        ) : (
          children
        )}
      </MyProfileProvider>
    </RefreshAccountProfileContext.Provider>
  );
}
