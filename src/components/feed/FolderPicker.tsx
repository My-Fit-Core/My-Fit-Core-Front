import { useEffect, useRef, useState } from 'react';
import Button from '@/components/common/Button';
import Header from '@/components/layout/Header';
import { HeaderOptionsContext } from '@/components/layout/HeaderContext';
import NavBar from '@/components/layout/NavBar';
import FolderCard from '@/components/stylemixer/FolderCard';
import FolderCreateForm from '@/components/stylemixer/FolderCreateForm';
import { useFocusTrap } from '@/hooks/useFocusTrap';
import { getOutfitFolders } from '@/mocks/outfitFolders';
import type { OutfitFolder } from '@/types/stylemixer';

export type FolderPickerProps = {
  /** 고른 폴더 (새로 만든 폴더도 같다) */
  onPick: (folder: OutfitFolder) => void;
  /** 뒤로 가기 또는 Esc */
  onClose: () => void;
  /**
   * 있으면 폴더 목록 대신 이 안내만 보여 준다 (아직 서버에 저장할 수 없을 때, PR #82 리뷰).
   * 예: 로그인 상태에서 피드 게시물 저장(피드 API 연결 전)·따라입기 코디 저장(옷장 API 연결 전)
   */
  blockedMessage?: string;
};

/**
 * 폴더에 저장하기: 스타일믹서 폴더 목록 화면과 같은 모양 + 안내 문구
 * 지금 화면 위에 짙은 회색 반투명 + 블러로 덮어서(저장 완료 화면과 같은 값), 닫으면 보던 위치로 그대로 돌아온다
 * "새 폴더에 저장하기": 폴더 추가 화면으로 바뀌고, 저장하면 새 폴더를 고른 것으로 친다
 */
export default function FolderPicker({ onPick, onClose, blockedMessage }: FolderPickerProps) {
  const [folders, setFolders] = useState<OutfitFolder[] | null>(null);
  const [creating, setCreating] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  /* 열려 있는 동안 Tab이 화면 안에서만 돌고, 닫으면 연 버튼으로 포커스가 돌아간다 (PR #47 리뷰) */
  useFocusTrap(rootRef, true);

  useEffect(() => {
    if (blockedMessage) return;
    let active = true;
    getOutfitFolders().then((data) => {
      if (active) setFolders(data.items);
    });
    return () => {
      active = false;
    };
  }, [blockedMessage]);

  /* 새 폴더 화면에서는 폴더 목록으로, 목록에서는 닫기 */
  const goBack = creating ? () => setCreating(false) : onClose;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && goBack();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <div
      ref={rootRef}
      role="dialog"
      aria-modal="true"
      aria-label={creating ? '새 폴더에 저장하기' : '어느 폴더에 저장할까요?'}
      className="fixed inset-0 z-40 flex flex-col pb-[90px] text-left"
    >
      {/* 배경은 따로 둔다. 블러를 바깥 칸에 주면 하단 메뉴가 스크롤을 따라 움직인다 */}
      <div
        aria-hidden="true"
        className={`absolute inset-0 ${creating ? 'bg-white' : 'bg-gray/70 backdrop-blur-[6px]'}`}
      />
      <div className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain px-5">
        <HeaderOptionsContext.Provider value={{ showBack: true, onBack: goBack }}>
          <Header />
        </HeaderOptionsContext.Provider>

        {blockedMessage ? (
          <>
            <h2 className="mt-[30px] text-body1-ko text-black">어느 폴더에 저장할까요?</h2>
            <p className="mt-[120px] text-center text-caption-ko text-black/60">{blockedMessage}</p>
          </>
        ) : creating ? (
          <FolderCreateForm onCreated={onPick} />
        ) : (
          <>
            <h2 className="mt-[30px] text-body1-ko text-black">어느 폴더에 저장할까요?</h2>
            {folders === null && <p className="sr-only">폴더를 불러오는 중</p>}
            {folders?.length === 0 && (
              <p className="mt-[30px] text-body2-ko text-black">아직 폴더가 없어요</p>
            )}
            <ul className="mt-[30px] grid grid-cols-2 gap-x-[15px] gap-y-[46px]">
              {folders?.map((folder) => (
                <li key={folder.id} className="min-w-0">
                  <FolderCard folder={folder} onSelect={onPick} />
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
      {/* 폴더가 많아도 항상 보이게 목록 아래(하단 메뉴 위)에 고정 */}
      {!creating && !blockedMessage && (
        <div className="relative px-5 py-[12px]">
          <Button variant="secondary" onClick={() => setCreating(true)}>
            새 폴더에 저장하기
          </Button>
        </div>
      )}
      {/* 이미 소셜 화면이라 "소셜"을 눌러도 주소가 안 바뀐다. 메뉴를 누르면 닫는다 */}
      <div onClick={onClose}>
        <NavBar />
      </div>
    </div>
  );
}
