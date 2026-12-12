import Icon from '@/components/common/Icon';
import {
  getClothingCategoryLabel,
  getClothingSubcategoryLabel,
} from '@/constants/clothingCategories';
import type { ClothingCategoryFilter } from '@/types/clothing';

export type CategoryFilterTriggerProps = {
  value: ClothingCategoryFilter;
  onOpen: () => void;
  disabled?: boolean;
  showClosetIcon?: boolean;
  totalItemCount?: number | null;
  className?: string;
};

function getFilterLabel(value: ClothingCategoryFilter, totalItemCount?: number | null): string {
  if (value.kind === 'all') {
    if (totalItemCount === null) return '전체 카테고리 (총수 미확인)';
    return totalItemCount === undefined
      ? '전체 카테고리'
      : `전체 카테고리 (총 ${totalItemCount}벌)`;
  }
  if (value.kind === 'category') return `${getClothingCategoryLabel(value.category)} 전체`;
  return `${getClothingCategoryLabel(value.classification.category)} > ${getClothingSubcategoryLabel(value.classification)}`;
}

export default function CategoryFilterTrigger({
  value,
  onOpen,
  disabled = false,
  showClosetIcon = true,
  totalItemCount,
  className,
}: CategoryFilterTriggerProps) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onOpen}
      className={[
        'flex h-[48px] w-full min-w-0 items-center gap-[8px] rounded-[12px] border border-gray/40 bg-white px-[14px] text-left text-black disabled:cursor-not-allowed disabled:opacity-40',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {showClosetIcon && <Icon name="closet" size={20} className="shrink-0" />}
      <span className="min-w-0 flex-1 truncate text-body2-ko">
        {getFilterLabel(value, totalItemCount)}
      </span>
      <Icon name="prev" size={24} className="shrink-0 -rotate-90" />
    </button>
  );
}
