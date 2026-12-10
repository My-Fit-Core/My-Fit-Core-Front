/** 한 칸에 보이는 기록 수. 넘으면 아래 점으로 페이지 수를 알린다 */
export const DAY_PHOTOS_PER_PAGE = 4;

/* 2·3건일 때 4등분 칸 중 어디에 놓을지 (2건: 왼쪽 위·오른쪽 아래 / 3건: 왼쪽 위부터 차례로) */
const QUADRANTS: Record<number, string[]> = {
  2: ['col-start-1 row-start-1', 'col-start-2 row-start-2'],
  3: ['col-start-1 row-start-1', 'col-start-2 row-start-1', 'col-start-1 row-start-2'],
  4: [
    'col-start-1 row-start-1',
    'col-start-2 row-start-1',
    'col-start-1 row-start-2',
    'col-start-2 row-start-2',
  ],
};

export type DayProps = {
  /** 날짜 숫자 (1~31) */
  day: number;
  /**
   * 그날 기록의 착장 사진, 기록한 순서대로. 사진이 없는 기록은 undefined(회색 칸).
   * 빈 배열이면 기록 없음. 앞의 4건(첫 페이지)만 보여 준다
   */
  photos?: (string | undefined)[];
  isToday?: boolean;
  /** 화면 읽기용 이름 (예: '10월 13일, 기록 2건') */
  label: string;
  onClick: () => void;
};

function Photo({ src, className }: { src?: string; className: string }) {
  return src ? (
    <img src={src} alt="" className={`object-cover ${className}`} />
  ) : (
    <span aria-hidden="true" className={`bg-gray/20 ${className}`} />
  );
}

/**
 * 캘린더 날짜 칸 (Figma Day 925:16215). 43×64
 * 날짜 숫자는 오른쪽 위(caption-ko), 기록이 있으면 그 아래 착장 사진 자리(27×33)
 * Figma와 다른 점:
 * - 오늘 날짜는 숫자를 검정 원 + 흰 글자로 표시
 * - 같은 날 기록이 여러 건이면 사진 자리를 4등분해서 나눠 보여 준다 (Issue #66)
 *   2건: 왼쪽 위·오른쪽 아래 / 3건: 왼쪽 위→오른쪽 위→왼쪽 아래 / 4건: 네 칸 모두
 *   5건 이상: 4건씩 한 페이지. 첫 페이지를 보여 주고 사진 아래 점으로 페이지 수 표시
 */
export default function Day({ day, photos = [], isToday = false, label, onClick }: DayProps) {
  const page = photos.slice(0, DAY_PHOTOS_PER_PAGE);
  const pageCount = Math.ceil(photos.length / DAY_PHOTOS_PER_PAGE);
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
      {page.length > 0 && (
        <span className="relative self-start">
          {page.length === 1 ? (
            <Photo src={page[0]} className="block h-[33px] w-[27px]" />
          ) : (
            <span className="grid h-[33px] w-[27px] grid-cols-2 grid-rows-2">
              {page.map((src, i) => (
                <Photo
                  key={i}
                  src={src}
                  className={`block size-full ${QUADRANTS[page.length][i]}`}
                />
              ))}
            </span>
          )}
          {/* 4건 넘는 날: 4건씩 페이지 점. 첫 페이지를 보여 주니 첫 점만 채운다 */}
          {pageCount > 1 && (
            <span
              aria-hidden="true"
              className="absolute top-full left-1/2 mt-[2px] flex -translate-x-1/2 gap-[2px]"
            >
              {Array.from({ length: pageCount }, (_, i) => (
                <span
                  key={i}
                  className={`size-[3px] rounded-full ${i === 0 ? 'bg-black' : 'bg-gray'}`}
                />
              ))}
            </span>
          )}
        </span>
      )}
    </button>
  );
}
