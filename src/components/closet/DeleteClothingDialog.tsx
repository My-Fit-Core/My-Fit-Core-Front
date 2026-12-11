import { useEffect, useRef } from 'react';
import Button from '@/components/common/Button';

type DeleteClothingDialogProps = {
  onClose: () => void;
  onDelete: () => void;
  pending?: boolean;
  error?: string;
};

export default function DeleteClothingDialog({
  onClose,
  onDelete,
  pending = false,
  error,
}: DeleteClothingDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const previouslyFocused = document.activeElement;
    const previousOverflow = document.body.style.overflow;

    dialog.showModal();
    document.body.style.overflow = 'hidden';
    return () => {
      dialog.close();
      document.body.style.overflow = previousOverflow;
      if (previouslyFocused instanceof HTMLElement) previouslyFocused.focus();
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="delete-clothing-title"
      aria-describedby="delete-clothing-description"
      onCancel={(event) => {
        event.preventDefault();
        if (!pending) onClose();
      }}
      onClick={(event) => {
        if (pending || event.target !== event.currentTarget) return;
        const { left, right, top, bottom } = event.currentTarget.getBoundingClientRect();
        const { clientX, clientY } = event;
        if (clientX < left || clientX > right || clientY < top || clientY > bottom) onClose();
      }}
      className="fixed inset-0 m-auto w-[calc(100%-48px)] max-w-[327px] rounded-[20px] border-0 bg-white text-center text-black backdrop:bg-[#262630]/32"
    >
      <div className="flex min-h-[267px] flex-col px-5 pt-16 pb-6">
        <h2 id="delete-clothing-title" className="text-subheading1-ko">
          이 옷을 삭제할까요?
        </h2>
        <p
          id="delete-clothing-description"
          className="mx-auto mt-6 max-w-40 text-body2-ko text-black/60"
        >
          삭제하면 옷장에서 이 옷이 사라져요.
        </p>
        {error && (
          <p role="alert" className="mt-3 text-body2-ko text-error">
            {error}
          </p>
        )}
        <div className="mt-auto grid grid-cols-2 gap-3 pt-5">
          <Button variant="secondary" onClick={onClose} disabled={pending}>
            취소
          </Button>
          <Button
            variant="secondary"
            state="selected"
            aria-pressed={undefined}
            onClick={onDelete}
            disabled={pending}
          >
            {pending ? '삭제 중…' : '삭제하기'}
          </Button>
        </div>
      </div>
    </dialog>
  );
}
