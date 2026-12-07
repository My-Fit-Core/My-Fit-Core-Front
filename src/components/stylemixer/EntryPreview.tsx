import { useEffect, useRef, useState } from 'react';
import Icon from '@/components/common/Icon';
import { useFocusTrap } from '@/hooks/useFocusTrap';
import type { FolderEntry } from '@/types/stylemixer';
import { entryLabel, findMyGarment, outfitImages } from '@/utils/folderEntry';
import { PostByline } from './FolderEntryCard';
import OutfitCollage from './OutfitCollage';

export type EntryPreviewProps = {
  entry: FolderEntry;
  onClose: () => void;
};

/**
 * 폴더 안 항목 크게 보기 (Figma에 없음): 다른 화면으로 가지 않고 지금 화면 위에 띄운다
 * - 화면 어둡게 검정 30% (소셜 피드 꾹 누르기와 같은 값) + 가운데 폭 335 그림
 * - 코디는 아래에 제목과 옷 이름 목록
 * - 사진이 없거나 깨진 게시물은 회색 상자에 "사진이 없는 게시물" + 작성자·게시일 (PR #58 리뷰)
 * - 아무 곳이나 누르거나 Esc를 누르면 닫힌다
 * - 키보드: 열리면 닫기 버튼으로 포커스, Tab은 창 안에서만, 닫히면 연 카드로 돌아간다.
 *   닫기 버튼은 키보드 포커스일 때만 보인다 (터치는 아무 곳이나 눌러 닫으니 화면 디자인 그대로)
 */
export default function EntryPreview({ entry, onClose }: EntryPreviewProps) {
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
  const names =
    entry.type === 'saved_outfit'
      ? entry.saved_outfit.garment_ids.map((id) => findMyGarment(id)?.name ?? '볼 수 없는 옷')
      : [];
  const photo = entry.type === 'post' ? entry.post.media[0] : undefined;
  /* 사진 주소가 깨졌으면 사진 없는 게시물과 같게 보여 준다 */
  const [photoFailed, setPhotoFailed] = useState(false);

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label={label}
      onClick={onClose}
      className="fixed inset-0 z-20 flex items-center justify-center bg-black/30 px-5"
    >
      <div className="relative w-full max-w-[335px] overflow-hidden rounded-codi bg-white">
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
        {entry.type === 'post' ? (
          photo && !photoFailed ? (
            <img
              src={photo.url}
              alt=""
              onError={() => setPhotoFailed(true)}
              className="block max-h-[70dvh] w-full object-contain"
            />
          ) : (
            <div className="flex aspect-[3/4] w-full flex-col items-center justify-center gap-[6px] bg-gray/70 px-[16px] text-center text-body2-ko">
              <p className="text-black/60">사진이 없는 게시물</p>
              <PostByline post={entry.post} />
            </div>
          )
        ) : (
          <OutfitCollage images={outfitImages(entry.saved_outfit.garment_ids)} />
        )}
        {entry.type === 'saved_outfit' && (
          <div className="px-[14px] pt-[12px] pb-[16px]">
            <p className="text-subheading1-ko text-black">{label}</p>
            <p className="mt-[6px] text-caption-ko text-black/50">{names.join(' · ')}</p>
          </div>
        )}
      </div>
    </div>
  );
}
