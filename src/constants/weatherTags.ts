/** 게시물 날씨 태그 (피드 필터 · 게시물 올리기에서 같은 순서로 쓴다) */
export const WEATHER_TAGS = {
  hot: '더움',
  rain: '비',
  cloudy: '흐림',
  sunny: '맑음',
  cold: '추움',
  humid: '습함',
  snow: '눈',
} as const;

export type WeatherTagId = keyof typeof WEATHER_TAGS;
