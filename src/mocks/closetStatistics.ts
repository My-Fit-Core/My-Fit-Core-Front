import { getClosetItems } from '@/mocks/closetItems';
import { addDays, toDateKey } from '@/utils/calendarDate';
import { buildClosetStatistics } from '@/utils/closetStatistics';

/** 리포트 화면 시연용 기록. 캘린더 Mock에는 의류 ID가 없어 서로 연동하지 않는다. */
const WEAR_EXAMPLES = [
  { daysAgo: 2, clothingIds: ['mock-striped-shirt', 'mock-wide-denim'] },
  { daysAgo: 2, clothingIds: ['mock-striped-shirt', 'mock-wide-denim'] },
  { daysAgo: 12, clothingIds: ['mock-striped-shirt', 'mock-wide-denim'] },
  { daysAgo: 29, clothingIds: ['mock-wide-denim'] },
];

export function getClosetStatistics(today = new Date()) {
  const records = WEAR_EXAMPLES.map(({ daysAgo, clothingIds }) => ({
    wornOn: toDateKey(addDays(today, -daysAgo)),
    clothingIds,
  }));
  return buildClosetStatistics(getClosetItems(), records, today);
}
