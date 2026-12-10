import { useEffect, useState, type ReactNode } from 'react';
import { getAesthetics, type Aesthetic } from '@/apis/aesthetics';
import { AestheticsContext } from '@/hooks/useAesthetics';

export default function AestheticsProvider({
  signal: accountSignal,
  children,
}: {
  signal: AbortSignal;
  children: ReactNode;
}) {
  const [result, setResult] = useState<{ items?: Aesthetic[]; error?: string }>({});
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const signal = AbortSignal.any([accountSignal, controller.signal]);
    getAesthetics(signal)
      .then((items) => {
        if (!signal.aborted) setResult({ items });
      })
      .catch((error: unknown) => {
        if (!signal.aborted)
          setResult({
            error: error instanceof Error ? error.message : '추구미를 불러오지 못했어요.',
          });
      });
    return () => controller.abort();
  }, [accountSignal, attempt]);

  function retry() {
    setResult({});
    setAttempt((count) => count + 1);
  }

  return (
    <AestheticsContext.Provider value={{ ...result, retry }}>{children}</AestheticsContext.Provider>
  );
}
