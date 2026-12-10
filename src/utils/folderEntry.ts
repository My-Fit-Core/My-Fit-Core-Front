import { getClosetItems } from '@/mocks/closetItems';
import type { ClothingItem } from '@/types/clothing';
import type { FolderEntry, SavedOutfit, SavedPostSummary } from '@/types/stylemixer';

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

const pad = (n: number) => String(n).padStart(2, '0');

/**
 * 저장한 게시물의 작성자("@yjinny_ch")와 게시 시각("2026.10.06 14:32", 휴대폰 시간대 기준)
 * 같은 사람이 같은 날 올린 게시물도 구분되게 시각까지 보여 준다 (PR #58 리뷰)
 */
export function postBylineParts(post: SavedPostSummary): { author: string; date: string } {
  const d = new Date(post.created_at);
  return {
    author: `@${post.author.display_name ?? '알 수 없는 사용자'}`,
    date: Number.isNaN(d.getTime())
      ? post.created_at
      : `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`,
  };
}

/** 저장한 게시물의 작성자·게시 시각 한 줄 (예: "@yjinny_ch · 2026.10.06 14:32") */
export function postByline(post: SavedPostSummary): string {
  const { author, date } = postBylineParts(post);
  return `${author} · ${date}`;
}

/** 비공개로 바뀐 게시물 칸에 보여 줄 문구 (작성자·게시일은 서버가 주지 않는다) */
export const PRIVATE_POST_TEXT = '비공개 처리되었습니다';

/** 폴더 항목 이름 (화면 읽기·크게 보기 제목). 게시물은 작성자·게시일로 서로 구분한다 */
export function entryLabel(entry: FolderEntry): string {
  if (entry.type === 'saved_outfit') return entry.saved_outfit.title;
  return entry.post.status === 'private'
    ? `저장한 게시물, ${PRIVATE_POST_TEXT}`
    : `저장한 게시물 ${postByline(entry.post)}`;
}
