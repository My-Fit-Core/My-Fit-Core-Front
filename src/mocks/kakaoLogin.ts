export type MockKakaoLoginResult = 'existing-user' | 'new-user' | 'failure' | 'cancel';

export const MOCK_KAKAO_LOGIN_DELAY_MS = 1000;

export function getMockKakaoLoginResult(search: string): MockKakaoLoginResult {
  const scenario = new URLSearchParams(search).get('mock');
  if (scenario === 'new-user' || scenario === 'failure' || scenario === 'cancel') return scenario;

  return 'existing-user';
}
