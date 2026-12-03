import Icon from '@/components/common/Icon';

export type CategoryRowProps = {
  label: string;
  state: 'default' | 'selected' | 'drilldown';
  onClick: () => void;
  disabled?: boolean;
  className?: string;
};

export default function CategoryRow({
  label,
  state,
  onClick,
  disabled = false,
  className,
}: CategoryRowProps) {
  const isSelected = state === 'selected';
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
      aria-pressed={state === 'drilldown' ? undefined : isSelected}
      className={[
        'relative flex min-h-[48px] w-full min-w-0 items-center gap-[6px] px-[14px] py-2 text-left text-black disabled:cursor-not-allowed disabled:opacity-40',
        isSelected ? 'rounded-btn bg-green' : 'rounded-[9px] bg-white',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {isSelected && (
        <span className="pointer-events-none absolute inset-0 rounded-btn border border-green/20 bg-white/90" />
      )}
      <span className="relative min-w-0 flex-1 text-body2-ko wrap-anywhere">{label}</span>
      {isSelected && <Icon name="check" size={20} className="relative shrink-0" />}
      {state === 'drilldown' && (
        <Icon name="prev" size={20} className="shrink-0 rotate-180 text-black/60" />
      )}
    </button>
  );
}
