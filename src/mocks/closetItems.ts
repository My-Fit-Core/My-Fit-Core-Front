import blackSlacksImage from '@/assets/images/closet-preview-black-slacks.png';
import creamCardiganImage from '@/assets/images/closet-preview-cream-cardigan.png';
import shirtImage from '@/assets/images/closet-preview-shirt.png';
import wideDenimImage from '@/assets/images/closet-preview-wide-denim.png';
import type { ClothingItem } from '@/types/clothing';

/** 시연용 초기 의류와 이번 앱 세션에서 저장한 의류를 함께 보관한다. */
let closetItems: ClothingItem[] = [
  {
    id: 'mock-striped-shirt',
    name: '스트라이프 셔츠',
    imageUrl: shirtImage,
    classification: { category: 'top', subcategory: 'shirt' },
  },
  {
    id: 'mock-wide-denim',
    name: '와이드 데님',
    imageUrl: wideDenimImage,
    classification: { category: 'bottom', subcategory: 'jeans' },
  },
  {
    id: 'mock-cream-cardigan',
    name: '크림 가디건',
    imageUrl: creamCardiganImage,
    classification: { category: 'outerwear', subcategory: 'cardigan' },
  },
  {
    id: 'mock-black-slacks',
    name: '블랙 슬랙스',
    imageUrl: blackSlacksImage,
    classification: { category: 'bottom', subcategory: 'slacks' },
  },
];

export function getClosetItems(): readonly ClothingItem[] {
  return closetItems;
}

export function addClosetItems(items: ClothingItem[]): void {
  const savedItems = new Map(items.map((item) => [item.id, item]));
  closetItems = [...savedItems.values(), ...closetItems.filter(({ id }) => !savedItems.has(id))];
}
