import { useState } from 'react';
import Icon from '@/components/common/Icon';
import {
  getClothingCategoryLabel,
  getClothingSubcategoryLabel,
} from '@/constants/clothingCategories';
import type { ClothingDisplayItem } from '@/types/clothing';

type BaseProps = {
  item: ClothingDisplayItem;
  className?: string;
  showSubcategory?: boolean;
  lazyImage?: boolean;
};

export type ClosetItemCardProps = BaseProps &
  (
    | { mode: 'display'; onOpen?: never; onToggleSelect?: never; selected?: never }
    | { mode?: 'browse'; onOpen: (id: string) => void; onToggleSelect?: never; selected?: never }
    | {
        mode: 'statistics';
        wearCount: number;
        onOpen: (id: string) => void;
        onToggleSelect?: never;
        selected?: never;
      }
    | { mode: 'select'; selected: boolean; onToggleSelect: (id: string) => void; onOpen?: never }
  );

/** 기본 조회에는 체크가 없고, 착용 선택 모드에서 선택된 카드에만 체크를 표시한다. */
export default function ClosetItemCard(props: ClosetItemCardProps) {
  const { item, className, showSubcategory, lazyImage, mode = 'browse' } = props;
  const [failedImageUrl, setFailedImageUrl] = useState<string | null>(null);
  const hasImage = Boolean(item.imageUrl && failedImageUrl !== item.imageUrl);
  const isStatistics = props.mode === 'statistics';
  const wearLabel = isStatistics ? `${props.wearCount}회 착용` : undefined;
  const isSelected = mode === 'select' && props.selected;
  const classes = [
    'flex min-w-0 w-full flex-col overflow-hidden rounded-[14px] bg-white text-left text-black',
    isStatistics ? 'gap-1' : 'h-[221px]',
    mode !== 'display' && 'cursor-pointer',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  const content = (
    <>
      <div
        className={`relative w-full shrink-0 overflow-hidden rounded-[12px] bg-gray/12 ${
          isStatistics
            ? 'aspect-[104/100]'
            : `h-[155px] border-2 ${isSelected ? 'border-green' : 'border-transparent'}`
        }`}
      >
        {hasImage && (
          <img
            src={item.imageUrl ?? undefined}
            alt={item.name}
            loading={lazyImage ? 'lazy' : undefined}
            className="h-full w-full object-contain"
            onError={() => setFailedImageUrl(item.imageUrl ?? null)}
          />
        )}
        {isStatistics && !hasImage && (
          <span
            role="img"
            aria-label="이미지 없음"
            className="grid size-full place-items-center text-black/40"
          >
            <Icon name="closet" size={24} />
          </span>
        )}
        {isSelected && (
          <span className="absolute top-[4px] right-[4px] flex size-[30px] items-center justify-center rounded-full bg-green">
            <Icon name="check" size={20} />
          </span>
        )}
      </div>
      <div
        className={`flex w-full min-w-0 flex-col overflow-hidden bg-white ${
          isStatistics ? 'gap-[3px] px-[3px] pt-0.5' : 'h-[66px] gap-1 px-1 pt-[9px]'
        }`}
      >
        <span
          className={`w-full text-body2-ko ${isStatistics ? 'line-clamp-2 wrap-anywhere break-keep' : 'block truncate'}`}
          title={item.name}
        >
          {item.name}
        </span>
        <span className="block w-full truncate text-caption-ko text-black/60">
          {getClothingCategoryLabel(item.classification.category)}
          {showSubcategory &&
            item.classification.subcategory &&
            ` > ${getClothingSubcategoryLabel(item.classification)}`}
        </span>
      </div>
      {wearLabel && <span className="text-body2-ko font-medium">{wearLabel}</span>}
    </>
  );

  if (mode === 'display') return <div className={classes}>{content}</div>;
  return (
    <button
      type="button"
      className={classes}
      aria-label={
        mode === 'select'
          ? `${item.name} 선택`
          : [`${item.name} 상세 보기`, wearLabel].filter(Boolean).join(', ')
      }
      aria-pressed={mode === 'select' ? isSelected : undefined}
      onClick={() => {
        if (props.mode === 'select') props.onToggleSelect(item.id);
        else if (props.mode !== 'display') props.onOpen(item.id);
      }}
    >
      {content}
    </button>
  );
}
