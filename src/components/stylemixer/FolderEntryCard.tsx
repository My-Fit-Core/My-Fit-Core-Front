import { useState } from 'react';
import type { FolderEntry, SavedOutfit, SavedPostSummary } from '@/types/stylemixer';
import {
  entryLabel,
  postBylineParts,
  PRIVATE_POST_TEXT,
  useOutfitParts,
} from '@/utils/folderEntry';
import OutfitCollage from './OutfitCollage';

export type FolderEntryCardProps = {
  entry: FolderEntry;
  /** 누르면 같은 화면에서 크게 보기 */
  onOpen: (entry: FolderEntry) => void;
  /** 게시물 사진을 못 불러왔을 때 (주소가 만료됐으면 목록이 다시 받는다, Issue #110) */
  onImageError?: (entry: FolderEntry) => void;
};

/** 작성자·게시일 한 줄. 긴 이름만 줄바꿈되고 날짜는 끊기지 않는다 (크게 보기에서도 사용) */
export function PostByline({ post }: { post: SavedPostSummary }) {
  const { author, date } = postBylineParts(post);
  return (
    <span className="block text-black/50">
      <span className="break-all">{author}</span> ·{' '}
      <span className="whitespace-nowrap">{date}</span>
    </span>
  );
}

/** 내가 만든 코디의 옷 사진 묶음 (크게 보기에서도 사용). 로그인 상태는 옷을 받아 온 뒤 그린다 (Issue #112) */
export function SavedOutfitCollage({
  outfit,
  className,
}: {
  outfit: SavedOutfit;
  className: string;
}) {
  const parts = useOutfitParts(outfit);
  return <OutfitCollage className={className} {...parts} />;
}

/**
 * 폴더 안 항목 카드 (Figma 649:5685: 모서리 10, 높이가 제각각인 2열)
 * - 저장한 게시물: 첫 사진을 원래 비율 그대로. 사진이 없거나 깨지면 회색 3:4 상자에 "사진이 없는 게시물"
 *   + 작성자·게시일 한 줄 (여러 개여도 구분되게, PR #58 리뷰)
 * - 저장한 뒤 비공개로 바뀐 게시물: 같은 회색 3:4 상자에 "비공개 처리되었습니다"만 (Issue #79)
 * - 내가 만든 코디: 고른 옷 사진 묶음 (Figma에 없음, design-notes에 기록)
 */
export default function FolderEntryCard({ entry, onOpen, onImageError }: FolderEntryCardProps) {
  const post = entry.type === 'post' ? entry.post : undefined;
  const photo = post?.status === 'available' ? post.media[0] : undefined;
  /*
   * 사진 주소가 깨졌으면 사진 없는 게시물과 같게 보여 준다.
   * 실패는 주소별로 기억한다: 다시 받아 새 주소(만료 후 재발급)가 오면 다시 불러온다 (PR #82 리뷰)
   */
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const photoFailed = photo !== undefined && photo.url === failedUrl;

  return (
    <button
      type="button"
      aria-label={`${entryLabel(entry)} 크게 보기`}
      onClick={() => onOpen(entry)}
      className="mb-[12px] block w-full break-inside-avoid"
    >
      {post ? (
        <span className="block overflow-hidden rounded-codi bg-gray/70">
          {post.status === 'private' ? (
            <span className="flex aspect-[3/4] w-full items-center justify-center px-[8px] text-center text-caption-ko text-black/60">
              {PRIVATE_POST_TEXT}
            </span>
          ) : photo && !photoFailed ? (
            <img
              src={photo.url}
              alt=""
              onError={() => {
                setFailedUrl(photo.url);
                onImageError?.(entry);
              }}
              className="block w-full"
            />
          ) : (
            <span className="flex aspect-[3/4] w-full flex-col items-center justify-center gap-[4px] px-[8px] text-center text-caption-ko">
              <span className="text-black/60">사진이 없는 게시물</span>
              <PostByline post={post} />
            </span>
          )}
        </span>
      ) : (
        entry.type === 'saved_outfit' && (
          <SavedOutfitCollage className="aspect-square" outfit={entry.saved_outfit} />
        )
      )}
    </button>
  );
}
