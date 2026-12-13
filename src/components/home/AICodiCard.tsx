export type AICodiCardProps = {
  /** 화면 읽기용 이름 (예: '코디 1') */
  label: string;
  /** 코디 사진. 없으면 회색 칸만 보인다 (Figma 기준) */
  imageUrl?: string;
  /** 선택됨이면 흰 막 + 짙은 회색 테두리 + 안쪽 번짐으로 덮는다 (Figma Property 1=Selected는 진한 회색 배경) */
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
    'bg-gray/10',
    onClick && 'disabled:cursor-not-allowed disabled:opacity-40',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  const image = imageUrl ? (
    <img src={imageUrl} alt="" className="h-full w-full object-cover" />
  ) : null;

  /*
   * 선택됨: 캘린더 "저장" 버튼(Button primary)과 같은 효과를 짙은 회색으로 (Issue #97, 사용자 결정)
   * 사진 위에 흰색 50%를 깔고, 짙은 회색 테두리 2px + 안쪽으로 번지는 회색(가운데로 갈수록 하얗게)
   * 카드가 버튼보다 커서 버튼 값(6px)으로는 번짐이 안 보여 24px로 넓혔다. 사진이 있어도 없어도 같은 모양
   */
  const selectedCover = selected ? (
    <span
      aria-hidden="true"
      className="absolute inset-0 rounded-codi border-2 border-black/40 bg-white/50 inset-shadow-[0_0_24px_9px_rgb(0_0_0/0.3)]"
    />
  ) : null;

  if (!onClick) {
    return (
      <div role="img" aria-label={label} className={classes}>
        {image}
        {selectedCover}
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
      {selectedCover}
    </button>
  );
}
