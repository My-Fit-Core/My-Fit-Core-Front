import type { WearReport, WearReportCard } from '@/apis/closet';
import { getClosetItems } from '@/mocks/closetItems';
import { addDays, toDateKey } from '@/utils/calendarDate';

const exampleCounts = new Map([
  ['mock-striped-shirt', 3],
  ['mock-wide-denim', 4],
]);

export function getDemoWearReport(today = new Date()): WearReport {
  const items = getClosetItems();

  function getGroup(category: WearReportCard['category']): WearReport['top'] {
    const cards = items
      .filter((item) => item.classification.category === category)
      .map<WearReportCard>((item) => ({
        garment_id: item.id,
        name: item.name,
        category,
        subcategory: item.classification.subcategory,
        wear_count: exampleCounts.get(item.id) ?? 0,
        // Demo images are local assets and do not require signed URL renewal.
        image: item.imageUrl ? { url: item.imageUrl, expires_at: '9999-12-31T00:00:00Z' } : null,
      }));
    const compareIds = (a: WearReportCard, b: WearReportCard) =>
      a.garment_id.localeCompare(b.garment_id);

    return {
      registered_count: cards.length,
      most_worn: cards
        .toSorted((a, b) => b.wear_count - a.wear_count || compareIds(a, b))
        .slice(0, 3),
      least_worn: cards
        .toSorted((a, b) => a.wear_count - b.wear_count || compareIds(a, b))
        .slice(0, 3),
    };
  }

  return {
    period: { start_date: toDateKey(addDays(today, -29)), end_date: toDateKey(today) },
    top: getGroup('top'),
    bottom: getGroup('bottom'),
  };
}
