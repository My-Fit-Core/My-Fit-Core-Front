import { useEffect, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useHeader, type HeaderOptions } from '@/components/layout/HeaderContext';

type ClosetItemScreenProps = {
  children: ReactNode;
  header?: HeaderOptions;
};

export default function ClosetItemScreen({ children, header }: ClosetItemScreenProps) {
  useHeader(header ?? { type: 'back-only', backTo: '/closet' });

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  return (
    <main className="flex min-h-[calc(100dvh-100px)] w-full flex-col bg-white pb-[max(32px,env(safe-area-inset-bottom))] text-black">
      {children}
    </main>
  );
}

export function ClosetItemUnavailable() {
  return (
    <ClosetItemScreen>
      <section className="grid flex-1 content-center justify-items-center gap-5 text-center">
        <h1 className="text-subheading1-ko">의류를 찾을 수 없어요</h1>
        <Link to="/closet" replace className="p-3 text-body1-ko underline underline-offset-4">
          옷장으로 돌아가기
        </Link>
      </section>
    </ClosetItemScreen>
  );
}
