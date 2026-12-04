export type DayProps = {
  /** 날짜 숫자 (1~31) */
  day: number;
  /** 그날 기록이 있는지 */
  hasRecord?: boolean;
  /** 기록한 착장 사진. 기록은 있는데 사진이 없으면 회색 칸 */
  imageUrl?: string;
  isToday?: boolean;
  /** 화면 읽기용 이름 (예: '10월 13일, 기록 있음') */
  label: string;
  onClick: () => void;
};

/**
 * 캘린더 날짜 칸 (Figma Day 925:16215). 43×64
 * 날짜 숫자는 오른쪽 위(caption-ko), 기록이 있으면 그 아래 착장 사진(27×33)
 * Figma와 다른 점: 오늘 날짜는 숫자를 검정 원 + 흰 글자로 표시
 */
export default function Day({
  day,
  hasRecord = false,
  imageUrl,
  isToday = false,
  label,
  onClick,
}: DayProps) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-current={isToday ? 'date' : undefined}
      onClick={onClick}
      className="flex h-[64px] w-[43px] flex-col items-end gap-[2px] pt-[3px] pr-[4px] pb-[5px] pl-[8px] text-black"
    >
      <span
        className={`text-caption-ko leading-none ${
          isToday
            ? 'flex size-[18px] items-center justify-center rounded-full bg-black text-white'
            : ''
        }`}
      >
        {day}
      </span>
      {hasRecord &&
        (imageUrl ? (
          <img src={imageUrl} alt="" className="h-[33px] w-[27px] self-start object-cover" />
        ) : (
          <span aria-hidden="true" className="h-[33px] w-[27px] self-start bg-gray/20" />
        ))}
    </button>
  );
}
