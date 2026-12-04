export type AICodiCardProps = {
  /** 화면 읽기용 이름 (예: '코디 1') */
  label: string;
  /** 코디 사진. 없으면 회색 칸만 보인다 (Figma 기준) */
  imageUrl?: string;
  /** 선택됨이면 진한 회색 (Figma Property 1=Selected) */
  selected?: boolean;
  /** 있으면 누를 수 있는 버튼, 없으면 보기 전용 */
  onClick?: () => void;
  disabled?: boolean;
  /** 여백·위치 같은 배치용 클래스만 넘긴다 */
  className?: string;
};

/** AI 코디 카드 (Figma AI 코디 641:3471). 91×140, 모서리 10. 홈·온보딩에서 사용 */
export default function AICodiCard({
  label,
  imageUrl,
  selected = false,
  onClick,
  disabled = false,
  className,
}: AICodiCardProps) {
  const classes = [
    'relative block h-[140px] w-[91px] shrink-0 overflow-hidden rounded-codi',
    selected ? 'bg-gray/40' : 'bg-gray/10',
    onClick && 'disabled:cursor-not-allowed disabled:opacity-40',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  const image = imageUrl ? (
    <img src={imageUrl} alt="" className="h-full w-full object-cover" />
  ) : null;

  if (!onClick) {
    return (
      <div role="img" aria-label={label} className={classes}>
        {image}
      </div>
    );
  }

  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={selected}
      disabled={disabled}
      onClick={onClick}
      className={classes}
    >
      {image}
    </button>
  );
}
