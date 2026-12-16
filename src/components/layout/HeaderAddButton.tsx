import { useEffect, useState } from 'react';
import Button from '@/components/common/Button';
import Icon from '@/components/common/Icon';
import type { HeaderAddAction } from './HeaderContext';

/**
 * 로고 헤더에서 마이페이지 아이콘 왼쪽에 놓는 + (Figma 디지털 옷장 메인 1211:13019)
 * - 기본: 누르면 바로 onClick
 * - menu: 누르면 아래에 작은 버튼들이 세로로(간격 12) 먼저 뜬다 (Figma 649:5428, 649:5685).
 *   뒤 화면은 짙은 회색(gray 70%, Figma에 없음)이 되고, 배경·+·Esc를 누르면 닫힌다 (Issue #128)
 */
export default function HeaderAddButton({ label, onClick, menu }: HeaderAddAction) {
  const [open, setOpen] = useState(false);

  /* 열려 있는 동안 Esc로 닫고, 헤더가 화면 밖으로 밀리지 않게 스크롤을 막는다 */
  useEffect(() => {
    if (!open) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false);
    }
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  return (
    <div className="relative ml-auto size-[24px] shrink-0">
      {/* 배경: 누르면 닫히기만 하고, 뒤의 카드·NavBar는 눌리지 않는다 */}
      {open && (
        <div
          aria-hidden="true"
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-20 bg-gray/70"
        />
      )}
      {/* 아이콘 24, 누르는 영역 44. 마이페이지 아이콘과 겹치지 않게 왼쪽으로 넓힌다 */}
      <button
        type="button"
        aria-label={label}
        aria-expanded={menu ? open : undefined}
        onClick={() => (menu ? setOpen((prev) => !prev) : onClick())}
        className={`absolute -top-[10px] -right-[3px] flex size-[44px] items-center justify-end pr-[3px] ${open ? 'z-30' : ''}`}
      >
        <Icon name="add" />
      </button>
      {open && menu && (
        <div className="absolute top-full -right-[19px] z-30 flex flex-col gap-[12px]">
          {menu.map((item) => (
            <Button
              key={item.label}
              variant="secondary"
              size="short"
              onClick={() => {
                setOpen(false);
                item.onClick();
              }}
            >
              {item.label}
            </Button>
          ))}
        </div>
      )}
    </div>
  );
}
