import { useContext, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { ApiError } from '@/apis/client';
import {
  deleteFeedPost,
  fromServerWeatherTag,
  getFeedPost,
  type FeedPostResponse,
} from '@/apis/feedPosts';
import FollowWearIcon from '@/assets/images/feed/follow-wear.svg?react';
import ConfirmDialog from '@/components/common/ConfirmDialog';
import Icon from '@/components/common/Icon';
import LoadingNotice from '@/components/stylemixer/LoadingNotice';
import { getClothingCategoryLabel } from '@/constants/clothingCategories';
import { PURSUIT_STYLES } from '@/constants/pursuitStyles';
import { WEATHER_TAGS } from '@/constants/weatherTags';
import { useAesthetics } from '@/hooks/useAesthetics';
import { MyProfileContext } from '@/hooks/useMyProfile';
import { earliestExpiry, usePhotoRefresh } from '@/hooks/usePhotoRefresh';
import {
  deleteMockFeedPost,
  getFeedPost as getMockFeedPost,
  isMyMockPost,
  setPostLiked,
} from '@/mocks/feed';
import type { FeedItem } from '@/types/feed';

function formatDate(createdAt: string): string {
  const date = new Date(createdAt);
  return `${date.getFullYear()}년 ${date.getMonth() + 1}월 ${date.getDate()}일`;
}

type DetailPost = {
  imageUrl?: string;
  authorName: string;
  /** 서버 게시물의 작성자. 내 계정과 같으면 삭제할 수 있다 (Issue #162) */
  authorId?: string;
  /** 데모 모드에서 내가 올린 게시물 */
  isMyMock?: boolean;
  createdAt: string;
  caption?: string;
  styleName?: string;
  weatherName?: string;
  isPrivate?: boolean;
  likeCount: number;
  liked: boolean;
  items: (FeedItem & { label?: string })[];
  /** 게시물·옷 사진 중 가장 먼저 만료되는 시각 (데모 예시는 없음, Issue #110) */
  photosExpireAt?: string;
};

type DetailState =
  | { status: 'loading' }
  | { status: 'ready'; post: DetailPost; aestheticId?: string }
  | { status: 'missing' }
  | { status: 'error'; message: string };

/** 좋아요 실패 안내를 보여 주는 시간 */
const NOTICE_MS = 2500;

function projectPost(post: FeedPostResponse): Extract<DetailState, { status: 'ready' }> {
  const weather = fromServerWeatherTag(post.weather_tag);
  return {
    status: 'ready',
    aestheticId: post.aesthetic_id,
    post: {
      imageUrl: post.media[0]?.url,
      authorName: post.author.display_name ?? '작성자',
      authorId: post.author.id,
      createdAt: post.created_at,
      caption: post.caption,
      weatherName: weather ? WEATHER_TAGS[weather] : undefined,
      isPrivate: post.visibility === 'private',
      likeCount: post.like_count,
      liked: post.liked_by_me,
      items: post.linked_items.map(({ id, category, image }) => ({
        id,
        /* 작성자가 옷 사진도 공유했으면 사진, 아니면 종류만 (BE #63) */
        imageUrl: image?.url,
        label: getClothingCategoryLabel(category),
      })),
      photosExpireAt: earliestExpiry([
        post.media[0],
        ...post.linked_items.map(({ image }) => image),
      ]),
    },
  };
}

/** 게시물 상세 (Issue #46, Figma 646:4199) */
export default function FeedPostPage() {
  const { postId = '' } = useParams();
  const { state } = useLocation();
  const fromArchive = state?.archiveKind === 'likes' || state?.archiveKind === 'posts';
  /* 삭제한 뒤 돌아갈 목록 (Issue #162) */
  const listPath = fromArchive ? `/mypage/${state.archiveKind}` : '/feed';
  // 기존 피드 목업이 발급하는 ID만 목업에서 읽는다. 아카이브 진입은 항상 서버에서 조회한다.
  const isMock = !fromArchive && /^p\d+(?:-\d+)?$/.test(postId);

  return (
    <FeedPostDetail
      key={`${postId}:${isMock}`}
      postId={postId}
      isMock={isMock}
      fromArchive={fromArchive}
      listPath={listPath}
    />
  );
}

function FeedPostDetail({
  postId,
  isMock,
  fromArchive,
  listPath,
}: {
  postId: string;
  isMock: boolean;
  fromArchive: boolean;
  listPath: string;
}) {
  const navigate = useNavigate();
  const { state } = useLocation();
  const myId = useContext(MyProfileContext)?.account.id;
  const [detail, setDetail] = useState<DetailState>({ status: 'loading' });
  const { items: aesthetics } = useAesthetics();
  const [attempt, setAttempt] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const refreshPhotos = usePhotoRefresh();
  /* 좋아요를 서버에 보내는 중 (연달아 누르면 무시) */
  const liking = useRef(false);
  /* 삭제 확인 창 (Issue #162) */
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string>();
  const deletingNow = useRef(false);
  /* 지우는 사이 다른 화면으로 갔으면 목록으로 끌고 가지 않는다 */
  const onScreen = useRef(false);
  useEffect(() => {
    onScreen.current = true;
    return () => {
      onScreen.current = false;
    };
  }, []);

  /* 실패 안내는 잠깐 보였다가 사라진다 */
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), NOTICE_MS);
    return () => clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;

    if (isMock) {
      void getMockFeedPost(postId).then((post) => {
        if (signal.aborted) return;
        setDetail(
          post
            ? {
                status: 'ready',
                post: {
                  ...post,
                  isMyMock: isMyMockPost(post),
                  styleName: post.style ? PURSUIT_STYLES[post.style] : undefined,
                  weatherName: post.weather ? WEATHER_TAGS[post.weather] : undefined,
                },
              }
            : { status: 'missing' },
        );
      });
    } else {
      void getFeedPost(postId, signal)
        .then((post) => {
          if (signal.aborted) return;
          setDetail(projectPost(post));
        })
        .catch((error: unknown) => {
          if (signal.aborted) return;
          if (error instanceof ApiError && [403, 404].includes(error.status)) {
            setDetail({ status: 'missing' });
          } else {
            setDetail({
              status: 'error',
              message:
                error instanceof ApiError && error.status === 401
                  ? '게시물을 보려면 다시 로그인해 주세요.'
                  : '게시물을 불러오지 못했어요.',
            });
          }
        });
    }

    return () => controller.abort();
  }, [attempt, isMock, postId]);

  if (detail.status === 'loading') {
    return (
      <p role="status" className="mt-[53px] text-center text-body1-ko">
        게시물을 불러오는 중이에요
      </p>
    );
  }

  if (detail.status !== 'ready') {
    return (
      <main className="mt-[53px] flex flex-col items-center gap-4 text-center">
        <p role="alert" className="text-body1-ko text-black">
          {detail.status === 'missing' ? '게시물을 찾을 수 없어요' : detail.message}
        </p>
        {detail.status === 'error' && (
          <button
            type="button"
            className="text-caption-ko text-black underline"
            onClick={() => {
              setDetail({ status: 'loading' });
              setAttempt((value) => value + 1);
            }}
          >
            다시 시도
          </button>
        )}
        {fromArchive ? (
          <button
            type="button"
            className="text-caption-ko text-black underline"
            onClick={() => navigate(-1)}
          >
            목록으로 돌아가기
          </button>
        ) : (
          <Link to="/feed" className="text-caption-ko text-black underline">
            피드로 돌아가기
          </Link>
        )}
      </main>
    );
  }

  const { post, aestheticId } = detail;
  const styleName = aestheticId
    ? aesthetics?.find(({ id }) => id === aestheticId)?.display_name
    : post.styleName;

  /* 사진 주소가 만료돼 깨졌으면 사진 주소만 새로 받는다. 좋아요·글은 그대로 (Issue #110) */
  function handlePhotoError() {
    refreshPhotos(postId, post.photosExpireAt, async (signal) => {
      const { post: fresh } = projectPost(await getFeedPost(postId, signal));
      if (signal.aborted) return;
      setDetail((current) =>
        current.status === 'ready'
          ? {
              ...current,
              post: {
                ...current.post,
                imageUrl: fresh.imageUrl,
                items: fresh.items,
                photosExpireAt: fresh.photosExpireAt,
              },
            }
          : current,
      );
    });
  }

  function setLike(liked: boolean, likeCount: number) {
    setDetail((current) =>
      current.status === 'ready'
        ? { ...current, post: { ...current.post, liked, likeCount } }
        : current,
    );
  }

  /* 좋아요: 먼저 화면에 반영하고 서버에 보낸다. 실패하면 되돌리고 안내 (Issue #87) */
  async function toggleLike() {
    if (liking.current) return;
    liking.current = true;
    const before = { id: postId, liked: post.liked, likeCount: post.likeCount };
    const liked = !post.liked;
    setLike(liked, Math.max(0, post.likeCount + (liked ? 1 : -1)));
    try {
      await setPostLiked(before, liked);
    } catch {
      setLike(before.liked, before.likeCount);
      setNotice('좋아요를 반영하지 못했어요');
    } finally {
      liking.current = false;
    }
  }

  const isMine = isMock
    ? post.isMyMock === true
    : post.authorId !== undefined && post.authorId === myId;

  /* 삭제하면 보던 목록으로 간다. 목록은 열 때 새로 받으므로 지운 게시물이 빠져 있다 (Issue #162) */
  async function handleDelete() {
    if (deletingNow.current) return;
    deletingNow.current = true;
    setDeleting(true);
    setDeleteError(undefined);
    try {
      await (isMock ? deleteMockFeedPost(postId) : deleteFeedPost(postId));
    } catch (error) {
      /* 404 = 이미 없는 게시물. 지운 것과 같다 */
      if (!(error instanceof ApiError && error.status === 404)) {
        deletingNow.current = false;
        setDeleting(false);
        setDeleteError('게시물을 삭제하지 못했어요. 다시 시도해 주세요.');
        return;
      }
    }
    if (onScreen.current) navigate(listPath, { replace: true });
  }

  return (
    <main className="flex flex-col pb-[40px]">
      <PostImage key={post.imageUrl} imageUrl={post.imageUrl} onError={handlePhotoError} />

      <div className="mt-[12px] flex items-center gap-[24px] max-[359px]:gap-[12px]">
        <button
          type="button"
          onClick={toggleLike}
          aria-pressed={post.liked}
          aria-label={`좋아요 ${post.likeCount}개`}
          className="-my-[10px] flex h-[44px] items-center gap-[6px]"
        >
          <LikeCount post={post} />
        </button>
        {/* 따라입기: 로그인 상태는 POST /mimic-jobs (Issue #120) */}
        <button
          type="button"
          onClick={() => navigate(`/feed/${postId}/follow`, { state })}
          className="-my-[10px] flex h-[44px] items-center gap-[2px] text-caption-ko whitespace-nowrap text-black"
        >
          <FollowWearIcon aria-hidden="true" width={24} height={24} />내 옷장으로 따라입기
        </button>
        {/* 내가 올린 게시물만. 캘린더 "삭제"와 같은 아이콘 (Figma에 없음, Issue #162) */}
        {isMine && (
          <button
            type="button"
            onClick={() => setConfirmingDelete(true)}
            className="-my-[10px] flex h-[44px] min-w-[44px] items-center gap-[2px] text-caption-ko whitespace-nowrap text-black"
          >
            <Icon name="delete" />
            삭제
          </button>
        )}
      </div>
      {notice && <LoadingNotice message={notice} />}
      {confirmingDelete && (
        <ConfirmDialog
          title="게시물을 삭제할까요?"
          description="삭제한 게시물은 되돌릴 수 없어요."
          confirmLabel="삭제"
          danger
          error={deleteError}
          isSubmitting={deleting}
          onConfirm={handleDelete}
          onCancel={() => {
            setConfirmingDelete(false);
            setDeleteError(undefined);
          }}
        />
      )}

      <div className="mt-[18px] flex items-baseline gap-[20px]">
        <p className="text-subheading2-ko text-black">{post.authorName}</p>
        <p className="text-caption-ko text-gray">{formatDate(post.createdAt)}</p>
      </div>
      {post.isPrivate && <p className="mt-1 text-caption-ko text-black">비공개 게시물</p>}
      {styleName && <p className="mt-[10px] text-body1-ko text-black">{styleName}</p>}
      {post.weatherName && <p className="mt-[4px] text-body1-ko text-black">{post.weatherName}</p>}
      {post.caption && (
        <p className="mt-[10px] text-body1-ko wrap-break-word whitespace-pre-wrap text-black">
          {post.caption}
        </p>
      )}

      {post.items.length > 0 && (
        <>
          <p className="mt-[16px] text-caption-ko text-black">사용된 사용자 아이템:</p>
          <ul className="mt-[7px] grid grid-cols-2 gap-x-[63px] gap-y-[21px]">
            {post.items.map((item) => (
              <LinkedItem
                key={item.id}
                imageUrl={item.imageUrl}
                label={item.label}
                onError={handlePhotoError}
              />
            ))}
          </ul>
        </>
      )}
    </main>
  );
}

