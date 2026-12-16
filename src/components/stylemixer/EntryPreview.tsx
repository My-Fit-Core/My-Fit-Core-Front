import { useEffect, useRef, useState } from 'react';
import EditIcon from '@/assets/images/calendar/edit.svg?react';
import Button from '@/components/common/Button';
import ConfirmDialog from '@/components/common/ConfirmDialog';
import Icon from '@/components/common/Icon';
import { useFocusTrap } from '@/hooks/useFocusTrap';
import type { FolderEntry, SavedOutfit } from '@/types/stylemixer';
import { entryLabel, PRIVATE_POST_TEXT } from '@/utils/folderEntry';
import { PostByline, SavedOutfitCollage } from './FolderEntryCard';

export type EntryPreviewProps = {
  entry: FolderEntry;
  onClose: () => void;
  /** 코디 "옷 다시 고르기" */
  onRepick: (outfit: SavedOutfit) => void;
  /** 코디 삭제 또는 게시물 저장 취소. 성공하면 부른 쪽이 크게 보기를 닫는다 */
  onRemove: (entry: FolderEntry) => Promise<void>;
  /** 게시물 사진을 못 불러왔을 때 (Issue #110) */
  onImageError?: (entry: FolderEntry) => void;
};

/**
 * 폴더 안 항목 크게 보기 (Figma에 없음): 다른 화면으로 가지 않고 지금 화면 위에 띄운다
 * - 화면 어둡게 검정 30% (소셜 피드 꾹 누르기와 같은 값) + 가운데 그림
 * - 그림은 아래 "수정" 자리(68)를 빼고 화면에 들어가는 가장 큰 크기 (네 방향 여백 최소 20px). 코디는 2:3 비율
 * - 그림 아래 "수정"(캘린더 일 상세와 같은 아이콘)을 누르면 그 자리에 작은 버튼이 나온다 (Issue #128)
 *   코디: 옷 다시 고르기 · 삭제(한 번 더 확인) / 저장한 게시물: 저장 취소(피드의 📌도 꺼진다)
 * - 제목·옷 이름은 보여 주지 않는다 (제목은 저장 때 옷 이름으로 자동으로 만든 값이라 같이 뺐다)
 * - 사진이 없거나 깨진 게시물은 3:4 회색 상자에 "사진이 없는 게시물" + 작성자·게시 시각 (PR #58 리뷰)
 * - 비공개로 바뀐 게시물은 같은 상자에 "비공개 처리되었습니다"만 (Issue #79)
 * - 아무 곳이나 누르거나 Esc를 누르면 닫힌다
 * - 키보드: 열리면 닫기 버튼으로 포커스, Tab은 창 안에서만, 닫히면 연 카드로 돌아간다.
 *   닫기 버튼은 키보드 포커스일 때만 보인다 (터치는 아무 곳이나 눌러 닫으니 화면 디자인 그대로)
 */
export default function EntryPreview({
  entry,
  onClose,
  onRepick,
  onRemove,
  onImageError,
}: EntryPreviewProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [removeError, setRemoveError] = useState<string>();
  /* 두 번 빠르게 눌러도 한 번만 (removing은 다음 그리기에야 반영되므로) */
  const removingNow = useRef(false);
  /* 삭제 확인 창이 떠 있으면 포커스는 그 창이 맡는다 */
  useFocusTrap(dialogRef, !confirming);
  /* 확인 창이 떠 있거나 지우는 중에는 크게 보기를 닫지 않는다 */
  const locked = confirming || removing;

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !locked) onClose();
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onClose, locked]);

  async function remove(failure: string) {
    if (removingNow.current) return;
    removingNow.current = true;
    setRemoving(true);
    setRemoveError(undefined);
    try {
      await onRemove(entry);
    } catch {
      setRemoveError(failure);
    } finally {
      removingNow.current = false;
      setRemoving(false);
    }
  }

  const label = entryLabel(entry);
  const post = entry.type === 'post' ? entry.post : undefined;
  const photo = post?.status === 'available' ? post.media[0] : undefined;
  /* 사진 크기가 없을 때 쓰는 상자: 화면에 들어가는 가장 큰 3:4 (여백 20px) */
  const box =
    'flex aspect-[3/4] w-[min(calc(100vw-40px),calc((100dvh-108px)*3/4))] flex-col items-center justify-center gap-[6px] bg-gray/70 px-[16px] text-center text-body2-ko';
  /*
   * 사진 주소가 깨졌으면 사진 없는 게시물과 같게 보여 준다.
   * 실패는 주소별로 기억한다: 다시 받아 새 주소(만료 후 재발급)가 오면 다시 불러온다 (PR #82 리뷰)
   */
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const photoFailed = photo !== undefined && photo.url === failedUrl;

  return (
    <>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        onClick={() => {
          if (!locked) onClose();
        }}
        className="fixed inset-0 z-20 flex flex-col items-center justify-center bg-black/30"
      >
        <div
          className={`relative overflow-hidden rounded-codi bg-white ${
            entry.type === 'post' ? '' : 'w-[min(calc(100vw-40px),calc((100dvh-108px)*2/3))]'
          }`}
        >
          <button
            type="button"
            aria-label="닫기"
            onClick={(event) => {
              event.stopPropagation();
              if (!locked) onClose();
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
                className="block max-h-[calc(100dvh-108px)] max-w-[calc(100vw-40px)] object-contain"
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

        {/* 높이를 고정해서 "수정"이 버튼으로 바뀌어도 그림이 움직이지 않는다 */}
        <div
          onClick={(event) => event.stopPropagation()}
          className="relative mt-[12px] flex h-[56px] shrink-0 items-center justify-center rounded-codi bg-white px-[16px]"
        >
          {!menuOpen ? (
            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              className="flex min-w-11 flex-col items-center gap-[3px] text-caption-ko text-black"
            >
              <EditIcon aria-hidden="true" width={24} height={24} />
              수정
            </button>
          ) : entry.type === 'saved_outfit' ? (
            <div className="flex gap-[12px]">
              <Button
                variant="secondary"
                size="short"
                className="min-w-[104px]"
                onClick={() => onRepick(entry.saved_outfit)}
              >
                옷 다시 고르기
              </Button>
              <Button variant="danger" size="short" onClick={() => setConfirming(true)}>
                삭제
              </Button>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-[4px]">
              <Button
                variant="secondary"
                size="short"
                className="min-w-[80px]"
                disabled={removing}
                onClick={() => remove('저장을 취소하지 못했어요. 다시 시도해 주세요.')}
              >
                저장 취소
              </Button>
              {removeError && (
                <p role="alert" className="text-caption-ko text-black">
                  {removeError}
                </p>
              )}
            </div>
          )}
        </div>
      </div>

      {confirming && (
        <ConfirmDialog
          title="코디를 삭제할까요?"
          description="삭제한 코디는 되돌릴 수 없어요."
          confirmLabel="삭제"
          danger
          error={removeError}
          isSubmitting={removing}
          onConfirm={() => remove('코디를 삭제하지 못했어요. 다시 시도해 주세요.')}
          onCancel={() => {
            setConfirming(false);
            setRemoveError(undefined);
          }}
        />
      )}
    </>
  );
}
