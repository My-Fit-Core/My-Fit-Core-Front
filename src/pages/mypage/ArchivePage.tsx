import { useCallback, useEffect, useRef, useState } from 'react';
import { getArchivePage, type ArchiveItem, type ArchiveKind } from '@/apis/archive';
import { ApiError } from '@/apis/client';
import Button from '@/components/common/Button';
import { useHeader } from '@/components/layout/HeaderContext';
import ArchiveCard from '@/components/mypage/ArchiveCard';
import ArchiveEmptyState from '@/components/mypage/ArchiveEmptyState';

type ArchivePageProps = { kind: ArchiveKind };
type LoadedPage = Awaited<ReturnType<typeof getArchivePage>> & { cursor?: string };

export default function ArchivePage({ kind }: ArchivePageProps) {
  return <ArchiveList key={kind} kind={kind} />;
}

function ArchiveList({ kind }: ArchivePageProps) {
  const [pages, setPages] = useState<LoadedPage[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string>();
  const request = useRef<AbortController | null>(null);
  const refreshes = useRef(new Map<string | undefined, AbortController>());
  const refreshedAt = useRef(new Map<string | undefined, number>());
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
          setPages((previous) => [...previous, { ...page, cursor: pageCursor }]);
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
    const pendingRefreshes = refreshes.current;
    const refreshTimes = refreshedAt.current;
    return () => {
      request.current?.abort();
      request.current = null;
      for (const controller of pendingRefreshes.values()) controller.abort();
      pendingRefreshes.clear();
      refreshTimes.clear();
    };
  }, [load]);

  function refreshExpiredPage(pageCursor: string | undefined, expiry: number, failedAt: number) {
    if (expiry <= (refreshedAt.current.get(pageCursor) ?? 0) || refreshes.current.has(pageCursor)) {
      return;
    }

    const controller = new AbortController();
    refreshes.current.set(pageCursor, controller);
    refreshedAt.current.set(pageCursor, failedAt);
    void getArchivePage(kind, pageCursor, controller.signal)
      .then((page) => {
        if (controller.signal.aborted) return;
        setPages((previous) => replaceArchivePage(previous, { ...page, cursor: pageCursor }));
      })
      .catch(() => {
        // Keep the loaded list usable. Failed thumbnails retain their fallback.
      })
      .finally(() => {
        if (refreshes.current.get(pageCursor) === controller) refreshes.current.delete(pageCursor);
      });
  }

  const items = new Map<string, { item: ArchiveItem; pageCursor?: string }>();
  for (const page of pages) {
    for (const item of page.items) items.set(item.id, { item, pageCursor: page.cursor });
  }
  const next = pages.at(-1)?.next_cursor;
  const cursor = next && pages.some((page) => page.cursor === next) ? null : next;

  return (
    <main
      className="flex min-h-[calc(100dvh-100px)] min-w-0 flex-col pt-[23px] pb-[max(32px,env(safe-area-inset-bottom,0px))]"
      aria-busy={isLoading}
    >
      {items.size > 0 && (
        <div className="grid grid-cols-2 gap-x-[15px] gap-y-4" aria-label={`${title} 목록`}>
          {[...items.values()].map(({ item, pageCursor }) => (
            <ArchiveCard
              key={item.id}
              item={item}
              kind={kind}
              onExpiredImage={(expiry, failedAt) =>
                refreshExpiredPage(pageCursor, expiry, failedAt)
              }
            />
          ))}
        </div>
      )}
      {items.size === 0 && cursor === null && <ArchiveEmptyState kind={kind} />}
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

function replaceArchivePage(pages: LoadedPage[], refreshed: LoadedPage): LoadedPage[] {
  const oldPage = pages.find((page) => page.cursor === refreshed.cursor);
  if (!oldPage) return pages;

  const oldIds = new Set(oldPage.items.map(({ id }) => id));
  const refreshedItems = new Map(refreshed.items.map((item) => [item.id, item]));

  return pages.map((page) => {
    if (page === oldPage) return refreshed;
    // An overlapping ID must use the refreshed access state and media everywhere.
    return {
      ...page,
      items: page.items.flatMap((item) => {
        const replacement = refreshedItems.get(item.id);
        if (replacement) return [replacement];
        return oldIds.has(item.id) ? [] : [item];
      }),
    };
  });
}
