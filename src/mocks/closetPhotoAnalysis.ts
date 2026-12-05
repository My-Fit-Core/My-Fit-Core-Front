import { getClothingSubcategoryLabel } from '@/constants/clothingCategories';
import type { ClothingClassification, ClothingItem } from '@/types/clothing';

export type DetectedItem = {
  id: string;
  name: string;
  imageUrl: string;
  colorHex?: ClothingItem['colorHex'];
  classification?: ClothingClassification;
};

export type ClosetMockOutcome = 'success' | 'empty' | 'error';

const MOCK_GARMENTS = [
  {
    key: 'striped-shirt',
    colorHex: '#B2CBD6',
    classification: { category: 'top', subcategory: 'shirt' },
  },
  {
    key: 'denim',
    colorHex: '#839AB5',
    classification: { category: 'bottom', subcategory: 'jeans' },
  },
  {
    key: 'cardigan',
    colorHex: '#E8D7B8',
    classification: { category: 'outerwear', subcategory: 'cardigan' },
  },
] as const;

export function createMockDetectedItems(): DetectedItem[] {
  const analysisId = crypto.getRandomValues(new Uint32Array(4)).join('-');

  // 시연용 순번은 한 번의 검출 결과에서만 부여한다.
  const countsBySubcategory = new Map<string, number>();

  // Public URLs remain valid after the registration preview URL is released.
  return MOCK_GARMENTS.map(({ key, colorHex, classification }) => {
    const subcategoryKey = `${classification.category}/${classification.subcategory}`;
    const count = (countsBySubcategory.get(subcategoryKey) ?? 0) + 1;
    countsBySubcategory.set(subcategoryKey, count);
    return {
      id: `${analysisId}-${key}`,
      name: `${getClothingSubcategoryLabel(classification)}${count}`,
      colorHex,
      classification,
      imageUrl: `${import.meta.env.BASE_URL}closet-demo/${key}.png`,
    };
  });
}
