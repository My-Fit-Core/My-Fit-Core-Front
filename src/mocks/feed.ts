import samplePost1 from '@/assets/images/samples/outfit-09.jpg';
import samplePost2 from '@/assets/images/samples/outfit-10.jpg';
import samplePost3 from '@/assets/images/samples/outfit-11.jpg';
import samplePost4 from '@/assets/images/samples/outfit-12.jpg';
import samplePost5 from '@/assets/images/samples/outfit-13.jpg';
import samplePost6 from '@/assets/images/samples/outfit-14.jpg';
import samplePost7 from '@/assets/images/samples/outfit-15.jpg';
import samplePost8 from '@/assets/images/samples/outfit-16.jpg';
import type { Aesthetic } from '@/apis/aesthetics';
import {
  fromServerWeatherTag,
  getFeedPage,
  setFeedPostLike,
  toServerWeatherTag,
  unsaveFeedPost,
  type FeedPostResponse,
} from '@/apis/feedPosts';
import { PURSUIT_STYLES, type PursuitStyleId } from '@/constants/pursuitStyles';
import { getClosetItems } from '@/mocks/closetItems';
import { auth } from '@/services/auth';
import type {
  FeedFilter,
  FeedItem,
  FeedPage,
  FeedPost,
  FollowWearResult,
  NewFeedPost,
} from '@/types/feed';

/*
 * 소셜 피드
 * - 로그인 설정이 있으면(auth) 실제 서버를 부른다 (Issue #87): 목록·필터·좋아요·저장 취소
 * - 데모 모드(Supabase 값 없음)는 예시 데이터 (메모리 저장소. 새로고침하면 초기화)
 * - 따라입기·게시물 올리기·내 옷장 아이템은 옷장 API 연결 전이라 아직 예시 데이터
 */

const MOCK_DELAY_MS = 300;
/* 따라입기 매칭은 오래 걸리는 작업이라 로딩 화면이 보이게 길게 */
const MATCH_DELAY_MS = 1500;

function delay<T>(value: T, ms = MOCK_DELAY_MS): Promise<T> {
  return new Promise((resolve) => setTimeout(() => resolve(value), ms));
}

const items = (postId: string, count: number): FeedItem[] =>
  Array.from({ length: count }, (_, i) => ({ id: `${postId}-item-${i + 1}` }));

/* 예시 사진과 그 사진의 실제 세로/가로 비율 (PR #58 리뷰: 저장·확대 보기를 확인할 수 있게) */
const posts: FeedPost[] = [
  ['p1', samplePost1, 1.24, 'yjinny_ch', '2026-10-06T14:32:00+09:00', 'casual', 'hot', 169, 3],
  ['p2', samplePost2, 1.33, 'mapiko_01', '2026-10-05T19:05:00+09:00', 'minimal', 'cold', 42, 2],
  ['p3', samplePost3, 1.65, 'daily_fit', '2026-10-05T08:47:00+09:00', 'feminine', 'sunny', 88, 4],
  [
    'p4',
    samplePost4,
    1.48,
    'y2k_lover',
    '2026-10-04T21:10:00+09:00',
    'y2k_vintage',
    'cloudy',
    12,
    2,
  ],
  ['p5', samplePost5, 1.7, 'layer_kim', '2026-10-03T12:20:00+09:00', 'bohemian', 'rain', 57, 3],
  ['p6', samplePost6, 1.77, 'ootd_park', '2026-10-02T17:55:00+09:00', 'casual', 'humid', 23, 1],
  [
    'p7',
    samplePost7,
    1.23,
    'snow_day',
    '2026-10-01T09:30:00+09:00',
    'office_classic',
    'snow',
    31,
    2,
  ],
  ['p8', samplePost8, 1, 'mapiko_02', '2026-09-30T22:15:00+09:00', 'street', 'hot', 9, 3],
].map(
  ([id, imageUrl, imageRatio, authorName, createdAt, style, weather, likeCount, itemCount]) => ({
    id: id as string,
    imageUrl: imageUrl as string,
    imageRatio: imageRatio as number,
    authorName: authorName as string,
    createdAt: createdAt as string,
    style: style as FeedPost['style'],
    weather: weather as FeedPost['weather'],
    likeCount: likeCount as number,
    liked: false,
    saved: false,
    items: items(id as string, itemCount as number),
  }),
);

