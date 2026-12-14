import { useEffect, useRef, type ChangeEvent } from 'react';
import Icon from '@/components/common/Icon';
import { useFocusTrap } from '@/hooks/useFocusTrap';
import { prepareClosetPhoto } from '@/utils/closetPhoto';

export type RegistrationSheetProps = {
  /** 사진을 골랐을 때 (화면에서 보여 줄 주소) */
  onSelect: (imageUrl: string) => void;
  /** 바깥을 누르거나 Esc (화면 읽기 프로그램은 창 안 "닫기") */
  onClose: () => void;
};

/**
 * 등록할 방법 고르기 아래 창 (Figma 648:4524, 옷장 4-2 등록 창과 같은 디자인)
 * 옷장 쪽 코드가 develop에 들어오면 공통으로 합칠지 협의한다
 * 포커스는 창(dialog) 안에서만 돈다. 배경은 눌러서만 닫고, 키보드는 Esc·창 안 숨은 "닫기" 버튼
 * 화면이 낮으면 창 안에서 스크롤 (지역 창 RegionSheet와 같게, PR #85 리뷰 · Issue #87)
 */
export default function RegistrationSheet({ onSelect, onClose }: RegistrationSheetProps) {
  const cameraInput = useRef<HTMLInputElement>(null);
  const galleryInput = useRef<HTMLInputElement>(null);
  const sheetRef = useRef<HTMLElement>(null);
  /* 열려 있는 동안 Tab이 창 안에서만 돌고, 닫으면 연 버튼으로 포커스가 돌아간다 (PR #47 리뷰) */
  useFocusTrap(sheetRef, true);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  async function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file) return;
    /*
     * 아이폰 HEIC 사진은 서버(jpeg·png·webp만)와 일부 브라우저가 못 읽어서 옷장 등록(#106)처럼 JPEG로 바꾼다.
     * 형식을 알 수 없는 파일도 HEIC인지 안을 들여다본다. 바꾸지 못하면 원래 파일 그대로 (Issue #117)
     */
    let photo: File = file;
    try {
      photo = await prepareClosetPhoto(file);
    } catch {
      if (!file.type.startsWith('image/')) return;
    }
    onSelect(URL.createObjectURL(photo));
  }

  const options = [
    { label: '촬영하기', icon: 'camera-add' as const, input: cameraInput },
    { label: '불러오기', icon: 'gallery-add' as const, input: galleryInput },
  ];

  return (
    <div className="fixed inset-0 z-40 flex flex-col justify-end">
      <div aria-hidden="true" onClick={onClose} className="absolute inset-0 bg-black/30" />
      <section
        ref={sheetRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="registration-title"
        className="relative mx-auto max-h-[calc(100dvh-24px)] w-full max-w-[430px] overflow-y-auto rounded-t-[20px] bg-white px-5 pt-[14px] pb-[120px]"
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
          onChange={(event) => void handleFile(event)}
        />
        <input
          ref={galleryInput}
          type="file"
          accept="image/*"
          hidden
          onChange={(event) => void handleFile(event)}
        />
        <button
          type="button"
          onClick={onClose}
          /* 키보드로 왔을 때만 보인다 */
          className="sr-only focus-visible:not-sr-only focus-visible:mt-[27px] focus-visible:block focus-visible:text-caption-ko focus-visible:text-black focus-visible:underline"
        >
          닫기
        </button>
      </section>
    </div>
  );
}
