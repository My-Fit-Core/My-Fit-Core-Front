import samplePost1 from '@/assets/images/samples/outfit-09.jpg';
import samplePost2 from '@/assets/images/samples/outfit-10.jpg';
import samplePost3 from '@/assets/images/samples/outfit-11.jpg';
import samplePost4 from '@/assets/images/samples/outfit-12.jpg';
import samplePost5 from '@/assets/images/samples/outfit-13.jpg';
import samplePost6 from '@/assets/images/samples/outfit-14.jpg';
import samplePost7 from '@/assets/images/samples/outfit-15.jpg';
import samplePost8 from '@/assets/images/samples/outfit-16.jpg';
import type { Aesthetic } from '@/apis/aesthetics';
import { ApiError, createIdempotencyKey } from '@/apis/client';
import {
  completeFeedMedia,
  createFeedDraft,
  createFeedMedia,
  deleteFeedPost,
  fromServerWeatherTag,
  getFeedPage,
  publishFeedPost,
  setFeedPostLike,
  toServerWeatherTag,
  unsaveFeedPost,
  type FeedPostFields,
  type FeedPostResponse,
} from '@/apis/feedPosts';
import { createMimicJob, getMimicJob } from '@/apis/mimic';
import { putSignedUpload, UPLOAD_URL_EXPIRED, type SignedUpload } from '@/apis/upload';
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
import { forgetPendingGarments, loadMyGarment } from '@/utils/folderEntry';

/*
 * 소셜 피드
 * - 로그인 설정이 있으면(auth) 실제 서버를 부른다 (Issue #87): 목록·필터·좋아요·저장 취소
 * - 데모 모드(Supabase 값 없음)는 예시 데이터 (메모리 저장소. 새로고침하면 초기화)
 * - 게시물 올리기도 서버로 (Issue #117). 따라입기는 아직 예시 데이터
 */

const MOCK_DELAY_MS = 300;
/** 데모 모드에서 내가 올린 게시물의 작성자 이름 */
const MY_MOCK_NAME = '나';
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
    imageExpiresAt: post.media[0]?.expires_at,
    imageRatio: DEFAULT_IMAGE_RATIO,
    authorName: post.author.display_name ?? '작성자',
    createdAt: post.created_at,
    style: code && Object.hasOwn(PURSUIT_STYLES, code) ? (code as PursuitStyleId) : undefined,
    weather: fromServerWeatherTag(post.weather_tag),
    likeCount: post.like_count,
    liked: post.liked_by_me,
    saved: post.saved_by_me,
    items: post.linked_items.map(({ id, image }) => ({ id, imageUrl: image?.url })),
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

/** 따라입기 실패 종류: 게시물 없음(404) · 옛 게시물이라 못 함(409 MIMIC_CONFLICT) · 그 밖의 실패 */
export class FollowWearError extends Error {
  readonly kind: 'missing' | 'unsupported' | 'failed';

  constructor(kind: FollowWearError['kind']) {
    super(kind);
    this.name = 'FollowWearError';
    this.kind = kind;
  }
}

/* 처리 중(queued·running)이면 1초마다 다시 확인. 요청부터 옷 사진 받기까지 모두 20초가 넘으면 실패로 */
const MIMIC_POLL_MS = 1000;
const MIMIC_LIMIT_MS = 20_000;

function waitFor(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    signal.throwIfAborted();
    const timer = setTimeout(resolve, ms);
    signal.addEventListener(
      'abort',
      () => {
        clearTimeout(timer);
        reject(signal.reason);
      },
      { once: true },
    );
  });
}

/**
 * 제한 시간을 요청 전체에 건다. 응답이 멈춘 따라입기 요청도 중단하고 바로 실패로 끝낸다 (PR #121 리뷰).
 * 옷 조회는 폴더 화면과 요청을 함께 쓰므로 중단하지 않고, 기다리는 것만 그만둔다
 */
function requestServerFollowWear(
  postId: string,
  options: FollowWearOptions,
): Promise<FollowWearResult> {
  const signal = AbortSignal.any([options.signal, AbortSignal.timeout(MIMIC_LIMIT_MS)]);
  const stopped = new Promise<never>((_, reject) => {
    signal.addEventListener('abort', () => reject(signal.reason), { once: true });
  });
  return Promise.race([runServerFollowWear(postId, { ...options, signal }), stopped]);
}

