import { useEffect, useRef, useState } from 'react';
import Button from '@/components/common/Button';
import Icon from '@/components/common/Icon';

export type AddMenuProps = {
  /** + 아래에 뜨는 버튼 글자 (예: 폴더 추가, 코디 추가) */
  actionLabel: string;
  onSelect: () => void;
  className?: string;
};

/**
 * + 아이콘을 누르면 아래에 작은 버튼 하나가 뜬다 (Figma 649:5428, 649:5685)
 * - 버튼: 공통 Button secondary short. Figma처럼 오른쪽 끝을 + 아이콘보다 19px 바깥에 둔다
 * - 바깥을 누르거나 Esc를 누르면 닫힌다
 */
export default function AddMenu({ actionLabel, onSelect, className }: AddMenuProps) {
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
    <div ref={rootRef} className={['relative', className].filter(Boolean).join(' ')}>
      {/* 아이콘 24, 누르는 영역 44 (음수 여백으로 아이콘 위치는 그대로) */}
      <button
        type="button"
        aria-label={actionLabel}
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className="-m-[10px] flex size-[44px] items-center justify-center"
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
            onSelect();
          }}
        >
          {actionLabel}
        </Button>
      )}
    </div>
  );
}
