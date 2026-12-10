import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ApiError } from '@/apis/client';
import { auth } from '@/services/auth';

export default function ClosetReadStatus({
  error,
  message,
  retry,
}: {
  error: unknown;
  message: string;
  retry: () => void;
}) {
  const navigate = useNavigate();
  const [signInFailed, setSignInFailed] = useState(false);
  const [pending, setPending] = useState(false);
  const needsSignIn = error instanceof ApiError && error.status === 401;

  async function signInAgain() {
    if (!auth || pending) return;
    setPending(true);
    setSignInFailed(false);
    try {
      const { error } = await auth.signOut({ scope: 'local' });
      if (error) throw error;
      navigate('/login?oauth=reauth', { replace: true });
    } catch {
      setSignInFailed(true);
      setPending(false);
    }
  }

  return (
    <div className="grid justify-items-start gap-2 text-body2-ko">
      <p role="alert">
        {signInFailed
          ? '로그아웃하지 못했어요. 다시 시도해 주세요.'
          : needsSignIn
            ? '로그인 정보를 확인하지 못했어요. 다시 로그인해 주세요.'
            : message}
      </p>
      <button
        type="button"
        className="min-h-11 underline underline-offset-4"
        onClick={needsSignIn ? signInAgain : retry}
        disabled={pending}
      >
        {needsSignIn ? '다시 로그인' : '다시 시도'}
      </button>
    </div>
  );
}
