import { useEffect, useRef, useState } from 'react';
import { useProfileEditorHeader } from './useProfileEditorHeader';

export function useProfileSave(title: string) {
  const returnToProfile = useProfileEditorHeader(title);
  const mounted = useRef(false);
  const pending = useRef(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  async function submit(action: () => Promise<void>) {
    if (pending.current) return;
    pending.current = true;
    setSaving(true);
    setError('');
    try {
      await action();
      if (mounted.current) returnToProfile();
    } catch (cause) {
      if (mounted.current) setError(cause instanceof Error ? cause.message : '다시 시도해 주세요.');
    } finally {
      pending.current = false;
      if (mounted.current) setSaving(false);
    }
  }
  return { saving, error, submit };
}
