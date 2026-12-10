import { apiRequest } from '@/apis/client';

export type Aesthetic = { id: string; code: string; display_name: string };
export type Preference = { aesthetic_id: string; role: 'main' | 'sub' };

export async function getAesthetics(signal?: AbortSignal) {
  const { items } = await apiRequest<{ items: Aesthetic[] }>('/aesthetics', {
    auth: false,
    signal,
  });
  return items;
}

export function saveAesthetics(
  catalog: Aesthetic[],
  codes: string[],
  userId?: string,
  signal?: AbortSignal,
) {
  if (!codes.length || codes.length > 3 || new Set(codes).size !== codes.length)
    throw Error('대표 추구미 1개와 서로 다른 보조 추구미를 최대 2개 선택해 주세요.');
  const preferences = codes.map((code, index) => {
    const item = catalog.find((style) => style.code === code);
    if (!item)
      throw Error('선택한 추구미를 서버에서 찾을 수 없습니다. 다른 추구미를 선택해 주세요.');
    return { aesthetic_id: item.id, role: index === 0 ? 'main' : 'sub' };
  });
  return apiRequest<{ preferences: Preference[] }>('/me/aesthetics', {
    method: 'PUT',
    body: { preferences },
    userId,
    signal,
  });
}
