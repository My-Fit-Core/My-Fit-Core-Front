import type { ComponentPropsWithoutRef } from 'react';

export type OnboardingChoiceProps = Omit<
  ComponentPropsWithoutRef<'button'>,
  'type' | 'className'
> & {
  /** 선택됨이면 초록 빛 (Figma State=Active) */
  selected?: boolean;
  /** 여백·위치 같은 배치용 클래스만 넘긴다 */
  className?: string;
};

/**
 * 온보딩 선택 카드 (Figma Option 1 351:1510, Option 2 351:1518)
 * 배경·테두리 없이 글자만. 줄바꿈은 글자 안의 \n으로 넣는다.
 */
export default function OnboardingChoice({
  selected = false,
  className,
  children,
  ...rest
}: OnboardingChoiceProps) {
  const classes = [
    'inline-flex items-center justify-center p-[10px] text-center text-subheading1-ko text-black whitespace-pre-line disabled:cursor-not-allowed disabled:opacity-40',
    selected && 'drop-shadow-choice',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <button type="button" aria-pressed={selected} className={classes} {...rest}>
      {children}
    </button>
  );
}
