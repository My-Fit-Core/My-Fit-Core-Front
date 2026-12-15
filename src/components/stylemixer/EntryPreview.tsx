import { useEffect, useRef, useState } from 'react';
import Icon from '@/components/common/Icon';
import { useFocusTrap } from '@/hooks/useFocusTrap';
import type { FolderEntry } from '@/types/stylemixer';
import { entryLabel, PRIVATE_POST_TEXT } from '@/utils/folderEntry';
import { PostByline, SavedOutfitCollage } from './FolderEntryCard';

export type EntryPreviewProps = {
  entry: FolderEntry;
  onClose: () => void;
  /** 게시물 사진을 못 불러왔을 때 (Issue #110) */
  onImageError?: (entry: FolderEntry) => void;
};

/**
 * 폴더 안 항목 크게 보기 (Figma에 없음): 다른 화면으로 가지 않고 지금 화면 위에 띄운다
 * - 화면 어둡게 검정 30% (소셜 피드 꾹 누르기와 같은 값) + 가운데 그림
 * - 그림은 화면에 들어가는 가장 큰 크기 (네 방향 여백 최소 20px). 코디는 2:3 비율
 * - 제목·옷 이름은 보여 주지 않는다 (제목은 저장 때 옷 이름으로 자동으로 만든 값이라 같이 뺐다)
 * - 사진이 없거나 깨진 게시물은 3:4 회색 상자에 "사진이 없는 게시물" + 작성자·게시 시각 (PR #58 리뷰)
 * - 비공개로 바뀐 게시물은 같은 상자에 "비공개 처리되었습니다"만 (Issue #79)
 * - 아무 곳이나 누르거나 Esc를 누르면 닫힌다
 * - 키보드: 열리면 닫기 버튼으로 포커스, Tab은 창 안에서만, 닫히면 연 카드로 돌아간다.
 *   닫기 버튼은 키보드 포커스일 때만 보인다 (터치는 아무 곳이나 눌러 닫으니 화면 디자인 그대로)
 */
export default function EntryPreview({ entry, onClose, onImageError }: EntryPreviewProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  useFocusTrap(dialogRef, true);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const label = entryLabel(entry);
  const post = entry.type === 'post' ? entry.post : undefined;
  const photo = post?.status === 'available' ? post.media[0] : undefined;
  /* 사진 크기가 없을 때 쓰는 상자: 화면에 들어가는 가장 큰 3:4 (여백 20px) */
  const box =
    'flex aspect-[3/4] w-[min(calc(100vw-40px),calc((100dvh-40px)*3/4))] flex-col items-center justify-center gap-[6px] bg-gray/70 px-[16px] text-center text-body2-ko';
  /*
   * 사진 주소가 깨졌으면 사진 없는 게시물과 같게 보여 준다.
   * 실패는 주소별로 기억한다: 다시 받아 새 주소(만료 후 재발급)가 오면 다시 불러온다 (PR #82 리뷰)
   */
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const photoFailed = photo !== undefined && photo.url === failedUrl;

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label={label}
      onClick={onClose}
      className="fixed inset-0 z-20 flex items-center justify-center bg-black/30"
    >
      <div
        className={`relative overflow-hidden rounded-codi bg-white ${
          entry.type === 'post' ? '' : 'w-[min(calc(100vw-40px),calc((100dvh-40px)*2/3))]'
        }`}
      >
        <button
          type="button"
          aria-label="닫기"
          onClick={(event) => {
            event.stopPropagation();
            onClose();
          }}
          className="absolute top-[4px] right-[4px] z-10 flex size-11 items-center justify-center opacity-0 outline-none focus-visible:opacity-100"
        >
          <Icon name="delete" />
        </button>
        {post ? (
          post.status === 'private' ? (
            <div className={box}>
              <p className="text-black/60">{PRIVATE_POST_TEXT}</p>
            </div>
          ) : photo && !photoFailed ? (
            <img
              src={photo.url}
              alt=""
              onError={() => {
                setFailedUrl(photo.url);
                onImageError?.(entry);
              }}
              className="block max-h-[calc(100dvh-40px)] max-w-[calc(100vw-40px)] object-contain"
            />
          ) : (
            <div className={box}>
              <p className="text-black/60">사진이 없는 게시물</p>
              <PostByline post={post} />
            </div>
          )
        ) : (
          entry.type === 'saved_outfit' && (
            <SavedOutfitCollage className="aspect-[2/3]" outfit={entry.saved_outfit} />
          )
        )}
      </div>
    </div>
  );
}
