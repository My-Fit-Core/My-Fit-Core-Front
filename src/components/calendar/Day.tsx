import { useState } from 'react';

/** 한 칸에 겹쳐 보이는 기록 수. 넘으면 사진 아래 점으로 더 있다는 것을 알린다 (Issue #92) */
export const DAY_STACK_MAX = 3;
/** 점은 최대 4개 (폭 18px). 더 많아도 칸(43) 밖으로 나가지 않게 */
const MAX_DOTS = 4;

/** 사진 자리 27×33 */
const AREA = { w: 27, h: 33 };
/** 겹친 사진이 한 장씩 오른쪽 아래로 밀리는 거리 */
const STEP = 3;

export type DayProps = {
  /** 날짜 숫자 (1~31) */
  day: number;
  /**
   * 그날 기록의 착장 사진, 기록한 순서대로. 사진이 없는 기록은 undefined(회색 칸).
   * 빈 배열이면 기록 없음. 가장 최근 3건만 겹쳐 보여 준다
   */
  photos?: (string | undefined)[];
  isToday?: boolean;
  /** 화면 읽기용 이름 (예: '10월 13일, 기록 2건') */
  label: string;
  onClick: () => void;
  /** 사진을 못 불러왔을 때 (주소가 만료됐으면 화면이 다시 받는다, Issue #110) */
  onPhotoError?: (src: string) => void;
};

/** 사진이 없거나 주소가 만료·깨져 못 불러오면 회색 칸 (일 상세와 같게, PR #111 리뷰) */
function Photo({
  src,
  className,
  onError,
}: {
  src?: string;
  className: string;
  onError?: (src: string) => void;
}) {
  const [brokenSrc, setBrokenSrc] = useState<string>();
  return src && src !== brokenSrc ? (
    <img
      src={src}
      alt=""
      onError={() => {
        setBrokenSrc(src);
        onError?.(src);
      }}
      className={`object-cover ${className}`}
    />
  ) : (
    <span aria-hidden="true" className={`bg-gray/20 ${className}`} />
  );
}

/**
 * 캘린더 날짜 칸 (Figma Day 925:16215). 43×64
 * 날짜 숫자는 오른쪽 위(caption-ko), 기록이 있으면 그 아래 착장 사진 자리(27×33)
 * Figma와 다른 점:
 * - 오늘 날짜는 숫자를 검정 원 + 흰 글자로 표시
 * - 같은 날 기록이 여러 건이면 사진을 대각선 계단으로 겹쳐 보여 준다 (Issue #92, 전에는 4등분 #66)
 *   가장 최근 기록이 맨 앞(오른쪽 아래), 이전 기록일수록 뒤(왼쪽 위). 3건까지 겹치고
 *   4건 이상이면 사진 아래 점(3건씩 묶음 수, 최대 4개, 보이는 최근 묶음만 채움)으로 더 있다는 것을 알린다
 *   겹친 사진 사이는 흰 테두리 1px로 나누고, 사진 없는 기록도 불투명한 회색 칸으로 겹친다
 */
export default function Day({
  day,
  photos = [],
  isToday = false,
  label,
  onClick,
  onPhotoError,
}: DayProps) {
  /* 기록한 순서대로 오므로 뒤에서 3건 = 가장 최근 3건. 앞쪽(오래된 것)부터 그려서 최근 것이 위에 온다 */
  const stack = photos.slice(-DAY_STACK_MAX);
  const groupCount = Math.min(Math.ceil(photos.length / DAY_STACK_MAX), MAX_DOTS);
  /* 2건이면 24×30, 3건이면 21×27: 밀린 거리까지 합쳐 27×33 안에 들어간다 */
  const shift = (stack.length - 1) * STEP;
  const card = { width: AREA.w - shift, height: AREA.h - shift };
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
      {stack.length > 0 && (
        <span className="relative self-start">
          {stack.length === 1 ? (
            <Photo src={stack[0]} className="block h-[33px] w-[27px]" onError={onPhotoError} />
          ) : (
            <span className="relative block h-[33px] w-[27px]">
              {stack.map((src, i) => (
                <span
                  key={i}
                  className="absolute bg-white outline-1 outline-white"
                  style={{ left: i * STEP, top: i * STEP, ...card }}
                >
                  <Photo src={src} className="block size-full" onError={onPhotoError} />
                </span>
              ))}
            </span>
          )}
          {/* 4건 이상: 3건씩 묶음 수만큼 점. 보이는 것은 최근 묶음이라 첫 점만 채운다 */}
          {groupCount > 1 && (
            <span
              aria-hidden="true"
              className="absolute top-full left-1/2 mt-[2px] flex -translate-x-1/2 gap-[2px]"
            >
              {Array.from({ length: groupCount }, (_, i) => (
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