async function runServerFollowWear(
  postId: string,
  options: FollowWearOptions,
): Promise<FollowWearResult> {
  const { userId, accountSignal, signal, idempotencyKey } = options;
  try {
    let job = await createMimicJob(postId, idempotencyKey, signal);
    while (job.status === 'queued' || job.status === 'running') {
      await waitFor(MIMIC_POLL_MS, signal);
      job = await getMimicJob(job.id, signal);
    }
    if (job.status === 'failed') throw new FollowWearError('failed');

    /* 찾은 내 옷만 (같은 옷은 한 번). 하나도 없으면 못 찾음 화면 */
    const garmentIds = [...new Set(job.matches.flatMap(({ garment_id: id }) => (id ? [id] : [])))];
    if (job.status === 'no_match' || garmentIds.length === 0) return { status: 'not-found' };

    /* 사진·이름은 GET /garments/{id} (폴더 코디 그림과 같은 기억). 그 사이 삭제된 옷은 뺀다 */
    /* 제한 시간이 지나거나 화면을 나가면 멈춘 옷 조회를 잊는다. "다시 시도"가 같은 요청을 또 기다리지 않게 (PR #121 리뷰) */
    const forgetStuck = () => forgetPendingGarments(garmentIds, userId);
    signal.addEventListener('abort', forgetStuck, { once: true });
    const garments = await Promise.all(
      garmentIds.map((id) => loadMyGarment(id, userId, accountSignal)),
    ).finally(() => signal.removeEventListener('abort', forgetStuck));
    const items = garments.flatMap((item) =>
      item ? [{ id: item.id, imageUrl: item.imageUrl ?? undefined, name: item.name }] : [],
    );
    if (items.length === 0) return { status: 'not-found' };
    return { status: 'found', items, jobId: job.id };
  } catch (error) {
    if (error instanceof ApiError) {
      if (error.status === 404) throw new FollowWearError('missing');
      if (error.status === 409 && error.code === 'MIMIC_CONFLICT') {
        throw new FollowWearError('unsupported');
      }
    }
    throw error;
  }
}

type FollowWearOptions = {
  userId: string;
  /** 계정이 바뀌면 중단 (다른 화면과 함께 쓰는 옷 조회용) */
  accountSignal: AbortSignal;
  /** 화면을 나가거나 계정이 바뀌면 중단 (따라입기 요청용) */
  signal: AbortSignal;
  idempotencyKey: string;
};

/**
 * 내 옷장으로 따라입기
 * - 로그인 상태: POST /mimic-jobs (Issue #120). 처리 중이면 GET /mimic-jobs/{id}로 다시 확인
 * - 데모 모드(Mock): 아이템이 3개 이상인 게시물은 내 옷장 앞의 옷 3개를 찾음, 아니면(옷장이 비어도) 못 찾음
 */
