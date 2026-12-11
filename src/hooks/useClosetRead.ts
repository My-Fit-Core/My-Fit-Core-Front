import { useContext, useEffect, useState } from 'react';
import { type ClosetReadOptions } from '@/apis/closet';
import { MyProfileContext } from '@/hooks/useMyProfile';

type ReadState<T> =
  { status: 'loading' } | { status: 'success'; data: T } | { status: 'error'; error: unknown };

type ReadResult<T> = {
  userId: string;
  accountSignal: AbortSignal;
  request: (options: ClosetReadOptions) => Promise<T>;
  attempt: number;
  state: ReadState<T>;
};

export function useClosetRead<T>(
  request: (options: ClosetReadOptions) => Promise<T>,
  getExpiry: (data: T) => number,
) {
  const account = useContext(MyProfileContext);
  const userId = account?.account.id;
  const accountSignal = account?.signal;
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<ReadResult<T>>();

  useEffect(() => {
    if (!userId || !accountSignal) return;
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, accountSignal]);
    let timer: ReturnType<typeof setTimeout> | undefined;

    async function load(renewed = false) {
      if (!userId || !accountSignal || signal.aborted) return;
      function publish(state: ReadState<T>) {
        if (!signal.aborted && userId && accountSignal) {
          setResult({ userId, accountSignal, request, attempt, state });
        }
      }
      try {
        const data = await request({ userId, signal });
        if (signal.aborted) return;
        const remaining = getExpiry(data) - Date.now();
        publish({ status: 'success', data });
        if (remaining <= 0 && !renewed) {
          void load(true);
        } else if (Number.isFinite(remaining) && remaining > 0) {
          timer = setTimeout(() => {
            if (signal.aborted) return;
            // Re-render so expired URLs use the image placeholder during renewal.
            publish({ status: 'success', data });
            void load(true);
          }, remaining);
        }
      } catch (error) {
        if (!renewed) publish({ status: 'error', error });
      }
    }

    void load();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [accountSignal, attempt, getExpiry, request, userId]);

  function retry() {
    setAttempt((current) => current + 1);
  }

  const hasAccount = Boolean(userId && accountSignal && !accountSignal.aborted);
  const state: ReadState<T> =
    hasAccount &&
    result &&
    result.userId === userId &&
    result.accountSignal === accountSignal &&
    result.request === request &&
    result.attempt === attempt
      ? result.state
      : { status: 'loading' };

  return { state, retry, hasAccount };
}
