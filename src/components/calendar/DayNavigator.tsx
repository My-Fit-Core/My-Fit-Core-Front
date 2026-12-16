import Icon from '@/components/common/Icon';

export type DayNavigatorProps = {
  /** 날짜 숫자 */
  day: number;
  /** 있으면 "12월 16일"처럼 월도 보인다 */
  month?: number;
  /** 없으면 화살표를 숨긴다 (기록 화면 등) */
  onPrev?: () => void;
  onNext?: () => void;
};

/**
 * "‹ 10일 ›" 하루씩 이동 (Figma 652:2388). 날짜는 subheading1-ko
 * 화살표 아이콘은 24, 누르는 영역은 44
 */
export default function DayNavigator({ day, month, onPrev, onNext }: DayNavigatorProps) {
  const arrow = 'flex size-[44px] shrink-0 items-center justify-center -my-[10px]';
  return (
    <div className="flex items-center justify-center">
      {onPrev ? (
        <button type="button" aria-label="전날" onClick={onPrev} className={`${arrow} -mr-[10px]`}>
          <Icon name="prev" />
        </button>
      ) : (
        <span className="w-[24px]" aria-hidden="true" />
      )}
      <h1 className="px-[2px] text-subheading1-ko text-black">
        {month && `${month}월 `}
        {day}일
      </h1>
      {onNext ? (
        <button
          type="button"
          aria-label="다음 날"
          onClick={onNext}
          className={`${arrow} -ml-[10px]`}
        >
          <Icon name="prev" className="rotate-180" />
        </button>
      ) : (
        <span className="w-[24px]" aria-hidden="true" />
      )}
    </div>
  );
}