export function requestFollowWear(
  id: string,
  options?: FollowWearOptions,
): Promise<FollowWearResult> {
  if (auth) {
    if (!options) return Promise.reject(new FollowWearError('failed'));
    return requestServerFollowWear(id, options);
  }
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

/** 게시물 올리기를 서버로 하는지 (로그인 상태). 데모 모드는 아래 Mock */
export const feedUploadFromServer = Boolean(auth);

/**
 * 게시물 하나를 올리는 작업 (Issue #117). 실패해서 다시 누를 때 같은 작업을 넘기면
 * 같은 중복 방지 키를 쓰고, 이미 끝난 단계(초안·사진 주소·사진 보내기·확인)는 건너뛴다.
 * 사진을 새로 고르면 새 작업을 만든다
 */
export type FeedUploadTask = {
  readonly keys: { draft: string; media: string; complete: string };
  /** 처음 초안을 만들 때 보낸 내용. 같은 키로 다시 보낼 때 같은 내용이어야 해서 기억한다 */
  draftFields?: FeedPostFields;
  postId?: string;
  mediaId?: string;
  upload?: SignedUpload;
  fileSent: boolean;
  /** 파일을 보냈는데 결과를 모름 → 다시 시도할 때 확인부터 (uploadMedia와 같은 방식) */
  sendUncertain: boolean;
  verified: boolean;
  /** 공개 요청을 보냈음. 응답을 못 받았으면 서버에서는 공개됐을 수 있다 (PR #119 리뷰) */
  publishSent: boolean;
  published: boolean;
};

export function createFeedUploadTask(): FeedUploadTask {
  return {
    keys: {
      draft: createIdempotencyKey(),
      media: createIdempotencyKey(),
      complete: createIdempotencyKey(),
    },
    fileSent: false,
    sendUncertain: false,
    verified: false,
    publishSent: false,
    published: false,
  };
}

/** 서버가 확실히 거절한 요청 (4xx 중 일시 오류·처리 중이 아닌 것) → 같은 키로 다시 보내도 소용없다 */
const isRejected = (error: unknown) =>
  error instanceof ApiError &&
  error.status >= 400 &&
  error.status < 500 &&
  error.status !== 408 &&
  error.status !== 429 &&
  error.code !== 'REQUEST_IN_PROGRESS';

/** 서버가 "파일이 아직 없음"이라고 답한 것 */
const isUploadNotFound = (error: unknown) =>
  error instanceof ApiError && error.code === 'UPLOAD_NOT_FOUND';

/** 저장소에 반영됐는지 알 수 없는 실패 (연결 끊김·일시 오류) */
const isSendUncertain = (error: unknown) =>
  !(error instanceof ApiError) ||
  error.code === 'NETWORK_ERROR' ||
  (error.code === 'UPLOAD_FAILED' && error.retryable);

/**
 * 로그인 상태 게시물 올리기: 초안 → 사진 주소 → 사진 보내기 → 확인 → 지금 입력한 내용으로 공개
 * 공개할 때 내용을 다시 보내므로, 실패 뒤 내용을 바꿔 다시 눌러도 바뀐 내용으로 올라간다
 */
export async function uploadFeedPost(
  fields: FeedPostFields,
  photo: Blob,
  task: FeedUploadTask,
  options: { shareItemImages: boolean; signal?: AbortSignal },
): Promise<string> {
  const { shareItemImages, signal } = options;
  if (!task.postId) {
    task.draftFields ??= fields;
    try {
      const draft = await createFeedDraft(task.draftFields, task.keys.draft, signal);
      task.postId = draft.id;
    } catch (error) {
      /*
       * 서버가 확실히 거절했으면(예: 삭제된 옷) 다음 시도는 새 키와 그때의 입력으로.
       * 응답을 못 받은 경우만 같은 키·같은 본문이 필요하다 (PR #119 리뷰)
       */
      if (isRejected(error)) {
        task.draftFields = undefined;
        task.keys.draft = createIdempotencyKey();
      }
      throw error;
    }
  }
  const postId = task.postId;
  const photoInfo = { content_type: photo.type, file_size: photo.size };

  async function issueUpload() {
    const { media_id: mediaId, upload } = await createFeedMedia(
      postId,
      photoInfo,
      task.keys.media,
      signal,
    );
    task.mediaId = mediaId;
    task.upload = upload;
    return upload;
  }

  if (!task.verified) {
    const upload = task.upload ?? (await issueUpload());
    const mediaId = task.mediaId;
    if (!mediaId) throw new Error('사진 업로드 ID를 확인할 수 없어요');

    /* 지난번에 보냈는지 모르면 확인부터. 파일이 없다는 답일 때만 다시 보낸다 */
    if (!task.fileSent && task.sendUncertain) {
      try {
        await completeFeedMedia(postId, mediaId, task.keys.complete, signal);
        task.fileSent = true;
        task.verified = true;
      } catch (error) {
        if (!isUploadNotFound(error)) throw error;
      }
      task.sendUncertain = false;
    }

    if (!task.fileSent) {
      try {
        try {
          await putSignedUpload(upload, photo, signal);
        } catch (error) {
          if (!(error instanceof ApiError) || error.code !== UPLOAD_URL_EXPIRED) throw error;
          await putSignedUpload(await issueUpload(), photo, signal);
        }
      } catch (error) {
        if (isSendUncertain(error)) task.sendUncertain = true;
        throw error;
      }
      task.fileSent = true;
    }

    if (!task.verified) {
      await completeFeedMedia(postId, mediaId, task.keys.complete, signal);
      task.verified = true;
    }
  }

  /* 확실히 거절된 공개 요청은 "보낸 적 없음"으로 되돌린다. 앞선 요청의 결과를 모르면 그대로 둔다 */
  const sentBefore = task.publishSent;
  task.publishSent = true;
  try {
    await publishFeedPost(postId, fields, shareItemImages, signal);
  } catch (error) {
    if (isRejected(error)) task.publishSent = sentBefore;
    throw error;
  }
  task.published = true;
  return postId;
}

/**
 * 공개하지 않고 그만둔 초안 지우기 (실패해도 조용히 넘어간다: 비공개라 남에게 보이지 않는다)
 * 공개 요청을 보냈는데 결과를 모르면 지우지 않고 남겨 둔다. 요청을 멈춰도 서버는 계속 처리할 수 있어서,
 * 비공개인 것을 확인하고 지워도 그 사이 공개된 게시물이 지워질 수 있다 (PR #119 리뷰)
 */
export function discardFeedDraft(task: FeedUploadTask) {
  const { postId } = task;
  if (!feedUploadFromServer || !postId || task.published || task.publishSent) return;
  deleteFeedPost(postId).catch(() => {});
}

/** 데모 모드에서 내가 올린 게시물인지 */
export const isMyMockPost = (post: FeedPost) => post.authorName === MY_MOCK_NAME;

/** 내가 올린 게시물 삭제 (데모 모드 Mock, Issue #162) */
export function deleteMockFeedPost(postId: string): Promise<void> {
  const index = posts.findIndex(({ id }) => id === postId);
  if (index >= 0) posts.splice(index, 1);
  return delay(undefined);
}

/** 게시물 올리기 (데모 모드 Mock) */
export function createFeedPost(input: NewFeedPost): Promise<FeedPost> {
  const post: FeedPost = {
    id: `p${posts.length + 1}-${Date.now()}`,
    imageUrl: input.imageUrl,
    /* 올린 사진의 실제 세로/가로 비율. 못 읽었으면 기본 1.25 (PR #47 리뷰) */
    imageRatio: input.imageRatio ?? 1.25,
    authorName: MY_MOCK_NAME,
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
