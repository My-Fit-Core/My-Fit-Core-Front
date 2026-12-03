import { useEffect, useRef, useState } from 'react';
import Icon from '@/components/common/Icon';
import { useFocusTrap } from '@/hooks/useFocusTrap';
import { getStyleFolders, type StyleFolder } from '@/mocks/styleFolders';

export type FolderPickerSheetProps = {
  /** 폴더를 고르면 바로 저장 (추가 설정 없음) */
  onPick: (folder: StyleFolder) => void;
  /** 바깥을 누르거나 Esc */
  onClose: () => void;
};

/**
 * 폴더에 저장하기: 스타일믹서 폴더 고르는 아래 창 (Figma에 없음, 등록 방법 아래 창과 같은 모양)
 */
export default function FolderPickerSheet({ onPick, onClose }: FolderPickerSheetProps) {
  const [folders, setFolders] = useState<StyleFolder[] | null>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  /* 열려 있는 동안 Tab이 창 안에서만 돌고, 닫으면 연 버튼으로 포커스가 돌아간다 (PR #47 리뷰) */
  useFocusTrap(sheetRef, true);

  useEffect(() => {
    let active = true;
    getStyleFolders().then((data) => {
      if (active) setFolders(data);
    });
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => {
      active = false;
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  return (
    <div ref={sheetRef} className="fixed inset-0 z-40 flex flex-col justify-end">
      <button
        type="button"
        aria-label="닫기"
        onClick={onClose}
        className="absolute inset-0 bg-black/30"
      />
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="folder-picker-title"
        className="relative mx-auto w-full max-w-[430px] rounded-t-[20px] bg-white px-5 pt-[14px] pb-[120px]"
      >
        <div aria-hidden="true" className="mx-auto h-[5px] w-[45px] rounded-full bg-gray/30" />
        <h2 id="folder-picker-title" className="mt-[40px] text-body1-ko text-black">
          어느 폴더에 저장할까요?
        </h2>
        <p className="mt-[12px] text-caption-ko text-gray">스타일믹서 폴더에 바로 저장돼요</p>

        {folders === null && <p className="sr-only">폴더를 불러오는 중</p>}
        {folders?.length === 0 && (
          <p className="mt-[27px] text-body2-ko text-black">아직 폴더가 없어요</p>
        )}
        <ul className="mt-[27px] flex flex-col gap-[12px]">
          {folders?.map((folder) => (
            <li key={folder.id}>
              <button
                type="button"
                onClick={() => onPick(folder)}
                className="flex h-[56px] w-full items-center gap-[11px] rounded-box border border-gray/30 bg-gray/5 px-[13px] text-body2-ko text-black"
              >
                <Icon name="archive" />
                <span className="flex-1 text-left">{folder.name}</span>
                <span className="text-caption-ko text-gray">
                  {folder.postIds.length + folder.styles.length}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
