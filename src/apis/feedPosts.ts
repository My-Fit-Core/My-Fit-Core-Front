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
  linked_items: { id: string; position: number; category: string }[];
  liked_by_me: boolean;
  saved_by_me: boolean;
  like_count: number;
  created_at: string;
};