/** 사용된 아이템 한 칸: 사진이 있으면 사진, 없거나 못 불러오면 회색 칸 + 종류 (BE #63) */
function LinkedItem({
  imageUrl,
  label,
  onError,
}: {
  imageUrl?: string;
  label?: string;
  onError: () => void;
}) {
  /* 못 불러온 주소. 새 주소를 받으면 다시 보여 준다 (Issue #110) */
  const [failedUrl, setFailedUrl] = useState<string>();
  return (
    <li className="flex h-[118px] items-center justify-center overflow-hidden rounded-codi bg-gray/20">
      {imageUrl && imageUrl !== failedUrl ? (
        /* 옷 누끼 사진이 잘리지 않게 칸 안에 맞춰 넣는다 (사용자 확인, PR #119) */
        <img
          src={imageUrl}
          alt={label ?? ''}
          onError={() => {
            setFailedUrl(imageUrl);
            onError();
          }}
          className="size-full object-contain p-[8px]"
        />
      ) : (
        label && <span className="text-caption-ko text-black">{label}</span>
      )}
    </li>
  );
}

function PostImage({ imageUrl, onError }: { imageUrl?: string; onError: () => void }) {
  const [failed, setFailed] = useState(false);
  return (
    <div className="mt-[12px] flex h-[361px] items-center justify-center overflow-hidden rounded-codi bg-gray/20">
      {imageUrl && !failed ? (
        <img
          src={imageUrl}
          alt="게시물 사진"
          className="size-full object-cover"
          onError={() => {
            setFailed(true);
            onError();
          }}
        />
      ) : (
        <span className="text-caption-ko text-black">이미지 준비 중</span>
      )}
    </div>
  );
}

function LikeCount({ post }: { post: Pick<DetailPost, 'liked' | 'likeCount'> }) {
  return (
    <>
      <span
        aria-hidden="true"
        className={`flex size-[24px] items-center justify-center rounded-full ${post.liked ? 'bg-black text-white' : 'text-black'}`}
      >
        <Icon name="like" size={post.liked ? 18 : 24} />
      </span>
      <span className="text-body2-ko text-gray">{post.likeCount}</span>
    </>
  );
}
