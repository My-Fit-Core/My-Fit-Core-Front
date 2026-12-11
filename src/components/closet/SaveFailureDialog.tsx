import { useEffect, useRef } from 'react';
import Button from '@/components/common/Button';

type SaveFailureDialogProps = {
  description?: string;
  retryLabel?: string;
  retryDisabled?: boolean;
  onClose: () => void;
  onRetry: () => void;
};

export default function SaveFailureDialog({
  description,
  retryLabel = '다시 저장',
  retryDisabled,
  onClose,
  onRetry,
}: SaveFailureDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="save-failed-title"
      aria-describedby="save-failed-description"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      className="fixed inset-0 m-auto w-[calc(100%-48px)] max-w-[327px] rounded-[20px] border-0 bg-white px-5 pt-12 pb-6 text-center text-black backdrop:bg-[#262630]/32"
    >
      <h2 id="save-failed-title" className="text-subheading1-ko">
        옷장에 저장하지 못했어요
      </h2>
      <p id="save-failed-description" className="mt-8 text-body2-ko text-black/60">
        {description ?? (
          <>
            다시 저장하거나 검수 목록으로
            <br /> 돌아갈 수 있어요.
          </>
        )}
      </p>
      <div className="mt-12 grid grid-cols-2 gap-3">
        <Button variant="secondary" onClick={onClose}>
          취소
        </Button>
        <Button
          variant="secondary"
          state="selected"
          aria-pressed={undefined}
          disabled={retryDisabled}
          onClick={onRetry}
        >
          {retryLabel}
        </Button>
      </div>
    </dialog>
  );
}
