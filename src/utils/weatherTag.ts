import type { WeatherTagId } from '@/constants/weatherTags';

/** 서버의 날씨 태그. 화면의 "맑음"은 `sunny`, 서버는 `clear` (피드 #87·캘린더 #99 공통) */
export type ServerWeatherTag = Exclude<WeatherTagId, 'sunny'> | 'clear';

/** 서버 → 화면. 안 골랐으면 null */
export function fromServerWeatherTag(tag: ServerWeatherTag | null): WeatherTagId | null {
  if (tag === null) return null;
  return tag === 'clear' ? 'sunny' : tag;
}

/** 화면 → 서버. 안 골랐으면 null */
export function toServerWeatherTag(tag: WeatherTagId | null): ServerWeatherTag | null {
  if (tag === null) return null;
  return tag === 'sunny' ? 'clear' : tag;
}
