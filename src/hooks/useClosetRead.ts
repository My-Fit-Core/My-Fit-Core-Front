import { useContext, useEffect, useState } from 'react';
import { type ClosetReadOptions } from '@/apis/closet';
import { MyProfileContext } from '@/hooks/useMyProfile';

type ReadState<T> =
  { status: 'loading' } | { status: 'success'; data: T } | { status: 'error'; error: unknown };

export function useClosetRead<T>(
  request: (options: ClosetReadOptions) => Promise<T>,
  getExpiry: (data: T) => number,
) {
  const account = useContext(MyProfileContext);
  const userId = account?.account.id;
  const accountSignal = account?.signal;
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<ReadState<T>>({ status: 'loading' });

  useEffect(() => {
    if (!userId || !accountSignal) return;
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, accountSignal]);
    let timer: ReturnType<typeof setTimeout> | undefined;

    async function load(renewed = false) {
      if (!userId || signal.aborted) return;
      try {
        const data = await request({ userId, signal });
        if (signal.aborted) return;
        const remaining = getExpiry(data) - Date.now();
        setState({ status: 'success', data });
        if (remaining <= 0 && !renewed) {
          void load(true);
        } else if (Number.isFinite(remaining) && remaining > 0) {
          timer = setTimeout(() => {
            if (signal.aborted) return;
            // Re-render so expired URLs use the image placeholder during renewal.
            setState({ status: 'success', data });
            void load(true);
          }, remaining);
        }
      } catch (error) {
        if (!renewed && !signal.aborted) setState({ status: 'error', error });
      }
    }

    void load();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [accountSignal, attempt, getExpiry, request, userId]);

  function retry() {
    setState({ status: 'loading' });
    setAttempt((current) => current + 1);
  }

  return { state, retry, hasAccount: Boolean(userId) && !accountSignal?.aborted };
}
