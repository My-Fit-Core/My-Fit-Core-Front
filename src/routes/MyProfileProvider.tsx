import { useCallback, useRef, useState, type ReactNode } from 'react';
import { apiRequest } from '@/apis/client';
import type { AccountProfile, ProfilePatch } from '@/apis/profile';
import { MyProfileContext } from '@/hooks/useMyProfile';

export default function MyProfileProvider({
  initial,
  signal,
  children,
}: {
  initial: AccountProfile;
  signal: AbortSignal;
  children: ReactNode;
}) {
  const [account, setAccount] = useState(initial);
  const revision = useRef(0);
  const refreshing = useRef(false);
  const userId = initial.id;
  const refreshAvatar = useCallback(async () => {
    if (refreshing.current || signal.aborted) return;
    refreshing.current = true;
    const started = revision.current;
    try {
      const profile = await apiRequest<AccountProfile>('/me', { userId, signal });
      if (!signal.aborted && profile.id === userId && started === revision.current)
        setAccount(profile);
    } catch {
      // The avatar keeps its fallback while the editor retains its draft.
    } finally {
      refreshing.current = false;
    }
  }, [signal, userId]);
  async function save(body: ProfilePatch) {
    const profile = await apiRequest<AccountProfile>('/me', {
      method: 'PATCH',
      body,
      userId,
      signal,
    });
    signal.throwIfAborted();
    if (profile.id !== userId) throw Error('계정이 변경되었습니다.');
    revision.current++;
    setAccount(profile);
  }
  return (
    <MyProfileContext.Provider value={{ account, signal, save, refreshAvatar }}>
      {children}
    </MyProfileContext.Provider>
  );
}
