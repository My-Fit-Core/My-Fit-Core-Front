import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import FeedFilterBar from '@/components/feed/FeedFilterBar';
import FolderPicker from '@/components/feed/FolderPicker';
import PostTile, { type PostTileAction } from '@/components/feed/PostTile';
import RegistrationSheet from '@/components/feed/RegistrationSheet';
import Icon from '@/components/common/Icon';
import LoadingNotice from '@/components/stylemixer/LoadingNotice';
import { useAesthetics } from '@/hooks/useAesthetics';
import { usePhotoRefresh } from '@/hooks/usePhotoRefresh';
import { feedNeedsCatalog, getFeedPosts, setPostLiked, setPostSaved } from '@/mocks/feed';
import { addPostToFolder, removePostFromFolders } from '@/mocks/outfitFolders';
import type { FeedFilter, FeedPage as FeedPageData, FeedPost } from '@/types/feed';
import type { OutfitFolder } from '@/types/stylemixer';

/** 서버가 한 번에 주는 게시물 수 (GET /feed limit) */
const PAGE_SIZE = 20;

/** 좋아요·저장 실패 안내를 보여 주는 시간 */
const NOTICE_MS = 2500;

type FeedState =
  | { status: 'loading' }
  | { status: 'ready'; posts: FeedPost[]; nextCursor: string | null }
  | { status: 'error'; message: string; retry: () => void };

function pageState(page: FeedPageData) {
  return { posts: page.items, nextCursor: page.nextCursor };
}

/** 두 줄 벽돌 배치: 지금까지 더 짧은 줄에 다음 사진을 넣는다 */
function splitColumns(posts: FeedPost[]): [FeedPost[], FeedPost[]] {
  const columns: [FeedPost[], FeedPost[]] = [[], []];
  const heights = [0, 0];
  for (const post of posts) {
    const target = heights[0] <= heights[1] ? 0 : 1;
    columns[target].push(post);
    heights[target] += post.imageRatio;
  }
  return columns;
}

/**
 * 소셜 피드 (Issue #46, Figma 645:3784 · 648:4411 · 648:4464)
 * 필터 두 줄 + 오른쪽 위 올리기(+) + 두 줄 벽돌 배치 사진 (칸 높이 = 사용자가 올린 사진 비율)
 * 사진을 한 번 누르면 상세, 꾹 누르면 화면이 어두워지고 ♥/📌 버튼이 뜬다
 * 서버 연결 (Issue #87): 끝까지 내리면 다음 묶음, ♥/📌는 먼저 화면에 반영하고 실패하면 되돌린다
 */
