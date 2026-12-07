import { getClosetItems } from '@/mocks/closetItems';
import type { ClothingItem } from '@/types/clothing';
import type { FolderEntry, SavedPostSummary } from '@/types/stylemixer';

/** id로 내 옷장 옷 찾기 (코디 묶음 그림·이름 표시용). 옷장 목록은 옷장 Mock(getClosetItems)을 같이 쓴다 */
export function findMyGarment(id: string): ClothingItem | undefined {
  return getClosetItems().find((item) => item.id === id);
}

/** 코디에 쓴 옷 사진 목록 (옷장에서 찾음, 없는 옷은 null) */
export function outfitImages(garmentIds: string[]): (string | null)[] {
  return garmentIds.map((id) => findMyGarment(id)?.imageUrl ?? null);
}

/** 저장한 게시물의 작성자("@yjinny_ch")와 게시일("2026.10.06") */
export function postBylineParts(post: SavedPostSummary): { author: string; date: string } {
  return {
    author: `@${post.author.display_name ?? '알 수 없는 사용자'}`,
    date: post.created_at.slice(0, 10).replaceAll('-', '.'),
  };
}

/** 저장한 게시물의 작성자·게시일 한 줄 (예: "@yjinny_ch · 2026.10.06") */
export function postByline(post: SavedPostSummary): string {
  const { author, date } = postBylineParts(post);
  return `${author} · ${date}`;
}

/** 폴더 항목 이름 (화면 읽기·크게 보기 제목). 게시물은 작성자·게시일로 서로 구분한다 */
export function entryLabel(entry: FolderEntry): string {
  return entry.type === 'post'
    ? `저장한 게시물 ${postByline(entry.post)}`
    : entry.saved_outfit.title;
}
