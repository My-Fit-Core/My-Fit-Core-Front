/*
 * 추구미 진단 요청 (UI 개발 전용 Mock)
 * 실제 계산은 AI·백엔드가 한다. API가 생기면 이 함수 안쪽만 실제 서버 호출로 바꾼다.
 */

export type PursuitDiagnosisResult = {
  /** 진단된 추구미 ID (PURSUIT_STYLES의 키) */
  style: string;
  /** 결과 화면에 보여 줄 코디 카드 ID 목록 (Figma 기준 9장) */
  recommendationIds: string[];
};

/** 선택한 코디 카드 ID(3~5장)를 보내고 진단 결과를 받는다. 지금은 0.5초 뒤 고정 결과(캐주얼) */
export function requestPursuitDiagnosis(selectedIds: string[]): Promise<PursuitDiagnosisResult> {
  void selectedIds;
  return new Promise((resolve) => {
    setTimeout(() => {
      resolve({
        style: 'casual',
        recommendationIds: Array.from({ length: 9 }, (_, i) => `recommend-${i + 1}`),
      });
    }, 500);
  });
}
