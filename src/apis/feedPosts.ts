import { apiRequest } from '@/apis/client';
import type { SignedUpload } from '@/apis/upload';
import type { ClothingCategoryId } from '@/constants/clothingCategories';
import type { WeatherTagId } from '@/constants/weatherTags';

/** 서버의 날씨 태그. 화면의 "맑음"은 `sunny`, 서버는 `clear` (Issue #87) */
export type ServerWeatherTag = Exclude<WeatherTagId, 'sunny'> | 'clear';

export type FeedPostResponse = {
  id: string;
  author: { id: string; display_name: string | null };
  caption: string;
  aesthetic_id: string;
  weather_code: 'clear' | 'cloudy' | 'rain' | 'snow' | 'wind' | 'unknown';
  weather_tag: ServerWeatherTag | null;
  temperature_c: number | null;
  visibility: 'public' | 'private';
  media: { url: string; expires_at: string }[];
  /**
   * 게시물에 연결된 옷 (옷장 8종 모두, 모자 포함). image는 작성자가 옷 사진도 공유했을 때만 온다
   * (BE #63, FE #86 5번)
   */
  linked_items: {
    id: string;
    position: number;
    category: ClothingCategoryId;
    image?: { url: string; expires_at: string } | null;
  }[];
  liked_by_me: boolean;
  saved_by_me: boolean;
  like_count: number;
  created_at: string;
};

export type FeedPageResponse = { items: FeedPostResponse[]; next_cursor: string | null };

/** 서버 날씨 태그 → 화면 날씨 태그 */
export function fromServerWeatherTag(tag: ServerWeatherTag | null): WeatherTagId | undefined {
  if (tag === null) return undefined;
  return tag === 'clear' ? 'sunny' : tag;
}

/** 화면 날씨 태그 → 서버 날씨 태그 */
export function toServerWeatherTag(tag: WeatherTagId): ServerWeatherTag {
  return tag === 'sunny' ? 'clear' : tag;
}

export function getFeedPost(postId: string, signal: AbortSignal) {
  return apiRequest<FeedPostResponse>(`/feed/${encodeURIComponent(postId)}`, { signal });
}

/** 공개 피드 한 묶음. 날씨·추구미는 지금 하나씩만 거를 수 있다 (#86 3번) */
export function getFeedPage(
  options: {
    cursor?: string;
    /** 고른 날씨 (여러 개면 쉼표로 묶어 보낸다, 하나라도 맞으면) */
    weatherTags?: ServerWeatherTag[];
    /** 고른 추구미 id (여러 개면 쉼표로 묶어 보낸다, 하나라도 맞으면) */
    aestheticIds?: string[];
    signal?: AbortSignal;
  } = {},
) {
  return apiRequest<FeedPageResponse>('/feed', {
    query: {
      cursor: options.cursor,
      limit: 20,
      weather_tag: options.weatherTags?.length ? options.weatherTags.join(',') : undefined,
      aesthetic_id: options.aestheticIds?.length ? options.aestheticIds.join(',') : undefined,
    },
    signal: options.signal,
  });
}

/** 좋아요 켜기·끄기 (같은 요청을 여러 번 보내도 결과는 같다) */
export function setFeedPostLike(postId: string, liked: boolean) {
  return apiRequest<void>(`/feed/${encodeURIComponent(postId)}/like`, {
    method: liked ? 'PUT' : 'DELETE',
  });
}

/** 저장 취소. 그 게시물이 들어 있던 모든 폴더에서 빠진다 (저장은 폴더에 넣을 때 함께 된다) */
export function unsaveFeedPost(postId: string) {
  return apiRequest<void>(`/feed/${encodeURIComponent(postId)}/save`, { method: 'DELETE' });
}

/*
 * 게시물 올리기 (Issue #117). 서버 순서:
 * 비공개 초안 POST /feed → 사진 올릴 주소 POST /feed/{id}/media → 사진 PUT
 * → 확인 POST …/complete-upload → 공개 PATCH /feed/{id}
 * POST 세 개는 Idempotency-Key 필수 (같은 키 + 같은 내용이면 같은 결과, 다른 내용이면 409)
 */

/** 게시물 글·추구미·날씨·연결할 내 옷 (명세 FeedPostCreate·FeedPostPatch의 공통 부분) */
export type FeedPostFields = {
  caption: string;
  aesthetic_id: string;
  weather_tag: ServerWeatherTag;
  /** 내 옷장 옷 1~10개 (순서 = 표시 순서) */
  garment_ids: string[];
};

/** POST /feed: 비공개 초안 만들기 */
export function createFeedDraft(
  fields: FeedPostFields,
  idempotencyKey: string,
  signal?: AbortSignal,
) {
  return apiRequest<FeedPostResponse>('/feed', {
    method: 'POST',
    body: { ...fields, visibility: 'private' },
    idempotencyKey,
    signal,
  });
}

/** POST /feed/{id}/media: 게시물 사진을 올릴 주소 받기 */
export function createFeedMedia(
  postId: string,
  photo: { content_type: string; file_size: number },
  idempotencyKey: string,
  signal?: AbortSignal,
) {
  return apiRequest<{ media_id: string; upload: SignedUpload }>(
    `/feed/${encodeURIComponent(postId)}/media`,
    { method: 'POST', body: photo, idempotencyKey, signal },
  );
}

/** POST /feed/{id}/media/{mediaId}/complete-upload: 올린 사진을 서버가 확인 (공개 전환은 아님) */
export function completeFeedMedia(
  postId: string,
  mediaId: string,
  idempotencyKey: string,
  signal?: AbortSignal,
) {
  return apiRequest<FeedPostResponse>(
    `/feed/${encodeURIComponent(postId)}/media/${encodeURIComponent(mediaId)}/complete-upload`,
    { method: 'POST', idempotencyKey, signal },
  );
}

/**
 * PATCH /feed/{id}: 지금 입력한 내용으로 바꾸면서 공개로 전환
 * (확인된 사진과 연결된 옷이 있어야 한다. 없으면 409 FEED_CONFLICT)
 */
export function publishFeedPost(
  postId: string,
  fields: FeedPostFields,
  shareItemImages: boolean,
  signal?: AbortSignal,
) {
  return apiRequest<FeedPostResponse>(`/feed/${encodeURIComponent(postId)}`, {
    method: 'PATCH',
    /* 옷 사진도 공유할 때만 share_item_images (서버가 피드용으로 복사, BE #63) */
    body: {
      ...fields,
      visibility: 'public',
      ...(shareItemImages ? { share_item_images: true } : {}),
    },
    signal,
  });
}

/** DELETE /feed/{id}: 내 게시물 지우기 (공개하지 않고 그만둔 초안 포함). 이미 지운 것을 다시 지워도 성공한다 */
export function deleteFeedPost(postId: string) {
  return apiRequest<unknown>(`/feed/${encodeURIComponent(postId)}`, { method: 'DELETE' });
}
