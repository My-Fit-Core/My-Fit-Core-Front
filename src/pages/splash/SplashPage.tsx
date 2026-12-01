import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';

import splashArtwork from '@/assets/images/splash-artwork.svg?url';
import splashWordmark from '@/assets/images/splash-wordmark.png';

const SPLASH_DURATION_MS = 1500;

export default function SplashPage() {
  const navigate = useNavigate();

  useEffect(() => {
    const timer = window.setTimeout(
      () => navigate('/login', { replace: true }),
      SPLASH_DURATION_MS,
    );
    return () => window.clearTimeout(timer);
  }, [navigate]);

  return (
    <main
      aria-label="마피코 스플래시"
      className="entry-safe-area splash-page flex min-h-dvh items-center justify-center bg-white"
    >
      <div className="splash-brand">
        <img src={splashArtwork} alt="" width={214} height={225} className="h-auto w-full" />
        <img
          src={splashWordmark}
          alt="MyFitCore"
          width={144}
          height={47}
          className="splash-wordmark"
        />
      </div>
    </main>
  );
}
