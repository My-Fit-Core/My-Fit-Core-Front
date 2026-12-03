import { findMyGarment } from '@/mocks/closetItems';
import type { FolderEntry } from '@/types/stylemixer';

/** 코디에 쓴 옷 사진 목록 (옷장에서 찾음, 없는 옷은 null) */
export function outfitImages(garmentIds: string[]): (string | null)[] {
  return garmentIds.map((id) => findMyGarment(id)?.imageUrl ?? null);
}

/** 폴더 항목 이름 (화면 읽기·크게 보기 제목) */
export function entryLabel(entry: FolderEntry): string {
  return entry.type === 'post' ? '저장한 게시물' : entry.saved_outfit.title;
}
