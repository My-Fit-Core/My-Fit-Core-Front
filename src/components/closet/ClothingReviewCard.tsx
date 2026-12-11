import { useState } from 'react';
import ClothingImage from '@/components/closet/ClothingImage';
import editIcon from '@/assets/images/closet/review-edit.svg';
import Icon from '@/components/common/Icon';
import { CLOTHING_THICKNESS_OPTIONS } from '@/constants/clothingThickness';
import type { ClothingThickness } from '@/types/clothing';

type ClothingReviewCardProps = {
  name: string;
  imageUrl: string | null;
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
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  return (
    <li className="relative min-w-0 overflow-hidden rounded-[14px] border border-gray/30 bg-white">
      {imageUrl && imageUrl !== failedUrl ? (
        <img
          src={imageUrl}
          alt=""
          onError={() => setFailedUrl(imageUrl)}
          className="h-[154px] w-full rounded-[12px] bg-[#f4f3f6] object-contain"
        />
      ) : (
        <ClothingImage label="누끼 이미지" className="h-[154px] w-full rounded-[12px]" />
      )}
      <button
        type="button"
        aria-label={`${name} 제외`}
        onClick={onExclude}
        className="absolute top-1 right-0.5 grid size-11 place-items-center"
      >
        <span className="grid size-8 place-items-center rounded-full border border-gray/40 bg-white">
          <Icon name="delete" size={18} />
        </span>
      </button>
      <div className="relative flex min-h-[66px] flex-col gap-1 pt-[9px] pr-11 pl-1">
        <span title={name} className="truncate text-body2-ko text-black">
          {name}
        </span>
        <span className="text-caption-ko break-keep text-black/60">{categoryLabel}</span>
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
        <fieldset className="min-w-0 px-1">
          <legend className="text-caption-ko text-black/60">두께</legend>
          <div className="grid grid-cols-3 gap-0.5 min-[360px]:gap-1">
            {CLOTHING_THICKNESS_OPTIONS.map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={thickness === value}
                onClick={() => onThicknessChange(value)}
                className="group flex min-h-11 min-w-0 items-center justify-center rounded-md"
              >
                <span className="flex min-h-[22px] items-center rounded-full border border-gray/30 px-0.5 text-body2-ko whitespace-nowrap group-aria-pressed:bg-black group-aria-pressed:text-white min-[360px]:px-1">
                  {value}
                </span>
              </button>
            ))}
          </div>
        </fieldset>
      )}
    </li>
  );
}
