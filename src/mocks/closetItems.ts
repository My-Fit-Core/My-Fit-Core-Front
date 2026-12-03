import shirtImage from '@/assets/images/closet-preview-shirt.png';
import cardiganImage from '@/assets/images/stylemixer/cream-cardigan.png';
import slacksImage from '@/assets/images/stylemixer/black-slacks.png';
import denimImage from '@/assets/images/stylemixer/wide-denim.png';
import type { ClothingItem } from '@/types/clothing';

/*
 * 내 옷장 옷 (UI 개발 전용 Mock). 스타일믹서 옷 선택에서 쓴다.
 * 그림은 Figma "코디에 사용할 옷"(925:16340)의 예시 옷. 실제 사용자 옷이 아니다.
 * 옷장 목록 API가 연결되면 그것으로 바꾼다.
 */
const MY_GARMENTS: ClothingItem[] = [
  {
    id: 'garment-stripe-shirt',
    name: '스트라이프 셔츠',
    imageUrl: shirtImage,
    classification: { category: 'top', subcategory: 'shirt' },
  },
  {
    id: 'garment-wide-denim',
    name: '와이드 데님',
    imageUrl: denimImage,
    classification: { category: 'bottom', subcategory: 'jeans' },
  },
  {
    id: 'garment-cream-cardigan',
    name: '크림 가디건',
    imageUrl: cardiganImage,
    classification: { category: 'outerwear', subcategory: 'cardigan' },
  },
  {
    id: 'garment-black-slacks',
    name: '블랙 슬랙스',
    imageUrl: slacksImage,
    classification: { category: 'bottom', subcategory: 'slacks' },
  },
];

const MOCK_DELAY_MS = 300;

/** 내 옷장 옷 목록 */
export function getMyGarments(): Promise<ClothingItem[]> {
  return new Promise((resolve) =>
    setTimeout(() => resolve(MY_GARMENTS.map((item) => ({ ...item }))), MOCK_DELAY_MS),
  );
}

/** id로 옷 찾기 (코디 묶음 그림 등 화면 표시용, 바로 돌려줌) */
export function findMyGarment(id: string): ClothingItem | undefined {
  return MY_GARMENTS.find((item) => item.id === id);
}
