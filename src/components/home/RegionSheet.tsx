import { useEffect, useRef } from 'react';
import StyleTag from '@/components/common/StyleTag';
import { useFocusTrap } from '@/hooks/useFocusTrap';
import { REGIONS } from '@/mocks/home';
import type { RegionCode } from '@/types/home';

export type RegionSheetProps = {
  /** 지금 고른 지역 (선택됨으로 표시) */
  selected?: RegionCode;
  /** 지역을 눌렀을 때 */
  onSelect: (region: RegionCode) => void;
  /** 바깥을 누르거나 Esc (화면 읽기 프로그램은 창 안 "닫기") */
  onClose: () => void;
};

/**
 * 날씨 지역 고르기 아래 창 (Figma에 없음, Issue #83)
 * 위치 권한이 없을 때 날씨 바를 누르면 열린다.
 * 피드 "등록할 방법을 선택해주세요!" 아래 창(RegistrationSheet, Figma 648:4524)과 같은 모양,
 * 지역은 공통 StyleTag pill 칩 17개
 * 포커스는 창(dialog) 안에서만 돈다. 배경은 눌러서만 닫고, 키보드는 Esc·창 안 숨은 "닫기" 버튼 (PR #85 리뷰)
 * 화면이 낮으면(가로 모드·확대) 창 안에서 스크롤 (PR #85 리뷰)
 */
export default function RegionSheet({ selected, onSelect, onClose }: RegionSheetProps) {
  const sheetRef = useRef<HTMLElement>(null);
  /* 열려 있는 동안 Tab이 창 안에서만 돌고, 닫으면 연 버튼으로 포커스가 돌아간다 */
  useFocusTrap(sheetRef, true);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-40 flex flex-col justify-end">
      <div aria-hidden="true" onClick={onClose} className="absolute inset-0 bg-black/30" />
      <section
        ref={sheetRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="region-sheet-title"
        className="relative mx-auto max-h-[calc(100dvh-24px)] w-full max-w-[430px] overflow-y-auto rounded-t-[20px] bg-white px-5 pt-[14px] pb-[120px]"
      >
        <div aria-hidden="true" className="mx-auto h-[5px] w-[45px] rounded-full bg-gray/30" />
        <h2 id="region-sheet-title" className="mt-[53px] text-body1-ko text-black">
          지역을 선택해주세요!
        </h2>
        <p className="mt-[23px] text-caption-ko text-gray">
          위치 권한이 없어 지역 기준 날씨를 보여 드려요
        </p>
        <div className="mt-[27px] flex flex-wrap gap-[10px]">
          {REGIONS.map(({ code, name }) => (
            <StyleTag
              key={code}
              type="pill"
              state={selected === code ? 'selected' : 'default'}
              onClick={() => onSelect(code)}
            >
              {name}
            </StyleTag>
          ))}
        </div>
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
