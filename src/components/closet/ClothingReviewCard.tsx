import excludeIcon from '@/assets/images/closet/review-exclude.svg';
import editIcon from '@/assets/images/closet/review-edit.svg';
import type { ClothingThickness } from '@/types/clothing';

const THICKNESS_OPTIONS = ['얇음', '보통', '두꺼움'] as const;

type ClothingReviewCardProps = {
  name: string;
  imageUrl: string;
  categoryLabel: string;
  thickness: ClothingThickness | null;
  onExclude: () => void;
  onEdit: () => void;
  onThicknessChange: (value: ClothingThickness) => void;
};

export default function ClothingReviewCard({
  name,
  imageUrl,
  categoryLabel,
  thickness,
  onExclude,
  onEdit,
  onThicknessChange,
}: ClothingReviewCardProps) {
  return (
    <li className="relative min-w-0 overflow-hidden rounded-[14px] border border-[#e8e8ed] bg-white">
      <img
        src={imageUrl}
        alt=""
        className="h-[154px] w-full rounded-[12px] bg-[#f4f3f6] object-contain"
      />
      <button
        type="button"
        aria-label={`${name} 제외`}
        onClick={onExclude}
        className="absolute top-1 right-0.5"
      >
        <img src={excludeIcon} alt="" width={44} height={44} />
      </button>
      <div className="relative flex min-h-[66px] flex-col gap-1 pt-[9px] pr-11 pl-1">
        <span title={name} className="truncate text-body2-ko text-[#28272e]">
          {name}
        </span>
        <span className="text-caption-ko break-keep text-[#70737a]">{categoryLabel}</span>
        <button
          type="button"
          aria-label={`${name} 카테고리 수정`}
          onClick={onEdit}
          className="absolute top-[14px] right-0.5"
        >
          <img src={editIcon} alt="" width={44} height={44} />
        </button>
      </div>
      {thickness && (
        <fieldset className="min-w-0 px-1 pb-[9px]">
          <legend className="text-[11px] text-[#757580]">두께</legend>
          <div className="mt-1 flex flex-wrap items-center gap-0.5 min-[360px]:gap-1">
            {THICKNESS_OPTIONS.map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={thickness === value}
                onClick={() => onThicknessChange(value)}
                className="min-h-[22px] rounded-full border border-gray/30 px-0.5 min-[360px]:px-1 text-body2-ko whitespace-nowrap aria-pressed:bg-black aria-pressed:text-white"
              >
                {value}
              </button>
            ))}
          </div>
        </fieldset>
      )}
    </li>
  );
}
