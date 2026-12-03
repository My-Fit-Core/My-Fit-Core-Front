import { getClosetItems } from '@/mocks/closetItems';
import type { ClothingItem } from '@/types/clothing';
import type { FolderEntry } from '@/types/stylemixer';

/** id로 내 옷장 옷 찾기 (코디 묶음 그림·이름 표시용). 옷장 목록은 옷장 Mock(getClosetItems)을 같이 쓴다 */
export function findMyGarment(id: string): ClothingItem | undefined {
  return getClosetItems().find((item) => item.id === id);
}

/** 코디에 쓴 옷 사진 목록 (옷장에서 찾음, 없는 옷은 null) */
export function outfitImages(garmentIds: string[]): (string | null)[] {
  return garmentIds.map((id) => findMyGarment(id)?.imageUrl ?? null);
}

/** 폴더 항목 이름 (화면 읽기·크게 보기 제목) */
export function entryLabel(entry: FolderEntry): string {
  return entry.type === 'post' ? '저장한 게시물' : entry.saved_outfit.title;
}
