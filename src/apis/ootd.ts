import { apiRequest } from '@/apis/client';
import type { ServerWeatherTag } from '@/utils/weatherTag';

/*
 * 착용 기록(OOTD) API (Issue #99). 명세: Ootd · OotdPage · OotdPatch (운영 d42ad4d 기준)
 * 화면에서 쓰지 않는 값(옷 ID·날씨 스냅샷 등)은 타입에서 뺐다
 */

export type Ootd = {
  id: string;
  /** 'YYYY-MM-DD' */
  worn_on: string;
  created_at: string;
  version: number;
  note: string | null;
  rating: number | null;
  weather_tag: ServerWeatherTag | null;
  aesthetic_id: string | null;
  /** 5분짜리 서명 주소. 사진이 없으면 null */
  photo: { url: string; expires_at: string } | null;
};

type OotdPage = { items: Ootd[]; next_cursor: string | null };

/** 고칠 값만 보낸다. 빠진 값은 서버가 그대로 둔다 */
export type OotdPatch = {
  expected_version: number;
  note?: string | null;
  rating?: number | null;
  weather_tag?: ServerWeatherTag | null;
  aesthetic_id?: string | null;
  /** 새로 올린 사진. null이면 사진 지우기 */
  photo_upload_id?: string | null;
};

/** 한 번에 받는 최대 개수 (명세 최대 100) */
const PAGE_LIMIT = 100;

/**
 * 기간 안의 기록 전부 (from·to 포함). 다음 페이지가 없을 때까지 이어서 받는다
 * 서버 순서는 날짜 최근순, 같은 날은 최근 기록 먼저
 */
export async function listOotd(from: string, to: string, signal?: AbortSignal) {
  const items: Ootd[] = [];
  let cursor: string | undefined;
  do {
    const page: OotdPage = await apiRequest<OotdPage>('/ootd', {
      query: { from, to, limit: PAGE_LIMIT, cursor },
      signal,
    });
    items.push(...page.items);
    cursor = page.next_cursor ?? undefined;
  } while (cursor);
  return items;
}

export function getOotd(id: string, signal?: AbortSignal) {
  return apiRequest<Ootd>(`/ootd/${encodeURIComponent(id)}`, { signal });
}

export function patchOotd(id: string, body: OotdPatch) {
  return apiRequest<Ootd>(`/ootd/${encodeURIComponent(id)}`, { method: 'PATCH', body });
}

/** 삭제. 다시 불러도 204 (명세). 실패해서 다시 보낼 때는 같은 키를 쓴다 */
export function deleteOotd(id: string, idempotencyKey: string) {
  return apiRequest<void>(`/ootd/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    idempotencyKey,
    expectedStatus: 204,
  });
}
