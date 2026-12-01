import { useEffect, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import Icon from '@/components/common/Icon';

type ClosetItemScreenProps = {
  children: ReactNode;
  backTo?: string;
  title?: string;
  action?: ReactNode;
};

/** 옷장 하위 화면의 뒤로 가기와 화면별 액션을 한곳에서 구성한다. */
export default function ClosetItemScreen({
  children,
  backTo = '/closet',
  title,
  action,
}: ClosetItemScreenProps) {
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[480px] flex-col bg-white px-5 pt-[max(clamp(12px,calc(100dvh-764px),48px),env(safe-area-inset-top))] pb-[max(32px,env(safe-area-inset-bottom))] text-[#2b2b33]">
      <header className="flex min-h-11 items-center gap-2">
        <Link
          to={backTo}
          aria-label="뒤로 가기"
          replace
          className="-ml-2.5 grid size-11 shrink-0 place-items-center rounded-codi text-[#1c1f24]"
        >
          <Icon name="prev" />
        </Link>
        {title && <h1 className="text-lg font-bold">{title}</h1>}
        {action}
      </header>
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