/** 내 옷장 옷 (옷장 화면과 같은 Mock) */
function myClosetItems(): FeedItem[] {
  return getClosetItems().map(({ id, imageUrl }) => ({ id, imageUrl: imageUrl ?? undefined }));
}

function findPost(id: string): FeedPost {
  const post = posts.find((p) => p.id === id);
  if (!post) throw new Error(`게시물을 찾을 수 없어요: ${id}`);
  return post;
}

/** 서버 사진 비율을 모를 때 (사진을 읽으면 실제 비율로 바꾼다) */
export const DEFAULT_IMAGE_RATIO = 1.25;

/** 필터 조건에 맞는지 (같은 줄은 하나라도 맞으면, 비어 있으면 전체) */
function matchesFilter(post: FeedPost, filter: FeedFilter): boolean {
  return (
    (filter.weathers.length === 0 ||
      (post.weather !== undefined && filter.weathers.includes(post.weather))) &&
    (filter.styles.length === 0 || (post.style !== undefined && filter.styles.includes(post.style)))
  );
}

/** 서버 게시물 → 화면 게시물. 추구미 ID는 목록(catalog)으로 스타일 이름표로 바꾼다 */
function fromServerPost(post: FeedPostResponse, catalog: Aesthetic[] = []): FeedPost {
  const code = catalog.find(({ id }) => id === post.aesthetic_id)?.code;
  return {
    id: post.id,
    imageUrl: post.media[0]?.url,
    imageRatio: DEFAULT_IMAGE_RATIO,
    authorName: post.author.display_name ?? '작성자',
    createdAt: post.created_at,
    style: code && Object.hasOwn(PURSUIT_STYLES, code) ? (code as PursuitStyleId) : undefined,
    weather: fromServerWeatherTag(post.weather_tag),
    likeCount: post.like_count,
    liked: post.liked_by_me,
    saved: post.saved_by_me,
    items: post.linked_items.map(({ id }) => ({ id })),
  };
}

/** 스타일 필터를 쓰려면 서버 추구미 목록이 필요한지 */
export function feedNeedsCatalog(filter: FeedFilter): boolean {
  return Boolean(auth) && filter.styles.length > 0;
}

/**
 * 피드 한 묶음 (GET /feed, cursor로 이어 받기)
 * 고른 값은 줄마다 쉼표로 묶어 보낸다 (같은 줄은 하나라도, 두 줄은 둘 다, #86 4번·Issue #125).
 * 받은 묶음을 화면 규칙으로 한 번 더 거른다 (안전장치)
 */
export async function getFeedPosts(
  filter: FeedFilter,
  options: { cursor?: string; catalog?: Aesthetic[]; signal?: AbortSignal } = {},
): Promise<FeedPage> {
  if (!auth) {
    const result = posts.filter((p) => matchesFilter(p, filter));
    return delay({ items: result.map((p) => ({ ...p })), nextCursor: null });
  }

  const catalog = options.catalog ?? [];
  const aestheticIds = filter.styles.flatMap((style) => {
    const id = catalog.find(({ code }) => code === style)?.id;
    return id ? [id] : [];
  });
  /* 고른 스타일이 모두 서버 목록에 없으면 맞는 게시물이 없다 */
  if (filter.styles.length > 0 && aestheticIds.length === 0) return { items: [], nextCursor: null };
  const page = await getFeedPage({
    cursor: options.cursor,
    weatherTags: filter.weathers.map(toServerWeatherTag),
    aestheticIds,
    signal: options.signal,
  });
  return {
    items: page.items
      .map((post) => fromServerPost(post, catalog))
      .filter((post) => matchesFilter(post, filter)),
    nextCursor: page.next_cursor,
  };
}

