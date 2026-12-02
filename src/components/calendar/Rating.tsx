import StarIcon from '@/assets/images/calendar/star.svg?react';
import StarFilledIcon from '@/assets/images/calendar/star-filled.svg?react';
import StarHalfIcon from '@/assets/images/calendar/star-half.svg?react';

export type RatingProps = {
  /** 0~5. 보기 전용이면 0.5 단위(반 별)도 표시한다 */
  value: number;
  /** 있으면 별을 눌러 점수를 고를 수 있다 (1~5, 정수). 없으면 보기 전용 */
  onChange?: (value: number) => void;
  /** 화면 읽기용 이름 (예: '오늘의 코디 별점') */
  label?: string;
  /** 여백·위치 같은 배치용 클래스만 넘긴다 */
  className?: string;
};

const MAX_SCORE = 5;

function StarShape({ fill }: { fill: 'full' | 'half' | 'empty' }) {
  const props = { width: 24, height: 24, 'aria-hidden': true } as const;
  if (fill === 'full') return <StarFilledIcon {...props} />;
  if (fill === 'half') return <StarHalfIcon {...props} />;
  return <StarIcon {...props} />;
}

function getFill(value: number, star: number): 'full' | 'half' | 'empty' {
  if (value >= star) return 'full';
  if (value >= star - 0.5) return 'half';
  return 'empty';
}

/** 별점 (Figma Rating 654:4189). 별 24 × 5개, 간격 4. 캘린더 전용 */
export default function Rating({ value, onChange, label = '별점', className }: RatingProps) {
  const stars = Array.from({ length: MAX_SCORE }, (_, i) => i + 1);
  const classes = ['flex items-center gap-[4px] text-black', className].filter(Boolean).join(' ');

  if (!onChange) {
    return (
      <div role="img" aria-label={`${label} ${value}점 / ${MAX_SCORE}점`} className={classes}>
        {stars.map((star) => (
          <StarShape key={star} fill={getFill(value, star)} />
        ))}
      </div>
    );
  }

  return (
    <div role="radiogroup" aria-label={label} className={classes}>
      {stars.map((star) => (
        <button
          key={star}
          type="button"
          role="radio"
          aria-checked={value === star}
          aria-label={`${star}점`}
          onClick={() => onChange(star)}
          /* 별은 24지만 누르는 영역은 위아래로 넓힌다 */
          className="-my-[10px] flex h-[44px] w-[24px] items-center justify-center"
        >
          <StarShape fill={getFill(value, star)} />
        </button>
      ))}
    </div>
  );
}
