import { useEffect, useId, useRef, useState, type PointerEvent } from 'react';
import Button from '@/components/common/Button';

/** 사진 대비 비율(0~1) */
type Rect = { x: number; y: number; w: number; h: number };
type Drag = {
  mode: 'move' | 'nw' | 'ne' | 'sw' | 'se';
  startX: number;
  startY: number;
  rect: Rect;
};

const MIN_SIZE = 0.1;
const FULL: Rect = { x: 0, y: 0, w: 1, h: 1 };
const CORNERS = ['nw', 'ne', 'sw', 'se'] as const;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

function resize({ x, y, w, h }: Rect, mode: Drag['mode'], dx: number, dy: number): Rect {
  if (mode === 'move') return { x: clamp(x + dx, 0, 1 - w), y: clamp(y + dy, 0, 1 - h), w, h };
  const left = mode === 'nw' || mode === 'sw' ? clamp(x + dx, 0, x + w - MIN_SIZE) : x;
  const right = mode === 'ne' || mode === 'se' ? clamp(x + w + dx, x + MIN_SIZE, 1) : x + w;
  const top = mode === 'nw' || mode === 'ne' ? clamp(y + dy, 0, y + h - MIN_SIZE) : y;
  const bottom = mode === 'sw' || mode === 'se' ? clamp(y + h + dy, y + MIN_SIZE, 1) : y + h;
  return { x: left, y: top, w: right - left, h: bottom - top };
}

async function cropPhoto(file: File, { x, y, w, h }: Rect): Promise<File> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  try {
    const sx = Math.round(x * bitmap.width);
    const sy = Math.round(y * bitmap.height);
    const sw = Math.max(1, Math.round(w * bitmap.width));
    const sh = Math.max(1, Math.round(h * bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = sw;
    canvas.height = sh;
    const context = canvas.getContext('2d');
    if (!context) throw new Error();
    context.fillStyle = '#fff';
    context.fillRect(0, 0, sw, sh);
    context.drawImage(bitmap, sx, sy, sw, sh, 0, 0, sw, sh);
    const jpeg = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject()), 'image/jpeg', 0.92),
    );
    return new File([jpeg], file.name.replace(/\.[^.]*$/, '') + '-crop.jpg', {
      type: 'image/jpeg',
    });
  } finally {
    bitmap.close();
  }
}

type PhotoCropDialogProps = {
  file: File;
  previewUrl: string;
  onCancel: () => void;
  onCrop: (file: File) => void;
};

/** 옷 등록 사진에서 등록할 부분만 남긴다. 손가락·마우스 모두 끌어서 고른다. */
export default function PhotoCropDialog({
  file,
  previewUrl,
  onCancel,
  onCrop,
}: PhotoCropDialogProps) {
  const id = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const [rect, setRect] = useState<Rect>({ x: 0.1, y: 0.1, w: 0.8, h: 0.8 });
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const previousOverflow = document.body.style.overflow;
    dialog.showModal();
    document.body.style.overflow = 'hidden';
    return () => {
      dialog.close();
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  function startDrag(mode: Drag['mode'], event: PointerEvent<HTMLElement>) {
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { mode, startX: event.clientX, startY: event.clientY, rect };
  }

  function moveDrag(event: PointerEvent<HTMLElement>) {
    const current = drag.current;
    const frame = frameRef.current?.getBoundingClientRect();
    if (!current || !frame?.width || !frame.height) return;
    const dx = (event.clientX - current.startX) / frame.width;
    const dy = (event.clientY - current.startY) / frame.height;
    setRect(resize(current.rect, current.mode, dx, dy));
  }

  function endDrag() {
    drag.current = null;
  }

  async function handleCrop() {
    if (isSaving) return;
    setIsSaving(true);
    setError('');
    try {
      onCrop(rect === FULL ? file : await cropPhoto(file, rect));
    } catch {
      setError('사진을 자르지 못했어요. 다시 시도해 주세요.');
      setIsSaving(false);
    }
  }

  const pointerHandlers = {
    onPointerMove: moveDrag,
    onPointerUp: endDrag,
    onPointerCancel: endDrag,
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-description`}
      onCancel={(event) => {
        event.preventDefault();
        if (!isSaving) onCancel();
      }}
      className="m-0 h-dvh max-h-none w-full max-w-none border-0 bg-black p-0 text-white backdrop:bg-black"
    >
      <div className="mx-auto flex h-full max-w-[430px] flex-col px-5 pt-[max(20px,env(safe-area-inset-top))] pb-[max(24px,env(safe-area-inset-bottom))]">
        <h2 id={`${id}-title`} className="text-subheading1-ko">
          사진 자르기
        </h2>
        <p id={`${id}-description`} className="mt-2 text-caption-ko break-keep text-white/70">
          등록할 옷만 남도록 네모를 끌어서 맞춰 주세요. 옷 둘레에 여백을 조금 남겨 주세요.
        </p>
        <div className="grid min-h-0 flex-1 place-items-center py-5">
          <div ref={frameRef} className="relative touch-none select-none">
            <img
              src={previewUrl}
              alt="자를 사진"
              draggable={false}
              className="block max-h-[calc(100dvh-260px)] max-w-full"
            />
            {/* 바깥 어둡게: 사진 안에서만 보이도록 잘라 낸다 (제목·버튼은 가리지 않음) */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 overflow-hidden"
            >
              <div
                className="absolute shadow-[0_0_0_9999px_rgba(0,0,0,0.55)]"
                style={{
                  left: rect.x * 100 + '%',
                  top: rect.y * 100 + '%',
                  width: rect.w * 100 + '%',
                  height: rect.h * 100 + '%',
                }}
              />
            </div>
            <div
              role="presentation"
              {...pointerHandlers}
              onPointerDown={(event) => startDrag('move', event)}
              className="absolute cursor-move border-2 border-white"
              style={{
                left: rect.x * 100 + '%',
                top: rect.y * 100 + '%',
                width: rect.w * 100 + '%',
                height: rect.h * 100 + '%',
              }}
            >
              {CORNERS.map((corner) => (
                <span
                  key={corner}
                  aria-hidden="true"
                  {...pointerHandlers}
                  onPointerDown={(event) => startDrag(corner, event)}
                  className={[
                    'absolute grid size-11 place-items-center',
                    corner[0] === 'n' ? '-top-[22px]' : '-bottom-[22px]',
                    corner[1] === 'w' ? '-left-[22px]' : '-right-[22px]',
                  ].join(' ')}
                >
                  <span className="size-4 rounded-full border-2 border-white bg-black" />
                </span>
              ))}
            </div>
          </div>
        </div>
        {error && (
          <p role="alert" className="mb-3 text-body2-ko text-pink">
            {error}
          </p>
        )}
        <div className="grid grid-cols-3 gap-3">
          <Button variant="secondary" disabled={isSaving} onClick={onCancel}>
            취소
          </Button>
          <Button variant="secondary" disabled={isSaving} onClick={() => setRect(FULL)}>
            전체
          </Button>
          <Button
            state="selected"
            aria-pressed={undefined}
            disabled={isSaving}
            onClick={() => void handleCrop()}
          >
            {isSaving ? '자르는 중' : '완료'}
          </Button>
        </div>
      </div>
    </dialog>
  );
}
