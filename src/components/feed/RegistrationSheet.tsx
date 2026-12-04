import { useEffect, useRef, type ChangeEvent } from 'react';
import Icon from '@/components/common/Icon';
import { useFocusTrap } from '@/hooks/useFocusTrap';

export type RegistrationSheetProps = {
  /** 사진을 골랐을 때 (화면에서 보여 줄 주소) */
  onSelect: (imageUrl: string) => void;
  /** 바깥을 누르거나 Esc */
  onClose: () => void;
};

/**
 * 등록할 방법 고르기 아래 창 (Figma 648:4524, 옷장 4-2 등록 창과 같은 디자인)
 * 옷장 쪽 코드가 develop에 들어오면 공통으로 합칠지 협의한다
 */
export default function RegistrationSheet({ onSelect, onClose }: RegistrationSheetProps) {
  const cameraInput = useRef<HTMLInputElement>(null);
  const galleryInput = useRef<HTMLInputElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  /* 열려 있는 동안 Tab이 창 안에서만 돌고, 닫으면 연 버튼으로 포커스가 돌아간다 (PR #47 리뷰) */
  useFocusTrap(sheetRef, true);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file || !file.type.startsWith('image/')) return;
    /* 지금은 화면에서만 보여 준다. 업로드는 API 연결 때 */
    onSelect(URL.createObjectURL(file));
  }

  const options = [
    { label: '촬영하기', icon: 'camera-add' as const, input: cameraInput },
    { label: '불러오기', icon: 'gallery-add' as const, input: galleryInput },
  ];

  return (
    <div ref={sheetRef} className="fixed inset-0 z-40 flex flex-col justify-end">
      <button
        type="button"
        aria-label="닫기"
        onClick={onClose}
        className="absolute inset-0 bg-black/30"
      />
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="registration-title"
        className="relative mx-auto w-full max-w-[430px] rounded-t-[20px] bg-white px-5 pt-[14px] pb-[120px]"
      >
        <div aria-hidden="true" className="mx-auto h-[5px] w-[45px] rounded-full bg-gray/30" />
        <h2 id="registration-title" className="mt-[53px] text-body1-ko text-black">
          등록할 방법을 선택해주세요!
        </h2>
        <p className="mt-[23px] text-caption-ko text-gray">어떤 방법으로 등록할까요?</p>
        <div className="mt-[27px] flex flex-col gap-[12px]">
          {options.map(({ label, icon, input }) => (
            <button
              key={label}
              type="button"
              onClick={() => input.current?.click()}
              className="flex h-[77px] items-center gap-[11px] rounded-box border border-gray/30 bg-gray/5 px-[13px] text-body2-ko text-black"
            >
              <span className="flex size-[44px] items-center justify-center rounded-box bg-pink/40">
                <Icon name={icon} />
              </span>
              <span className="flex-1 text-left">{label}</span>
              <Icon name="prev" className="rotate-180 text-gray" />
            </button>
          ))}
        </div>
        <input
          ref={cameraInput}
          type="file"
          accept="image/*"
          capture="environment"
          hidden
          onChange={handleFile}
        />
        <input ref={galleryInput} type="file" accept="image/*" hidden onChange={handleFile} />
      </section>
    </div>
  );
}
