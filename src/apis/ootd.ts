import { apiRequest } from '@/apis/client';
import type { ServerWeatherTag } from '@/utils/weatherTag';

/*
 * 착용 기록(OOTD) API (Issue #99). 명세: Ootd · OotdPage · OotdPatch (운영 d42ad4d 기준)
 * 화면에서 쓰지 않는 값(날씨 스냅샷 등)은 타입에서 뺐다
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
  /** 이 기록에서 입은 옷. 사진만 있는 기록은 빈 배열. unavailable = 옷장에서 삭제된 옷 (Issue #164) */
  item_snapshot: { garment_id: string; unavailable: boolean }[];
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

/**
 * 사진만 있는 새 기록 (#86 6번). 옷 목록은 빈 배열이고 검증된 사진이 꼭 있어야 한다.
 * 미래 날짜는 서버가 거절한다 (422)
 */
export type OotdPhotoCreate = {
  worn_on: string;
  garment_ids: [];
  photo_upload_id: string;
  note: string | null;
  rating: number | null;
  weather_tag: ServerWeatherTag | null;
  aesthetic_id: string | null;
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

/** 새 기록. 같은 키와 본문으로 다시 보내면 처음 만든 기록을 돌려준다 */
export function createOotd(body: OotdPhotoCreate, idempotencyKey: string) {
  return apiRequest<Ootd>('/ootd', { method: 'POST', body, idempotencyKey });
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
