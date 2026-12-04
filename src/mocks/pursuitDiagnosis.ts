import type { PursuitPreferences } from '@/types/pursuit';

/*
 * 추구미 진단 (UI 개발 전용 Mock)
 * - 코디 사진은 백엔드가 보관하고, 프론트는 받은 주소(imageUrl)를 AICodiCard로 보여 준다.
 * - 고른 코디에 점수를 매겨 대표·보조 추구미를 정하는 일은 AI·백엔드가 한다.
 * API가 생기면 아래 두 함수 안쪽만 실제 서버 호출로 바꾼다. (PR #40 본문의 API 초안 참고)
 */

/** 코디 사진 한 장. 사진 주소가 아직 없으면 카드는 회색 칸으로 보인다 */
export type CodiImage = {
  id: string;
  imageUrl?: string;
};

export type PursuitDiagnosisResult = PursuitPreferences & {
  /** 결과 화면에 보여 줄 추천 코디 (Figma 기준 9장) */
  recommendations: CodiImage[];
};

const MOCK_DELAY_MS = 500;

function delay<T>(value: T): Promise<T> {
  return new Promise((resolve) => setTimeout(() => resolve(value), MOCK_DELAY_MS));
}

/** 진단용 코디 목록 (예정 API: GET /onboarding/diagnosis-cards). 지금은 사진 없는 15장 */
export function getDiagnosisCards(): Promise<CodiImage[]> {
  return delay(Array.from({ length: 15 }, (_, i) => ({ id: `codi-${i + 1}` })));
}

/**
 * 고른 코디(3~5장)로 진단 요청 (예정 API: POST /onboarding/diagnosis).
 * 지금은 고정 결과: 대표 casual, 보조 minimal·y2k_vintage,추천 코디 9장(사진 없음)
 */
export function requestPursuitDiagnosis(
  selectedCardIds: string[],
): Promise<PursuitDiagnosisResult> {
  void selectedCardIds;
  return delay({
    primaryStyle: 'casual',
    secondaryStyles: ['minimal', 'y2k_vintage'],
    recommendations: Array.from({ length: 9 }, (_, i) => ({ id: `rec-${i + 1}` })),
  });
}
