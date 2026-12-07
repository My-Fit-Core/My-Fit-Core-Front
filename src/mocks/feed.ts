import samplePost1 from '@/assets/images/samples/outfit-09.jpg';
import samplePost2 from '@/assets/images/samples/outfit-10.jpg';
import samplePost3 from '@/assets/images/samples/outfit-11.jpg';
import samplePost4 from '@/assets/images/samples/outfit-12.jpg';
import samplePost5 from '@/assets/images/samples/outfit-13.jpg';
import samplePost6 from '@/assets/images/samples/outfit-14.jpg';
import samplePost7 from '@/assets/images/samples/outfit-15.jpg';
import samplePost8 from '@/assets/images/samples/outfit-16.jpg';
import { getClosetItems } from '@/mocks/closetItems';
import type { FeedFilter, FeedItem, FeedPost, FollowWearResult, NewFeedPost } from '@/types/feed';

/*
 * 소셜 피드 (UI 개발 전용 Mock, 메모리 저장소. 새로고침하면 초기화)
 * API가 생기면 아래 함수 안쪽만 바꾼다. 예정 API는 각 함수 주석 참고.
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

/** 피드 목록 (예정 API: GET /feed/posts?weather=hot,cold&style=casual) */
export function getFeedPosts(filter: FeedFilter): Promise<FeedPost[]> {
  const result = posts.filter(
    (p) =>
      (filter.weathers.length === 0 || filter.weathers.includes(p.weather)) &&
      (filter.styles.length === 0 || filter.styles.includes(p.style)),
  );
  return delay(result.map((p) => ({ ...p })));
}

/** 게시물 하나. 없으면 null (예정 API: GET /feed/posts/{postId}) */
export function getFeedPost(id: string): Promise<FeedPost | null> {
  const post = posts.find((p) => p.id === id);
  return delay(post ? { ...post } : null);
}

/** 좋아요 켜기/끄기 (예정 API: PUT · DELETE /feed/posts/{postId}/like) */
export function setPostLiked(id: string, liked: boolean): Promise<FeedPost> {
  const post = findPost(id);
  if (post.liked !== liked) post.likeCount += liked ? 1 : -1;
  post.liked = liked;
  return delay({ ...post });
}

/** 폴더에 저장 켜기/끄기 (예정 API: PUT · DELETE /feed/posts/{postId}/save) */
export function setPostSaved(id: string, saved: boolean): Promise<FeedPost> {
  const post = findPost(id);
  post.saved = saved;
  return delay({ ...post });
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
