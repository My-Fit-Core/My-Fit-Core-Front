import type { KeyboardEvent } from 'react';

const PHOTO_MODES = { cutout: '누끼 이미지', original: '원본 사진' } as const;
export type PhotoMode = keyof typeof PHOTO_MODES;

type PhotoModeTabsProps = {
  id: string;
  value: PhotoMode;
  onChange: (value: PhotoMode) => void;
};

export default function PhotoModeTabs({ id, value, onChange }: PhotoModeTabsProps) {
  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    let next: PhotoMode;
    switch (event.key) {
      case 'ArrowLeft':
      case 'ArrowRight':
        next = value === 'cutout' ? 'original' : 'cutout';
        break;
      case 'Home':
        next = 'cutout';
        break;
      case 'End':
        next = 'original';
        break;
      default:
        return;
    }
    event.preventDefault();
    onChange(next);
    document.getElementById(`${id}-${next}`)?.focus();
  }

  return (
    <div
      role="tablist"
      aria-label="사진 보기"
      className="grid grid-cols-2 rounded-codi bg-white"
      onKeyDown={handleKeyDown}
    >
      {(['cutout', 'original'] as const).map((mode) => (
        <button
          key={mode}
          id={`${id}-${mode}`}
          type="button"
          role="tab"
          aria-controls={`${id}-${mode}-panel`}
          aria-selected={mode === value}
          tabIndex={mode === value ? 0 : -1}
          onClick={() => onChange(mode)}
          className="h-12 border-b-[3px] border-transparent px-2 pt-[3px] text-[13px] text-[#7d808c] aria-selected:border-[#9478b2] aria-selected:font-bold aria-selected:text-[#2b2b33]"
        >
          {PHOTO_MODES[mode]}
        </button>
      ))}
    </div>
  );
}
