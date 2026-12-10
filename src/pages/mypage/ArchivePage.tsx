import { useCallback, useEffect, useRef, useState } from 'react';
import { getArchivePage, type ArchiveItem, type ArchiveKind } from '@/apis/archive';
import { ApiError } from '@/apis/client';
import Button from '@/components/common/Button';
import { useHeader } from '@/components/layout/HeaderContext';
import ArchiveCard from '@/components/mypage/ArchiveCard';
import ArchiveEmptyState from '@/components/mypage/ArchiveEmptyState';

type ArchivePageProps = { kind: ArchiveKind };

export default function ArchivePage({ kind }: ArchivePageProps) {
  return <ArchiveList key={kind} kind={kind} />;
}

function ArchiveList({ kind }: ArchivePageProps) {
  const [items, setItems] = useState<ArchiveItem[]>([]);
  const [cursor, setCursor] = useState<string | null | undefined>(undefined);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string>();
  const request = useRef<AbortController | null>(null);
  const loadedCursors = useRef(new Set<string>());
  const title = kind === 'likes' ? '좋아요한 코디' : '내가 올린 게시물';
  useHeader({ type: 'title', title, backTo: '/mypage' });

  const load = useCallback(
    (pageCursor?: string) => {
      if (request.current) return;
      const controller = new AbortController();
      request.current = controller;

      void getArchivePage(kind, pageCursor, controller.signal)
        .then((page) => {
          if (controller.signal.aborted) return;
          if (pageCursor !== undefined) loadedCursors.current.add(pageCursor);
          setItems((previous) => {
            const byId = new Map(previous.map((item) => [item.id, item]));
            for (const item of page.items) byId.set(item.id, item);
            return [...byId.values()];
          });
          const next = page.next_cursor;
          setCursor(next && !loadedCursors.current.has(next) ? next : null);
        })
        .catch((failure: unknown) => {
          if (controller.signal.aborted) return;
          setError(
            failure instanceof ApiError && failure.status === 401
              ? '목록을 보려면 다시 로그인해 주세요.'
              : '목록을 불러오지 못했어요.',
          );
        })
        .finally(() => {
          if (request.current === controller) {
            request.current = null;
            setIsLoading(false);
          }
        });
    },
    [kind],
  );

  useEffect(() => {
    load();
    return () => {
      request.current?.abort();
      request.current = null;
    };
  }, [load]);

  return (
    <main
      className="flex min-h-[calc(100dvh-100px)] min-w-0 flex-col pt-[23px] pb-[max(32px,env(safe-area-inset-bottom,0px))]"
      aria-busy={isLoading}
    >
      {items.length > 0 && (
        <div className="grid grid-cols-2 gap-x-[15px] gap-y-4" aria-label={`${title} 목록`}>
          {items.map((item) => (
            <ArchiveCard key={item.id} item={item} kind={kind} />
          ))}
        </div>
      )}
      {items.length === 0 && cursor === null && <ArchiveEmptyState kind={kind} />}
      {isLoading && (
        <p role="status" className="mt-4 text-center text-body2-ko text-black">
          목록을 불러오는 중이에요
        </p>
      )}
      {error && (
        <p role="alert" className="mt-4 text-center text-body2-ko text-black">
          {error}
        </p>
      )}
      {(cursor || error) && (
        <Button
          className="mt-4"
          variant="secondary"
          disabled={isLoading}
          onClick={() => {
            setIsLoading(true);
            setError(undefined);
            load(cursor ?? undefined);
          }}
        >
          {error ? '다시 시도' : '더 보기'}
        </Button>
      )}
    </main>
  );
}
