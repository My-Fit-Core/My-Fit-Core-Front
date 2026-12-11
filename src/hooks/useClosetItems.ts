import { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { ApiError } from '@/apis/client';
import {
  getGarments,
  getImageExpiry,
  toClothingDisplayItem,
  type ClosetReadOptions,
  type Garment,
} from '@/apis/closet';
import { MyProfileContext } from '@/hooks/useMyProfile';
import { getClosetItems } from '@/mocks/closetItems';
import { demoLogin } from '@/services/auth';

const PAGE_SIZE = 50;
const MAX_TIMER_DELAY = 2_147_483_647;

type PageData = {
  garments: Garment[];
  nextCursor: string | null;
  cursors: ReadonlySet<string>;
  pageCount: number;
};

const emptyList: PageData = {
  garments: [],
  nextCursor: null,
  cursors: new Set(),
  pageCount: 0,
};

type UserAction = 'initial' | 'more' | 'refresh';
type Action = UserAction | 'renew';
type Snapshot = PageData & {
  pending?: 'more' | 'refresh';
  failure?: { action: UserAction; error: unknown };
  renewedThrough: number;
};

type AccountRequest = {
  userId: string;
  accountSignal: AbortSignal;
  signal: AbortSignal;
  snapshot: Snapshot;
  request?: { action: Action; controller: AbortController };
};

async function readPage(data: PageData, options: ClosetReadOptions): Promise<PageData> {
  const page = await getGarments({
    ...options,
    limit: PAGE_SIZE,
    cursor: data.nextCursor ?? undefined,
  });
  if (page.next_cursor !== null && data.cursors.has(page.next_cursor)) {
    throw new ApiError({
      status: 200,
      code: 'REPEATED_CURSOR',
      message: '같은 의류 목록이 반복되어 다음 페이지를 불러오지 못했어요.',
    });
  }

  const garments = new Map(data.garments.map((item) => [item.id, item]));
  for (const item of page.items) {
    // If the same UUID appears again, keep its position and the newest known version.
    const previous = garments.get(item.id);
    if (!previous || item.version >= previous.version) garments.set(item.id, item);
  }
  const cursors = new Set(data.cursors);
  if (page.next_cursor !== null) cursors.add(page.next_cursor);
  return {
    garments: [...garments.values()],
    nextCursor: page.next_cursor,
    cursors,
    pageCount: data.pageCount + 1,
  };
}

export function useClosetItems() {
  const account = useContext(MyProfileContext);
  const userId = account?.account.id;
  const accountSignal = account?.signal;
  const accountRef = useRef<AccountRequest>(undefined);
  const [result, setResult] = useState<{
    accountSignal: AbortSignal;
    userId: string;
    snapshot: Snapshot;
  }>();
  const [imageTick, setImageTick] = useState(0);
  const [, updateDemo] = useState(0);

  const run = useCallback(async (scope: AccountRequest, action: Action) => {
    if (scope.signal.aborted) return;
    if (scope.request && action !== 'refresh' && scope.request.action !== 'renew') return;
    if (action === 'more' && scope.snapshot.nextCursor === null) return;
    scope.request?.controller.abort();
    const request = { action, controller: new AbortController() };
    const signal = AbortSignal.any([scope.signal, request.controller.signal]);
    scope.request = request;
    const previous = scope.snapshot;

    function publish(snapshot: Snapshot) {
      if (signal.aborted) return;
      scope.snapshot = snapshot;
      setResult({ accountSignal: scope.accountSignal, userId: scope.userId, snapshot });
    }

    if (action === 'more' || action === 'refresh') {
      publish({ ...previous, pending: action, failure: undefined });
    } else if (action === 'renew') {
      publish({ ...previous, renewedThrough: Date.now() });
    }

    try {
      const options = { userId: scope.userId, signal };
      let data = await readPage(action === 'more' ? previous : emptyList, options);
      if (action === 'refresh' || action === 'renew') {
        // Rebuild the cursor chain up to the number of pages the consumer opened.
        while (data.nextCursor !== null && data.pageCount < previous.pageCount) {
          signal.throwIfAborted();
          data = await readPage(data, options);
        }
      }
      if (action === 'renew') {
        const renewed = new Map(data.garments.map((item) => [item.id, item]));
        const garments = previous.garments.map((item) => {
          const match = renewed.get(item.id);
          return match?.version === item.version
            ? { ...item, image: match.image, original_image: match.original_image }
            : item;
        });
        publish({ ...previous, garments, renewedThrough: Date.now() });
      } else {
        publish({
          ...data,
          renewedThrough: action === 'more' ? previous.renewedThrough : -Infinity,
        });
      }
    } catch (error) {
      if (action === 'renew') {
        // Keep the list and suppress another automatic attempt for these expired URLs.
        publish({ ...previous, renewedThrough: Date.now() });
      } else {
        publish({ ...previous, pending: undefined, failure: { action, error } });
      }
    } finally {
      if (scope.request === request) scope.request = undefined;
    }
  }, []);

  useEffect(() => {
    if (demoLogin || !userId || !accountSignal || accountSignal.aborted) return;
    const controller = new AbortController();
    const scope: AccountRequest = {
      userId,
      accountSignal,
      signal: AbortSignal.any([controller.signal, accountSignal]),
      snapshot: { ...emptyList, renewedThrough: -Infinity },
    };
    accountRef.current = scope;
    void run(scope, 'initial');
    return () => {
      controller.abort();
      accountRef.current = undefined;
    };
  }, [accountSignal, run, userId]);

  const hasAccount = Boolean(userId && accountSignal && !accountSignal.aborted);
  const snapshot =
    hasAccount && result?.userId === userId && result?.accountSignal === accountSignal
      ? result?.snapshot
      : undefined;
  const { garments, nextCursor, pageCount } = snapshot ?? emptyList;

  useEffect(() => {
    if (!snapshot || garments.length === 0) return;
    const scope = accountRef.current;
    if (!scope || scope.signal.aborted || scope.snapshot !== snapshot) return;

    // Still render placeholders at expiration while another request is running.
    const cutoff = scope.request ? Date.now() : snapshot.renewedThrough;
    const images = garments
      .flatMap(({ image, original_image }) => [image, original_image])
      .filter((image) => image && Date.parse(image.expires_at) > cutoff);
    const expiry = getImageExpiry(images);
    if (!Number.isFinite(expiry)) return;
    const delay = Math.min(MAX_TIMER_DELAY, Math.max(0, expiry - Date.now()));
    const timer = setTimeout(() => {
      if (scope.signal.aborted) return;
      setImageTick((tick) => tick + 1);
      if (!scope.request && expiry <= Date.now()) void run(scope, 'renew');
    }, delay);
    return () => clearTimeout(timer);
  }, [garments, imageTick, run, snapshot]);

  const getScope = useCallback(() => {
    const scope = accountRef.current;
    if (
      scope &&
      scope.userId === userId &&
      scope.accountSignal === accountSignal &&
      !scope.signal.aborted
    )
      return scope;
  }, [accountSignal, userId]);

  const loadMore = useCallback(async () => {
    const scope = getScope();
    if (scope) await run(scope, 'more');
  }, [getScope, run]);

  const refresh = useCallback(async () => {
    if (demoLogin) updateDemo((value) => value + 1);
    const scope = getScope();
    if (scope) await run(scope, 'refresh');
  }, [getScope, run]);

  const retry = useCallback(async () => {
    const scope = getScope();
    const failedAction = scope?.snapshot.failure?.action;
    if (scope && failedAction)
      await run(scope, failedAction === 'initial' ? 'refresh' : failedAction);
  }, [getScope, run]);

  const failure = snapshot?.failure;
  const status =
    demoLogin || pageCount > 0 ? 'success' : !hasAccount ? 'idle' : failure ? 'error' : 'loading';
  const items = demoLogin
    ? getClosetItems()
    : garments.map(({ id, attributes, image }) =>
        toClothingDisplayItem({ id, ...attributes, image }),
      );

  return {
    mode: demoLogin ? ('demo' as const) : ('api' as const),
    status,
    items,
    garments,
    pageCount,
    totalCount: demoLogin
      ? items.length
      : pageCount > 0 && nextCursor === null
        ? garments.length
        : null,
    hasNextPage: nextCursor !== null,
    isLoadingMore: snapshot?.pending === 'more',
    isRefreshing: snapshot?.pending === 'refresh',
    error: pageCount === 0 ? failure?.error : undefined,
    paginationError: failure?.action === 'more' ? failure.error : undefined,
    refreshError: pageCount > 0 && failure?.action === 'refresh' ? failure.error : undefined,
    loadMore,
    refresh,
    retry,
  };
}
