import { getClosetItems } from '@/mocks/closetItems';
import type { ClothingItem } from '@/types/clothing';
import type { FolderEntry, SavedOutfit } from '@/types/stylemixer';

/** id로 내 옷장 옷 찾기 (코디 묶음 그림·이름 표시용). 옷장 목록은 옷장 Mock(getClosetItems)을 같이 쓴다 */
export function findMyGarment(id: string): ClothingItem | undefined {
  return getClosetItems().find((item) => item.id === id);
}

/**
 * 코디에 쓴 옷 (옷장에서 찾음)과, 옷장에서 삭제되어 볼 수 없는 옷의 개수
 * 볼 수 없는 옷 = 서버가 알려 준 unavailable_garment_ids 또는 옷장에서 찾지 못한 ID.
 * 빼 버리면 코디에서 말없이 사라지니 개수를 세어 "삭제된 옷" 자리로 보여 준다 (PR #54 리뷰)
 */
export function outfitParts(outfit: SavedOutfit): {
  garments: ClothingItem[];
  missingCount: number;
} {
  const garments: ClothingItem[] = [];
  let missingCount = 0;
  for (const id of outfit.garment_ids) {
    const item = outfit.unavailable_garment_ids.includes(id) ? undefined : findMyGarment(id);
    if (item) garments.push(item);
    else missingCount += 1;
  }
  return { garments, missingCount };
}

/** 폴더 항목 이름 (화면 읽기·크게 보기 제목) */
export function entryLabel(entry: FolderEntry): string {
  return entry.type === 'post' ? '저장한 게시물' : entry.saved_outfit.title;
}
