import { useEffect, useId, useLayoutEffect, useRef, useState, type ChangeEvent } from 'react';
import { createPortal } from 'react-dom';
import { checkPhoto } from '@/apis/upload';
import galleryImage from '@/assets/images/closet/gallery.svg';
import Button from '@/components/common/Button';
import Icon from '@/components/common/Icon';
import { prepareClosetPhoto } from '@/utils/closetPhoto';

const PHOTO_SOURCES = [
  { label: '촬영하기', source: 'camera' },
  { label: '불러오기', source: 'gallery' },
] as const;

type PhotoSource = (typeof PHOTO_SOURCES)[number]['source'];

// ponytail: 한 번에 고를 수 있는 사진 수. 한 장씩 차례로 분석하므로 많이 골라도 서버 부담은 같다
const MAX_PHOTOS = 10;

type ClosetPhotoPickerProps = {
  /** 첫 사진과 나머지(불러오기에서 여러 장 고른 경우) */
  onSelect: (file: File, rest: File[]) => void;
} & (
  | { inline: true; onClose?: never; onPickerCancel?: never }
  | { inline?: false; onClose: () => void; onPickerCancel?: () => void }
);

export default function ClosetPhotoPicker({
  inline,
  onClose,
  onPickerCancel,
  onSelect,
}: ClosetPhotoPickerProps) {
  const id = useId();
  const [source, setSource] = useState<PhotoSource | null>(null);
  const [error, setError] = useState('');
  const [isPreparing, setIsPreparing] = useState(false);
  const selection = useRef(0);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const sourcesTitle = useRef<HTMLHeadingElement>(null);
  const guideTitle = useRef<HTMLHeadingElement>(null);
  const sourceButtons = useRef<Partial<Record<PhotoSource, HTMLButtonElement | null>>>({});
  const lastSourceRef = useRef<PhotoSource>(null);
  const cameraInput = useRef<HTMLInputElement>(null);
  const galleryInput = useRef<HTMLInputElement>(null);
  const isOpen = !inline || source !== null;

  useLayoutEffect(
    () => () => {
      selection.current += 1;
    },
    [],
  );

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!isOpen || !dialog) return;
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    dialog.showModal();
    document.body.style.overflow = 'hidden';
    return () => {
      dialog.close();
      document.body.style.overflow = previousOverflow;
      if (previousFocus instanceof HTMLElement) previousFocus.focus({ preventScroll: true });
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen && !inline) return;
    const previousOption = lastSourceRef.current;
    const target = source
      ? guideTitle.current
      : (previousOption && sourceButtons.current[previousOption]) || sourcesTitle.current;
    target?.focus({ preventScroll: true });
  }, [inline, isOpen, source]);

  useEffect(() => {
    const inputs = [cameraInput.current, galleryInput.current];
    const handleCancel = () => onPickerCancel?.();
    for (const input of inputs) input?.addEventListener('cancel', handleCancel);
    return () => {
      for (const input of inputs) input?.removeEventListener('cancel', handleCancel);
    };
  }, [onPickerCancel]);

  function handleClose() {
    if (source) setSource(null);
    else onClose?.();
  }

  function handleConfirm() {
    if (!source) return;
    const input = source === 'camera' ? cameraInput : galleryInput;
    // Keep the native picker in the confirm button's user activation.
    input.current?.click();
    setSource(null);
  }

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = '';
    if (!files.length) {
      onPickerCancel?.();
      return;
    }
    const current = ++selection.current;
    const selectionUrl = window.location.href;
    // BrowserRouter can update the URL before it unmounts this picker.
    const isCurrentSelection = () =>
      current === selection.current && window.location.href === selectionUrl;
    setError('');
    setIsPreparing(true);
    // 쓸 수 없는 사진(용량 초과·형식)은 빼고 나머지로 진행한다. 모두 못 쓰면 첫 오류를 보여 준다
    const prepared: File[] = [];
    let firstError = '';
    for (const file of files.slice(0, MAX_PHOTOS)) {
      try {
        const photo = await prepareClosetPhoto(file);
        checkPhoto(photo);
        prepared.push(photo);
      } catch (cause) {
        firstError ||= cause instanceof Error ? cause.message : '사진을 다시 선택해 주세요.';
      }
      if (!isCurrentSelection()) return;
    }
    setIsPreparing(false);
    const [first, ...rest] = prepared;
    if (!first) {
      setError(firstError);
      return;
    }
    onSelect(first, rest);
  }

  const SourcesTitle = inline ? 'h1' : 'h2';
  const sources = (
    <>
      <SourcesTitle
        id={`${id}-sources`}
        ref={sourcesTitle}
        tabIndex={-1}
        className="text-subheading1-ko outline-none!"
      >
        옷 등록하기
      </SourcesTitle>
      <p
        id={`${id}-prompt`}
        className={`${inline ? 'mt-3' : 'mt-4'} text-caption-ko text-black/60`}
      >
        어떤 방법으로 등록할까요?
      </p>
      <div className={`${inline ? 'mt-7' : 'mt-8'} grid gap-3`}>
        {PHOTO_SOURCES.map(({ label, source: option }) => (
          <button
            key={option}
            ref={(button) => {
              sourceButtons.current[option] = button;
            }}
            type="button"
            disabled={isPreparing}
            onClick={() => {
              lastSourceRef.current = option;
              setError('');
              setSource(option);
            }}
            className="flex min-h-[77px] items-center gap-[11px] rounded-2xl border border-gray/40 bg-gray/10 px-[13px] text-left text-body2-ko text-black"
          >
            <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-pink/60">
              {option === 'camera' ? (
                <Icon name="camera" />
              ) : (
                <img src={galleryImage} alt="" width={24} height={24} />
              )}
            </span>
            {label}
            <Icon name="prev" size={18} className="ml-auto rotate-180" />
          </button>
        ))}
      </div>
      {isPreparing && (
        <p role="status" className="mt-3 text-body2-ko">
          사진을 준비하고 있어요.
        </p>
      )}
      {error && (
        <p role="alert" className="mt-3 text-body2-ko text-[#8b3440]">
          {error}
        </p>
      )}
    </>
  );

  return (
    <>
      {inline && <section className="mt-auto pt-14 pb-13">{sources}</section>}
      {createPortal(
        <dialog
          ref={dialogRef}
          aria-labelledby={`${id}-${source ? 'guide' : 'sources'}`}
          aria-describedby={`${id}-${source ? 'instructions' : 'prompt'}`}
          onCancel={(event) => {
            // A native file input also emits a bubbling cancel event.
            if (event.target !== event.currentTarget) return;
            event.preventDefault();
            handleClose();
          }}
          onClick={(event) => {
            if (event.target !== event.currentTarget) return;
            const rect = event.currentTarget.getBoundingClientRect();
            if (
              event.clientX < rect.left ||
              event.clientX > rect.right ||
              event.clientY < rect.top ||
              event.clientY > rect.bottom
            ) {
              handleClose();
            }
          }}
          className={[
            'fixed overflow-y-auto overscroll-contain border-0 bg-white p-0 text-black backdrop:bg-black/30',
            source
              ? 'm-auto max-h-[calc(100dvh-32px)] w-[min(311px,calc(100%-32px))] max-w-none rounded-[18px]'
              : 'inset-x-0 top-auto bottom-0 mx-auto my-0 h-[410px] max-h-[calc(100dvh-24px)] w-full max-w-none rounded-t-[24px]',
          ].join(' ')}
        >
          <input
            ref={cameraInput}
            type="file"
            accept="image/*"
            capture="environment"
            aria-label="카메라 사진"
            hidden
            onChange={handleFileChange}
          />
          <input
            ref={galleryInput}
            type="file"
            accept="image/*"
            multiple
            aria-label="갤러리 사진"
            hidden
            onChange={handleFileChange}
          />
          {source ? (
            <div className="grid gap-4 px-5 pt-7 pb-6 text-center">
              <h2
                id={`${id}-guide`}
                ref={guideTitle}
                tabIndex={-1}
                className="text-subheading1-ko outline-none!"
              >
                사진을 선택하기 전에
              </h2>
              <p id={`${id}-instructions`} className="text-body2-ko break-keep text-black/60">
                옷이 서로 겹치지 않도록 한 벌씩 펼쳐서 사진을 찍거나, 그렇게 찍은 사진을 골라
                주세요.
                <br />
                입은 사진은 하의 밑단까지 나오게 찍어 주세요.
                {source === 'gallery' && (
                  <>
                    <br />
                    불러오기는 {MAX_PHOTOS}장까지 한 번에 고를 수 있어요.
                  </>
                )}
              </p>
              <div className="grid grid-cols-2 gap-3">
                <Button variant="secondary" onClick={handleClose}>
                  취소
                </Button>
                <Button state="selected" aria-pressed={undefined} onClick={handleConfirm}>
                  확인
                </Button>
              </div>
            </div>
          ) : (
            !inline && (
              <div className="relative min-h-full px-5 pt-[70px] pb-[max(24px,env(safe-area-inset-bottom))]">
                <span
                  aria-hidden="true"
                  className="absolute top-3.5 left-1/2 h-[5px] w-[45px] -translate-x-1/2 rounded-full bg-gray/60"
                />
                {sources}
              </div>
            )
          )}
        </dialog>,
        document.body,
      )}
    </>
  );
}
