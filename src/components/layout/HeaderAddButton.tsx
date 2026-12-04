import { useEffect, useRef, useState } from 'react';
import Button from '@/components/common/Button';
import Icon from '@/components/common/Icon';
import type { HeaderAddAction } from './HeaderContext';

/**
 * 로고 헤더에서 마이페이지 아이콘 왼쪽에 놓는 + (Figma 디지털 옷장 메인 1211:13019)
 * - 기본: 누르면 바로 onClick
 * - menu: 누르면 아래에 작은 버튼(label)이 먼저 뜬다 (Figma 649:5428, 649:5685).
 *   바깥을 누르거나 Esc를 누르면 닫힌다
 */
export default function HeaderAddButton({ label, onClick, menu = false }: HeaderAddAction) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function handlePointerDown(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false);
    }
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative ml-auto size-[24px] shrink-0">
      {/* 아이콘 24, 누르는 영역 44. 마이페이지 아이콘과 겹치지 않게 왼쪽으로 넓힌다 */}
      <button
        type="button"
        aria-label={label}
        aria-expanded={menu ? open : undefined}
        onClick={() => (menu ? setOpen((prev) => !prev) : onClick())}
        className="absolute -top-[10px] -right-[3px] flex size-[44px] items-center justify-end pr-[3px]"
      >
        <Icon name="add" />
      </button>
      {open && (
        <Button
          variant="secondary"
          size="short"
          className="absolute top-full -right-[19px] z-10"
          onClick={() => {
            setOpen(false);
            onClick();
          }}
        >
          {label}
        </Button>
      )}
    </div>
  );
}
