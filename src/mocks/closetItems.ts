import blackSlacksImage from '@/assets/images/closet-preview-black-slacks.png';
import creamCardiganImage from '@/assets/images/closet-preview-cream-cardigan.png';
import shirtImage from '@/assets/images/closet-preview-shirt.png';
import wideDenimImage from '@/assets/images/closet-preview-wide-denim.png';
import { CLOTHING_CATEGORIES, isClothingClassification } from '@/constants/clothingCategories';
import type { ClothingItem } from '@/types/clothing';

type ClothingEdits = Pick<ClothingItem, 'name' | 'classification' | 'thickness' | 'memo'>;

/** 시연용 초기 의류와 이번 앱 세션에서 저장한 의류를 함께 보관한다. */
let closetItems: ClothingItem[] = [
  {
    id: 'mock-striped-shirt',
    name: '스트라이프 셔츠',
    colorHex: '#B2CBD6',
    imageUrl: shirtImage,
    classification: { category: 'top', subcategory: 'shirt' },
  },
  {
    id: 'mock-wide-denim',
    name: '와이드 데님',
    colorHex: '#839AB5',
    imageUrl: wideDenimImage,
    classification: { category: 'bottom', subcategory: 'jeans' },
  },
  {
    id: 'mock-cream-cardigan',
    name: '크림 가디건',
    colorHex: '#E8D7B8',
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

export function getClosetItemById(id: string): ClothingItem | undefined {
  return closetItems.find((item) => item.id === id);
}

export function updateClosetItem(id: string, changes: ClothingEdits): boolean {
  const index = closetItems.findIndex((item) => item.id === id);
  const { classification } = changes;
  const name = changes.name.trim();
  if (
    index === -1 ||
    !name ||
    !Object.hasOwn(CLOTHING_CATEGORIES, classification.category) ||
    !isClothingClassification(classification)
  )
    return false;

  const updated = {
    ...closetItems[index],
    name,
    classification,
  };
  const memo = changes.memo?.trim();
  if (memo) updated.memo = memo;
  else delete updated.memo;

  if (CLOTHING_CATEGORIES[classification.category].supportsThickness && changes.thickness) {
    updated.thickness = changes.thickness;
  } else {
    delete updated.thickness;
  }

  closetItems = closetItems.with(index, updated);
  return true;
}

export function deleteClosetItem(id: string): boolean {
  const remaining = closetItems.filter((item) => item.id !== id);
  if (remaining.length === closetItems.length) return false;

  closetItems = remaining;
  return true;
}
