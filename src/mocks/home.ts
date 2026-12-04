import type { PursuitStyleId } from '@/constants/pursuitStyles';
import type { CodiRecommendation, TodayWeather } from '@/types/home';

/*
 * 홈 화면 데이터 (UI 개발 전용 Mock)
 * 날씨와 추천 코디는 백엔드에서 받는다. API가 생기면 아래 함수 안쪽만 실제 서버 호출로 바꾼다.
 * (PR 본문의 API 초안 참고)
 */

const MOCK_DELAY_MS = 400;

function delay<T>(value: T): Promise<T> {
  return new Promise((resolve) => setTimeout(() => resolve(value), MOCK_DELAY_MS));
}

/** 오늘 날씨 (예정 API: GET /weather/today). 지금은 Figma 예시 값 */
export function getTodayWeather(): Promise<TodayWeather> {
  return delay({
    condition: 'cold',
    temperature: 5,
    feelsLike: 2,
    description: '날씨가 영하로 떨어집니다',
  });
}

/** 스타일별 오늘의 추천 코디 3개 (예정 API: GET /recommendations/today?style=casual). 사진 없음 */
export function getTodayRecommendations(style: PursuitStyleId): Promise<CodiRecommendation[]> {
  return delay(
    Array.from({ length: 3 }, (_, i) => ({
      id: `${style}-codi-${i + 1}`,
      items: Array.from({ length: 3 }, (_, j) => ({ id: `${style}-codi-${i + 1}-item-${j + 1}` })),
    })),
  );
}
