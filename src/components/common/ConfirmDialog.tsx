import { useEffect, useId, useRef } from 'react';
import type { ReactNode } from 'react';
import Button from '@/components/common/Button';

export type ConfirmDialogProps = {
  title: string;
  description?: string;
  error?: string;
  /** 제목 위 동그라미 안의 24px 아이콘 */
  icon?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  /** 삭제·탈퇴처럼 되돌리기 어려운 일이면 true (분홍 버튼) */
  danger?: boolean;
  /** 처리 중: 버튼을 누를 수 없고 창도 닫히지 않는다 */
  isSubmitting?: boolean;
  onConfirm: () => void;
  /** 취소 버튼, Esc, 창 바깥 누름 */
  onCancel: () => void;
};

/**
 * 확인 창. 열 때만 그린다: {isOpen && <ConfirmDialog ... />}
 * 디자인은 마이페이지 로그아웃 창과 같다 (폭 311, 모서리 18)
 */
export default function ConfirmDialog({
  title,
  description,
  error,
  icon,
  confirmLabel = '확인',
  cancelLabel = '취소',
  danger = false,
  isSubmitting = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const id = useId();

  /* 열려 있는 동안 뒤 화면은 스크롤되지 않고, 닫으면 연 버튼으로 포커스가 돌아간다 */
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    dialog.showModal();
    document.body.style.overflow = 'hidden';
    return () => {
      dialog.close();
      document.body.style.overflow = previousOverflow;
      if (previousFocus instanceof HTMLElement) previousFocus.focus();
    };
  }, []);

  const cancel = () => {
    if (!isSubmitting) onCancel();
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={`${id}-title`}
      aria-describedby={description ? `${id}-description` : undefined}
      onCancel={(event) => {
        event.preventDefault();
        cancel();
      }}
      /* Esc·뒤로 가기를 연달아 누르면 브라우저가 창을 강제로 닫는다. 화면 상태도 맞춘다 */
      onClose={(event) => {
        const dialog = event.currentTarget;
        if (dialog.open) return;
        if (isSubmitting) dialog.showModal();
        else onCancel();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) cancel();
      }}
      className="m-auto max-h-[calc(100dvh-32px)] w-[min(311px,calc(100vw-32px))] max-w-none overflow-y-auto rounded-[18px] border-0 bg-white p-0 text-black shadow-xl backdrop:bg-black/30"
    >
      <div
        className={`flex flex-col items-center gap-[10px] px-5 text-center break-keep ${icon ? 'pt-[18px] pb-[37px]' : 'py-7'}`}
      >
        {icon && (
          <span
            className={`flex size-10 items-center justify-center rounded-full ${danger ? 'bg-pink' : 'bg-gray/10'}`}
          >
            {icon}
          </span>
        )}
        <h2 id={`${id}-title`} className="text-subheading1-ko">
          {title}
        </h2>
        {description && (
          <p id={`${id}-description`} className="text-caption-ko">
            {description}
          </p>
        )}
        {error && (
          <p role="alert" className="text-caption-ko text-error">
            {error}
          </p>
        )}
        <div className="mt-3 grid w-full grid-cols-2 gap-3">
          <Button variant="secondary" disabled={isSubmitting} onClick={cancel}>
            {cancelLabel}
          </Button>
          <Button
            variant={danger ? 'danger' : 'primary'}
            /* 분홍은 연해서 채운 모양을 쓴다. 선택 버튼이 아니라 aria-pressed는 뺀다 */
            state={danger ? 'selected' : 'default'}
            aria-pressed={undefined}
            disabled={isSubmitting}
            onClick={onConfirm}
          >
            {confirmLabel}
          </Button>
        </div>
      </div>
    </dialog>
  );
}