export default function FeedPage() {
  const navigate = useNavigate();
  const [filter, setFilter] = useState<FeedFilter>({ weathers: [], styles: [] });
  const [feed, setFeed] = useState<FeedState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  /* 서버에 보내는 중인 ♥/📌 (같은 게시물을 연달아 누르면 무시) */
  const pending = useRef(new Set<string>());
  /*
   * 지금 받는 중인 다음 묶음. 상태(loadingMore)가 아니라 ref로 들고 있어야
   * 화면이 다시 그려져도 요청이 취소되지 않는다 (PR #90 리뷰)
   */
  const moreRequest = useRef<AbortController | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  /* 스타일 필터는 서버 추구미 ID로 바꿔야 해서 추구미 목록이 필요하다 */
  const { items: aesthetics, error: catalogError, retry: retryCatalog } = useAesthetics();
  const needsCatalog = feedNeedsCatalog(filter);
  /* 스타일 필터가 없으면 목록을 기다리지 않는다 (목록이 늦게 와도 피드를 다시 받지 않게) */
  const catalog = needsCatalog ? aesthetics : undefined;
  const posts = feed.status === 'ready' ? feed.posts : null;
  const [activeId, setActiveId] = useState<string | null>(null);
  const [lastAction, setLastAction] = useState<PostTileAction | null>(null);
  /* 폴더 고르는 창을 띄운 게시물 */
  const [pickerPost, setPickerPost] = useState<FeedPost | null>(null);
  /* 등록 방법 창. 피드 위에 띄워야 닫을 때 + 버튼으로 포커스가 돌아온다 (PR #47 리뷰) */
  const [registering, setRegistering] = useState(false);

  /* 스타일 필터를 골랐는데 추구미 목록을 못 받았으면 피드도 받을 수 없다 */
  const catalogFailed = needsCatalog && !catalog && Boolean(catalogError);

  /** 받는 중인 다음 묶음을 취소하고 진행 표시도 내린다 */
  function cancelMore() {
    moreRequest.current?.abort();
    moreRequest.current = null;
    setLoadingMore(false);
  }

  /** 처음부터 다시 받기 (필터 바꿈·다시 시도) */
  function restart() {
    cancelMore();
    setFeed({ status: 'loading' });
    setMoreError(false);
  }

  /* 화면을 떠나면 받는 중인 다음 묶음도 취소 */
  useEffect(() => () => moreRequest.current?.abort(), []);

  /* 필터가 바뀌면 처음부터 다시 받는다 (상태는 restart가 먼저 '불러오는 중'으로 바꿔 둔다) */
  useEffect(() => {
    if (needsCatalog && !catalog) return;
    const controller = new AbortController();
    getFeedPosts(filter, { catalog, signal: controller.signal })
      .then((page) => {
        if (!controller.signal.aborted) setFeed({ status: 'ready', ...pageState(page) });
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setFeed({
          status: 'error',
          message: '피드를 불러오지 못했어요',
          /* 첫 묶음이 실패한 상태라 받는 중인 다음 묶음은 없다 (restart 대신 상태만 되돌림) */
          retry: () => {
            setFeed({ status: 'loading' });
            setMoreError(false);
            setAttempt((n) => n + 1);
          },
        });
      });
    return () => controller.abort();
  }, [filter, needsCatalog, catalog, attempt]);

  /*
   * 목록 끝이 보이면 다음 묶음. 관찰(observer)과 요청의 수명을 나눈다:
   * 관찰은 이어 받을 위치가 바뀔 때마다 새로 하고, 요청은 restart(필터 바꿈·다시 시도)나 화면 이탈 때만 취소한다.
   * 받는 사이 처음부터 다시 받았으면(이어 받을 위치가 바뀜) 그 응답은 버린다 (PR #82·#90 리뷰)
   */
  const nextCursor = feed.status === 'ready' ? feed.nextCursor : null;
  useEffect(() => {
    const end = endRef.current;
    if (!end || !nextCursor || moreError) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting || moreRequest.current) return;
      observer.disconnect();
      const controller = new AbortController();
      moreRequest.current = controller;
      /*
       * 응답이 오면: 이 요청이 아직 유효한지(취소됐거나 다른 요청으로 바뀌지 않았는지) 보고,
       * 유효하면 진행 표시를 내린 뒤 true. 화면을 다시 그리기 전에 ref를 비워야 다음 관찰이 막히지 않는다.
       * 취소된 요청은 cancelMore가 이미 정리했다
       */
      const settle = () => {
        if (moreRequest.current !== controller || controller.signal.aborted) return false;
        moreRequest.current = null;
        setLoadingMore(false);
        return true;
      };
      setLoadingMore(true);
      getFeedPosts(filter, { cursor: nextCursor, catalog, signal: controller.signal })
        .then((page) => {
          if (!settle()) return;
          setFeed((current) =>
            current.status === 'ready' && current.nextCursor === nextCursor
              ? {
                  status: 'ready',
                  /* 이어 받는 사이 같은 게시물이 다시 와도 한 번만 */
                  posts: [
                    ...current.posts,
                    ...page.items.filter((post) => !current.posts.some((p) => p.id === post.id)),
                  ],
                  nextCursor: page.nextCursor,
                }
              : current,
          );
        })
        .catch(() => {
          if (settle()) setMoreError(true);
        });
    });
    observer.observe(end);
    /* 관찰만 멈춘다. 받는 중인 요청은 여기서 취소하지 않는다 */
    return () => observer.disconnect();
  }, [filter, catalog, nextCursor, moreError]);

  /* 실패 안내는 잠깐 보였다가 사라진다 */
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), NOTICE_MS);
    return () => clearTimeout(timer);
  }, [notice]);

  /* 버튼이 열려 있을 때 Esc로 닫기 (폴더 창이 떠 있으면 그 창이 먼저 닫힌다) */
  useEffect(() => {
    if (!activeId || pickerPost) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setActiveId(null);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeId, pickerPost]);

  /** 게시물 하나만 바꾼다 */
  function patchPost(id: string, change: (post: FeedPost) => FeedPost) {
    setFeed((current) =>
      current.status === 'ready'
        ? { ...current, posts: current.posts.map((p) => (p.id === id ? change(p) : p)) }
        : current,
    );
  }

  /** 먼저 화면에 반영하고 서버에 보낸다. 실패하면 그 값만 되돌리고 안내 */
  async function sendChange(
    post: FeedPost,
    next: Partial<FeedPost>,
    send: () => Promise<unknown>,
    failMessage: string,
  ) {
    if (pending.current.has(post.id)) return;
    pending.current.add(post.id);
    const before = Object.fromEntries(
      Object.keys(next).map((key) => [key, post[key as keyof FeedPost]]),
    ) as Partial<FeedPost>;
    patchPost(post.id, (p) => ({ ...p, ...next }));
    try {
      await send();
    } catch {
      patchPost(post.id, (p) => ({ ...p, ...before }));
      setNotice(failMessage);
    } finally {
      pending.current.delete(post.id);
    }
  }

  function handleLongPress(post: FeedPost) {
    setActiveId(post.id);
    setLastAction(null);
  }

  function handleLike(post: FeedPost) {
    setLastAction('like');
    const liked = !post.liked;
    void sendChange(
      post,
      { liked, likeCount: Math.max(0, post.likeCount + (liked ? 1 : -1)) },
      () => setPostLiked(post, liked),
      '좋아요를 반영하지 못했어요',
    );
  }

  /* 📌: 저장 안 됨 → 폴더 고르는 창 / 이미 저장됨 → 모든 폴더에서 빼기 */
  function handleSave(post: FeedPost) {
    if (!post.saved) {
      setPickerPost(post);
      return;
    }
    setLastAction('save');
    void sendChange(
      post,
      { saved: false },
      async () => {
        await setPostSaved(post, false);
        await removePostFromFolders(post.id);
      },
      '저장을 취소하지 못했어요',
    );
  }

  function handlePickFolder(folder: OutfitFolder) {
    if (!pickerPost) return;
    const post = pickerPost;
    setPickerPost(null);
    setLastAction('save');
    void sendChange(
      post,
      { saved: true },
      async () => {
        await addPostToFolder(folder.id, post);
        await setPostSaved(post, true);
      },
      '폴더에 저장하지 못했어요',
    );
  }

  /* 서버 사진은 비율을 몰라 기본값으로 두었다가, 사진을 읽으면 실제 비율로 */
  function handleImageRatio(post: FeedPost, ratio: number) {
    if (Math.abs(post.imageRatio - ratio) > 0.01) {
      patchPost(post.id, (p) => ({ ...p, imageRatio: ratio }));
    }
  }

  /*
   * 사진 주소가 만료돼 깨졌으면 지금까지 받은 게시물의 사진 주소만 새로 받는다 (Issue #110).
   * 목록·좋아요·보던 위치는 그대로 둔다. 처음부터 이어 받되 받은 게시물을 다 찾으면 멈춘다
   */
  const refreshPhotos = usePhotoRefresh();
  function handleImageError(post: FeedPost) {
    const missing = new Set(posts?.map(({ id }) => id));
    refreshPhotos(JSON.stringify(filter), post.imageExpiresAt, async (signal) => {
      let cursor: string | undefined;
      /* 그 사이 새 게시물이 올라와 밀렸을 수 있어 한 묶음 더 본다 */
      for (let left = Math.ceil(missing.size / PAGE_SIZE) + 1; left > 0; left -= 1) {
        const page = await getFeedPosts(filter, { cursor, catalog, signal });
        if (signal.aborted) return;
        const fresh = new Map(page.items.map((item) => [item.id, item]));
        setFeed((current) =>
          current.status === 'ready'
            ? {
                ...current,
                posts: current.posts.map((p) => {
                  const match = fresh.get(p.id);
                  return match
                    ? { ...p, imageUrl: match.imageUrl, imageExpiresAt: match.imageExpiresAt }
                    : p;
                }),
              }
            : current,
        );
        page.items.forEach(({ id }) => missing.delete(id));
        if (missing.size === 0 || !page.nextCursor) return;
        cursor = page.nextCursor;
      }
    });
  }

  const columns = splitColumns(posts ?? []);

  return (
    <main className="flex flex-col">
      <h1 className="sr-only">소셜 피드</h1>
      <div className="mt-[7px] flex items-start justify-between gap-2">
        {/* 필터는 남은 폭 안에서 줄어들고 칩 줄만 가로 스크롤 → 좁은 화면(320)에서도 + 가 밀려나지 않음 */}
        <div className="min-w-0 flex-1">
          <FeedFilterBar
            value={filter}
            onChange={(next) => {
              setActiveId(null);
              restart();
              setFilter(next);
            }}
          />
        </div>
        <button
          type="button"
          aria-label="게시물 올리기"
          aria-haspopup="dialog"
          onClick={() => {
            setActiveId(null);
            setRegistering(true);
          }}
          className="-m-[10px] flex size-[44px] shrink-0 items-center justify-center"
        >
          <Icon name="add" />
        </button>
      </div>

      {feed.status === 'loading' && !catalogFailed && (
        <LoadingNotice message="피드를 불러오고 있어요" />
      )}
      {(feed.status === 'error' || catalogFailed) && (
        <div className="mt-[80px] flex flex-col items-center gap-4 text-center">
          <p className="text-body1-ko text-black">
            {catalogFailed
              ? '스타일 목록을 불러오지 못했어요'
              : feed.status === 'error' && feed.message}
          </p>
          <button
            type="button"
            onClick={
              catalogFailed ? retryCatalog : feed.status === 'error' ? feed.retry : undefined
            }
            className="flex h-11 items-center text-caption-ko text-black underline"
          >
            다시 시도
          </button>
        </div>
      )}
      {posts?.length === 0 && !nextCursor && !loadingMore && !moreError && (
        <p className="mt-[80px] text-center text-body1-ko text-black">
          조건에 맞는 게시물이 없어요
        </p>
      )}

      <div className="mt-[6px] flex items-start gap-[13px] px-[13px]">
        {columns.map((column, i) => (
          <div key={i} className="flex min-w-0 flex-1 flex-col gap-[13px]">
            {column.map((post) => (
              <PostTile
                key={post.id}
                post={post}
                active={activeId === post.id}
                lastAction={activeId === post.id ? lastAction : null}
                /* ♥/📌가 떠 있을 때 누르면 닫고 피드에 그대로 머문다 */
                onOpen={() => (activeId ? setActiveId(null) : navigate(`/feed/${post.id}`))}
                onLongPress={() => handleLongPress(post)}
                onLike={() => handleLike(post)}
                onSave={() => handleSave(post)}
                onImageRatio={(ratio) => handleImageRatio(post, ratio)}
                onImageError={() => handleImageError(post)}
              />
            ))}
          </div>
        ))}
      </div>

      {/* 다음 묶음을 받을 위치 표시 (보이지 않음) */}
      <div ref={endRef} aria-hidden="true" className="h-px" />
      {loadingMore && <p className="sr-only">게시물을 더 불러오는 중</p>}
      {moreError && (
        <button
          type="button"
          onClick={() => setMoreError(false)}
          className="mx-auto mb-[24px] flex h-11 items-center text-caption-ko text-black underline"
        >
          게시물을 더 불러오지 못했어요. 다시 불러오기
        </button>
      )}

      {notice && <LoadingNotice message={notice} />}

      {/* 사진을 눌렀을 때 화면 어둡게 (누르면 닫힘). 고른 사진만 위로 */}
      {activeId && (
        <button
          type="button"
          aria-label="닫기"
          onClick={() => setActiveId(null)}
          className="fixed inset-0 z-20 bg-black/30"
        />
      )}

      {pickerPost && <FolderPicker onPick={handlePickFolder} onClose={() => setPickerPost(null)} />}

      {registering && (
        <RegistrationSheet
          onSelect={(photoUrl) => navigate('/feed/new', { state: { photoUrl } })}
          onClose={() => setRegistering(false)}
        />
      )}
    </main>
  );
}
