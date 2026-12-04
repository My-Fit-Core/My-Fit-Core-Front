/** 날씨 종류. 공통 Icon의 weather-* 아이콘과 1:1로 대응한다 */
export type WeatherCondition =
  'sunny' | 'slightly-sunny' | 'partly-cloudy' | 'rainy' | 'snowy' | 'snowy-rainy' | 'cold';

export type TodayWeather = {
  condition: WeatherCondition;
  /** 섭씨 */
  temperature: number;
  /** 체감온도(섭씨) */
  feelsLike: number;
  description: string;
};

/** 내 옷장에 등록된 아이템 중 코디에 쓰인 것 */
export type CodiItem = { id: string; imageUrl?: string };

export type CodiRecommendation = {
  id: string;
  imageUrl?: string;
  /** 이 코디에 쓰인 내 옷장 아이템 (Figma 기준 3개) */
  items: CodiItem[];
};
