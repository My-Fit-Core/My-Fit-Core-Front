import type { ClothingClassification } from '@/types/clothing';

export type DetectedItem = {
  id: string;
  name: string;
  imageUrl: string;
  classification?: ClothingClassification;
};

export type ClosetMockOutcome = 'success' | 'empty' | 'error';

const MOCK_GARMENTS = [
  {
    key: 'striped-shirt',
    name: '스트라이프 셔츠',
    classification: { category: 'top', subcategory: 'shirt' },
  },
  { key: 'denim', name: '데님 팬츠', classification: { category: 'bottom', subcategory: 'jeans' } },
  {
    key: 'cardigan',
    name: '베이지 가디건',
    classification: { category: 'outerwear', subcategory: 'cardigan' },
  },
] as const;

export function createMockDetectedItems(): DetectedItem[] {
  const analysisId = crypto.getRandomValues(new Uint32Array(4)).join('-');

  // These public URLs can be stored with a saved item and survive route changes and reloads.
  return MOCK_GARMENTS.map(({ key, name, classification }) => ({
    id: `${analysisId}-${key}`,
    name,
    classification,
    imageUrl: `${import.meta.env.BASE_URL}closet-demo/${key}.png`,
  }));
}
