import type { DateKey } from '@/types/calendar';
import type { ClothingItem } from '@/types/clothing';
import { addDays, toDateKey } from '@/utils/calendarDate';

export type WearRecord = {
  wornOn: DateKey;
  clothingIds: readonly string[];
};

type RankedClothing = { item: ClothingItem; wearCount: number };

function rankCategory(items: RankedClothing[]) {
  function compareId(first: RankedClothing, second: RankedClothing) {
    if (first.item.id === second.item.id) return 0;
    return first.item.id < second.item.id ? -1 : 1;
  }

  const most = items
    .filter(({ wearCount }) => wearCount > 0)
    .sort((first, second) => second.wearCount - first.wearCount || compareId(first, second))
    .slice(0, 3);
  const mostIds = new Set(most.map(({ item }) => item.id));

  return {
    most,
    least: items
      .filter(({ item }) => !mostIds.has(item.id))
      .sort((first, second) => first.wearCount - second.wearCount || compareId(first, second))
      .slice(0, 3),
  };
}

export function buildClosetStatistics(
  items: readonly ClothingItem[],
  wearRecords: readonly WearRecord[],
  today: Date,
) {
  const startDate = toDateKey(addDays(today, -29));
  const endDate = toDateKey(today);
  const counts = new Map<string, number>();

  for (const { wornOn, clothingIds } of wearRecords) {
    if (wornOn < startDate || wornOn > endDate) continue;
    for (const id of new Set(clothingIds)) {
      counts.set(id, (counts.get(id) ?? 0) + 1);
    }
  }

  const tops: RankedClothing[] = [];
  const bottoms: RankedClothing[] = [];
  for (const item of items) {
    const wearCount = counts.get(item.id) ?? 0;
    if (item.classification.category === 'top') tops.push({ item, wearCount });
    if (item.classification.category === 'bottom') bottoms.push({ item, wearCount });
  }

  return {
    startDate,
    endDate,
    hasClothing: tops.length + bottoms.length > 0,
    hasWearRecords:
      tops.some(({ wearCount }) => wearCount > 0) || bottoms.some(({ wearCount }) => wearCount > 0),
    tops: rankCategory(tops),
    bottoms: rankCategory(bottoms),
  };
}
