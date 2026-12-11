import { useContext, useLayoutEffect, useRef } from 'react';
import type { ClosetReadOptions } from '@/apis/closet';
import { MyProfileContext } from '@/hooks/useMyProfile';

export function useGarmentMutationOptions() {
  const account = useContext(MyProfileContext);
  const accountSignal = account?.signal;
  const lifetime = useRef<AbortController | null>(null);

  useLayoutEffect(() => {
    const controller = new AbortController();
    lifetime.current = controller;
    return () => controller.abort();
  }, [accountSignal]);

  return (): ClosetReadOptions | undefined => {
    if (
      !account ||
      account.signal.aborted ||
      !lifetime.current ||
      lifetime.current.signal.aborted
    ) {
      return undefined;
    }
    return {
      userId: account.account.id,
      signal: AbortSignal.any([account.signal, lifetime.current.signal]),
    };
  };
}
