import type { CalendarRecord } from '@/types/calendar';

/**
 * 다시 받은 목록에서 사진 주소만 옮긴다 (Issue #110). 순서·글은 그대로 두어 보던 위치가 바뀌지 않고,
 * 다시 받는 사이 지운 기록이 되살아나지 않는다
 */
export function renewRecordPhotos(
  current: CalendarRecord[],
  fresh: CalendarRecord[],
): CalendarRecord[] {
  return current.map((record) => {
    const match = fresh.find(({ id }) => id === record.id);
    if (!match?.source || !record.source) return record;
    return {
      ...record,
      imageUrl: match.imageUrl,
      source: { ...record.source, photo: match.source.photo },
    };
  });
}
