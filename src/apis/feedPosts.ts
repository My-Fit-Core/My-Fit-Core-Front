import { apiRequest } from '@/apis/client';
import type { ClothingCategoryId } from '@/constants/clothingCategories';
import type { WeatherTagId } from '@/constants/weatherTags';

export type FeedPostResponse = {
  id: string;
  author: { id: string; display_name: string | null };
  caption: string;
  aesthetic_id: string;
  weather_code: 'clear' | 'cloudy' | 'rain' | 'snow' | 'wind' | 'unknown';
  weather_tag: WeatherTagId | null;
  temperature_c: number | null;
  visibility: 'public' | 'private';
  media: { url: string; expires_at: string }[];
  linked_items: { id: string; position: number; category: Exclude<ClothingCategoryId, 'hat'> }[];
  liked_by_me: boolean;
  saved_by_me: boolean;
  like_count: number;
  created_at: string;
};

export function getFeedPost(postId: string, signal: AbortSignal) {
  return apiRequest<FeedPostResponse>(`/feed/${encodeURIComponent(postId)}`, { signal });
}

export function getFeedAestheticNames(signal: AbortSignal) {
  return apiRequest<{ items: { id: string; display_name: string }[] }>('/aesthetics', {
    auth: false,
    signal,
  });
}
