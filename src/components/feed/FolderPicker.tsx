import { useEffect, useRef, useState } from 'react';
import Button from '@/components/common/Button';
import Header from '@/components/layout/Header';
import { HeaderOptionsContext } from '@/components/layout/HeaderContext';
import NavBar from '@/components/layout/NavBar';
import FolderCard from '@/components/stylemixer/FolderCard';
import FolderCreateForm from '@/components/stylemixer/FolderCreateForm';
import LoadingNotice from '@/components/stylemixer/LoadingNotice';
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
 * 빈 화면 안내 상자: 헤더 아래부터 목록 칸 끝(고정 버튼 위)까지의 가운데 (Issue #87, Figma에 없음)
 * 짙은 회색 배경 위라 글자만 두면 안 보여서 "폴더를 불러오고 있어요"와 같은 303×67 흰 상자 + body1.
 * 테두리는 초록 페이드 글로우(초록 버튼 안쪽 그림자와 같은 색을 바깥으로) + 안쪽 초록 페이드 (사용자 결정). onClick이 있으면 누를 수 있는 버튼이 된다
 */
function NoticeBox({ children, onClick }: { children: string; onClick?: () => void }) {
  const box =
    'flex h-[67px] w-[303px] max-w-full items-center justify-center rounded-codi border border-green bg-white px-3 text-center break-keep whitespace-pre-line text-body1-ko text-black shadow-[0_0_6px_1px_rgb(206_243_204/0.5)] inset-shadow-[0_0_14px_4px_var(--color-green)]';
  return (
    <div className="pointer-events-none absolute inset-x-5 top-[100px] bottom-0 flex items-center justify-center">
      {onClick ? (
        <button type="button" onClick={onClick} className={`pointer-events-auto ${box}`}>
          {children}
        </button>
      ) : (
        <p role="status" className={box}>
          {children}
        </p>
      )}
    </div>
  );
}

/**
 * 폴더에 저장하기: 스타일믹서 폴더 목록 화면과 같은 모양 + 안내 문구
 * 지금 화면 위에 짙은 회색 반투명 + 블러로 덮어서(저장 완료 화면과 같은 값), 닫으면 보던 위치로 그대로 돌아온다
 * "새 폴더에 저장하기": 폴더 추가 화면으로 바뀌고, 저장하면 새 폴더를 고른 것으로 친다
 */
export default function FolderPicker({ onPick, onClose, blockedMessage }: FolderPickerProps) {
  const [folders, setFolders] = useState<OutfitFolder[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [creating, setCreating] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  /* 열려 있는 동안 Tab이 화면 안에서만 돌고, 닫으면 연 버튼으로 포커스가 돌아간다 (PR #47 리뷰) */
  useFocusTrap(rootRef, true);

  useEffect(() => {
    if (blockedMessage) return;
    let active = true;
    getOutfitFolders()
      .then((data) => active && setFolders(data.items))
      /* 못 받아도 "새 폴더에 저장하기"는 쓸 수 있게 둔다 (Issue #87) */
      .catch(() => active && setLoadFailed(true));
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
            <NoticeBox>{blockedMessage}</NoticeBox>
          </>
        ) : creating ? (
          <FolderCreateForm onCreated={onPick} />
        ) : (
          <>
            <h2 className="mt-[30px] text-body1-ko text-black">어느 폴더에 저장할까요?</h2>
            {/* 서버가 느려서(5~7초) 받는 동안 안내 (스타일믹서와 같은 상자) */}
            {folders === null && !loadFailed && <LoadingNotice message="폴더를 불러오고 있어요" />}
            {loadFailed && <NoticeBox>폴더를 불러오지 못했어요</NoticeBox>}
            {/* 누르면 "새 폴더에 저장하기"와 같이 폴더 추가 화면으로 */}
            {folders?.length === 0 && (
              <NoticeBox onClick={() => setCreating(true)}>
                새 폴더를 만들어 저장해 보세요
              </NoticeBox>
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
