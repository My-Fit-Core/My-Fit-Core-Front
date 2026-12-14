import { apiRequest } from '@/apis/client';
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
  linked_items: { id: string; position: number; category: Exclude<ClothingCategoryId, 'hat'> }[];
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