/** 게시물 하나. 없으면 null (예정 API: GET /feed/posts/{postId}) */
export function getFeedPost(id: string): Promise<FeedPost | null> {
  const post = posts.find((p) => p.id === id);
  return delay(post ? { ...post } : null);
}

type LikeState = { id: string; liked: boolean; likeCount: number };

/**
 * 좋아요 켜기/끄기 (PUT · DELETE /feed/{postId}/like)
 * 서버는 성공만 알려 줘서(204) 개수는 지금 개수에서 1을 더하거나 뺀다
 */
export async function setPostLiked<T extends LikeState>(post: T, liked: boolean): Promise<T> {
  if (auth) {
    await setFeedPostLike(post.id, liked);
    const change = post.liked === liked ? 0 : liked ? 1 : -1;
    return { ...post, liked, likeCount: Math.max(0, post.likeCount + change) };
  }
  const stored = findPost(post.id);
  if (stored.liked !== liked) stored.likeCount += liked ? 1 : -1;
  stored.liked = liked;
  return delay({ ...post, liked, likeCount: stored.likeCount });
}

/**
 * 게시물 ID만으로 저장 끄기 (스타일믹서 폴더의 "저장 취소", Issue #128)
 * 피드에서 📌를 끄는 것과 같은 요청. 폴더에서 빼는 일은 removePostFromFolders가 한다
 */
export async function unsavePost(postId: string): Promise<void> {
  if (auth) return unsaveFeedPost(postId);
  const stored = posts.find((p) => p.id === postId);
  if (stored) stored.saved = false;
  await delay(undefined);
}

/**
 * 저장 켜기/끄기
 * - 켜기: 서버는 폴더에 넣을 때(addPostToFolder) 함께 저장한다 → 여기서는 표시만 바꾼다
 * - 끄기: DELETE /feed/{postId}/save (모든 폴더에서 빠짐)
 */
export async function setPostSaved(post: FeedPost, saved: boolean): Promise<FeedPost> {
  if (auth) {
    if (!saved) await unsaveFeedPost(post.id);
    return { ...post, saved };
  }
  const stored = findPost(post.id);
  stored.saved = saved;
  return delay({ ...post, saved });
}

/**
 * 내 옷장으로 따라입기 (예정 API: POST /feed/posts/{postId}/follow-wear)
 * Mock: 아이템이 3개 이상인 게시물은 내 옷장 앞의 옷 3개를 찾음, 아니면(옷장이 비어도) 못 찾음
 */
export function requestFollowWear(id: string): Promise<FollowWearResult> {
  const post = posts.find((p) => p.id === id);
  /* 없는 게시물은 거절된 Promise로 돌려줘서 화면의 .catch()에서 처리한다 (PR #47 리뷰) */
  if (!post) return Promise.reject(new Error(`게시물을 찾을 수 없어요: ${id}`));
  const matched = myClosetItems().slice(0, 3);
  const result: FollowWearResult =
    post.items.length >= 3 && matched.length > 0
      ? { status: 'found', items: matched }
      : { status: 'not-found' };
  return delay(result, MATCH_DELAY_MS);
}

/** 내 옷장 아이템 (예정 API: GET /closet/items — 옷장 화면과 같은 API) */
export function getMyClosetItems(): Promise<FeedItem[]> {
  return delay(myClosetItems());
}

/** 게시물 올리기 (예정 API: POST /feed/posts) */
export function createFeedPost(input: NewFeedPost): Promise<FeedPost> {
  const post: FeedPost = {
    id: `p${posts.length + 1}-${Date.now()}`,
    imageUrl: input.imageUrl,
    /* 올린 사진의 실제 세로/가로 비율. 못 읽었으면 기본 1.25 (PR #47 리뷰) */
    imageRatio: input.imageRatio ?? 1.25,
    authorName: '나',
    createdAt: new Date().toISOString(),
    style: input.style,
    weather: input.weather,
    likeCount: 0,
    liked: false,
    saved: false,
    items: myClosetItems().filter((item) => input.itemIds.includes(item.id)),
  };
  posts.unshift(post);
  return delay({ ...post });
}
