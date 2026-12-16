import type { ClothingDisplayItem } from '@/types/clothing';

/** 날씨 종류. 공통 Icon의 weather-* 아이콘과 1:1로 대응한다 */
export type WeatherCondition =
  'sunny' | 'slightly-sunny' | 'partly-cloudy' | 'rainy' | 'snowy' | 'snowy-rainy' | 'cold';

export type TodayWeather = {
  condition: WeatherCondition;
  /** 섭씨 */
  temperature: number;
  /** 체감온도(섭씨). 서버가 주지 않으면 없음 → "체감" 표시를 뺀다 */
  feelsLike?: number;
  description: string;
  /** 직접 고른 시·도로 본 날씨면 그 이름 (예: "서울"). 현재 위치 날씨면 없음 */
  regionName?: string;
};

/** 명세 RegionCode: 위치 권한을 거절한 사용자가 고르는 시·도 17개 */
export type RegionCode =
  | 'seoul'
  | 'busan'
  | 'daegu'
  | 'incheon'
  | 'gwangju'
  | 'daejeon'
  | 'ulsan'
  | 'sejong'
  | 'gyeonggi'
  | 'gangwon'
  | 'chungbuk'
  | 'chungnam'
  | 'jeonbuk'
  | 'jeonnam'
  | 'gyeongbuk'
  | 'gyeongnam'
  | 'jeju';

/** 날씨를 볼 위치: 현재 위치 좌표 또는 직접 고른 시·도 */
export type WeatherLocation = { lat: number; lon: number } | { region: RegionCode };

/** 내 옷장에 등록된 아이템 중 코디에 쓰인 것 */
export type CodiItem = { id: string; imageUrl?: string; /** 이미지 대체 텍스트 */ name?: string };

export type CodiRecommendation = {
  /** 코디 하나의 id (서버: outfits[].id) */
  id: string;
  /** 코디 전체 사진. 데모 예시에만 있다. 서버 추천은 없어서 옷 콜라주로 보여 준다 (Issue #108) */
  imageUrl?: string;
  /** 이 코디에 쓰인 내 옷장 아이템 (오른쪽 칸은 앞쪽 3개) */
  items: CodiItem[];
  /** 서버 추천 세트 id. "오늘입기"(accept)에 쓴다. 데모 예시는 없음 */
  setId?: string;
  /** 서버 추천 세트의 날짜(target_date). "오늘입기" 저장 날짜와 캘린더 이동에 쓴다 (PR #109 리뷰) */
  targetDate?: string;
  /** 서버 추천: 콜라주에 쓰는 옷 정보(분류 포함)와 옷장에서 삭제된 옷 수 */
  garments?: ClothingDisplayItem[];
  missingCount?: number;
  /** 서버 추천: 옷 사진 중 가장 먼저 만료되는 시각 (Issue #110) */
  photosExpireAt?: string;
};

/** 한 추구미의 추천 코디 묶음 + 언제까지 유효한지 (PR #109 리뷰: 만료되면 새로 받는다) */
export type TodayRecommendations = {
  codis: CodiRecommendation[];
  /** 서버 세트의 expires_at (밀리초). 데모 예시는 Infinity */
  expiresAt: number;
  /** 서버 사용자 시간대의 다음 자정 (밀리초). 데모 예시는 Infinity */
  dayEndsAt: number;
  /** 서버가 알려 준 부족한 대분류 (missing_categories). 추천이 적을 때 안내에 쓴다 */
  missingCategories?: string[];
  /** 요청한 개수(3)보다 적게 만들어졌는지 (shortfall_reasons: requested_count_not_reached) */
  fewerThanRequested?: boolean;
};
