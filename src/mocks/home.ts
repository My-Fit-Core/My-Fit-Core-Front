import sampleCodi1 from '@/assets/images/samples/outfit-01.jpg';
import sampleCodi2 from '@/assets/images/samples/outfit-02.jpg';
import sampleCodi3 from '@/assets/images/samples/outfit-03.jpg';
import sampleCodi4 from '@/assets/images/samples/outfit-04.jpg';
import sampleCodi5 from '@/assets/images/samples/outfit-05.jpg';
import sampleCodi6 from '@/assets/images/samples/outfit-06.jpg';
import sampleCodi7 from '@/assets/images/samples/outfit-07.jpg';
import sampleCodi8 from '@/assets/images/samples/outfit-08.jpg';
import { PURSUIT_STYLES, type PursuitStyleId } from '@/constants/pursuitStyles';
import { getClosetItems } from '@/mocks/closetItems';
import type { CodiRecommendation, TodayWeather } from '@/types/home';

/*
 * 홈 화면 데이터 (UI 개발 전용 Mock)
 * 날씨와 추천 코디는 백엔드에서 받는다. API가 생기면 아래 함수 안쪽만 실제 서버 호출로 바꾼다.
 * (PR 본문의 API 초안 참고)
 */

const MOCK_DELAY_MS = 400;

/* 추천 코디 예시 사진. 스타일마다 다른 3장이 보이게 돌려 쓴다 (PR #58 리뷰: 오늘입기 사진 채움 확인용) */
const SAMPLE_CODI_IMAGES = [
  sampleCodi1,
  sampleCodi2,
  sampleCodi3,
  sampleCodi4,
  sampleCodi5,
  sampleCodi6,
  sampleCodi7,
  sampleCodi8,
];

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

/**
 * 스타일별 오늘의 추천 코디 3개 (예정 API: GET /recommendations/today?style=casual)
 * 코디에 쓰인 옷은 내 옷장 옷(옷장 화면과 같은 Mock)에서 3개씩 돌려 고른다.
 * "추가 스타일링"에서 이 옷들을 미리 선택해 두므로 실제 옷장 옷 ID여야 한다
 */
export function getTodayRecommendations(style: PursuitStyleId): Promise<CodiRecommendation[]> {
  const offset = Object.keys(PURSUIT_STYLES).indexOf(style) * 3;
  const closet = getClosetItems();
  return delay(
    Array.from({ length: 3 }, (_, i) => ({
      id: `${style}-codi-${i + 1}`,
      imageUrl: SAMPLE_CODI_IMAGES[(offset + i) % SAMPLE_CODI_IMAGES.length],
      items: Array.from({ length: Math.min(3, closet.length) }, (_, j) => {
        const item = closet[(offset + i + j) % closet.length];
        return { id: item.id, imageUrl: item.imageUrl ?? undefined };
      }),
    })),
  );
}
