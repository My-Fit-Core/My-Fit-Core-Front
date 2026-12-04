import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import mascot from '@/assets/images/closet-empty-mascot.png';
import CategoryBottomSheet from '@/components/closet/CategoryBottomSheet';
import CategoryFilterTrigger from '@/components/closet/CategoryFilterTrigger';
import ClosetEmptyState from '@/components/closet/ClosetEmptyState';
import ClosetItemCard from '@/components/closet/ClosetItemCard';
import Icon from '@/components/common/Icon';
import { useHeader } from '@/components/layout/HeaderContext';
import {
  CLOTHING_CATEGORY_IDS,
  getClothingCategoryLabel,
  getClothingSubcategoryLabel,
  isClothingClassification,
} from '@/constants/clothingCategories';
import { getClosetItems } from '@/mocks/closetItems';
import type { ClothingCategoryFilter, ClothingClassification } from '@/types/clothing';

const ADD_CLOTHING_PATH = '/closet/add';

function getCategoryFilter(searchParams: URLSearchParams): ClothingCategoryFilter {
  const category = CLOTHING_CATEGORY_IDS.find((id) => id === searchParams.get('category'));
  if (!category) return { kind: 'all' };

  const subcategory = searchParams.get('subcategory');
  if (subcategory === null) return { kind: 'category', category };

  const classification = { category, subcategory };
  return isClothingClassification(classification)
    ? { kind: 'subcategory', classification }
    : { kind: 'all' };
}

function matchesFilter(classification: ClothingClassification, filter: ClothingCategoryFilter) {
  switch (filter.kind) {
    case 'all':
      return true;
    case 'category':
      return classification.category === filter.category;
    case 'subcategory':
      return (
        classification.category === filter.classification.category &&
        classification.subcategory === filter.classification.subcategory
      );
  }
}

export default function ClosetPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  useHeader({ type: 'hidden' });
  const [items] = useState(getClosetItems);
  const filter = getCategoryFilter(searchParams);
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const hasItems = items.length > 0;
  const filteredItems = items.filter(({ classification }) => matchesFilter(classification, filter));
  const filterLabel =
    filter.kind === 'category'
      ? getClothingCategoryLabel(filter.category)
      : filter.kind === 'subcategory'
        ? getClothingSubcategoryLabel(filter.classification)
        : '';

  function setFilter(nextFilter: ClothingCategoryFilter) {
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete('category');
    nextParams.delete('subcategory');
    if (nextFilter.kind === 'category') {
      nextParams.set('category', nextFilter.category);
    } else if (nextFilter.kind === 'subcategory') {
      nextParams.set('category', nextFilter.classification.category);
      nextParams.set('subcategory', nextFilter.classification.subcategory);
    }
    setSearchParams(nextParams, { replace: true });
  }

  return (
    <main className="w-full pt-[100px] pb-4 text-black">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h1 className="text-heading2-ko">내 옷, {items.length}벌</h1>
          {hasItems && (
            <p className="mt-0.5 text-caption-ko text-black/60">매일 입는 옷을 한곳에</p>
          )}
        </div>
        {hasItems && (
          <Link
            to={ADD_CLOTHING_PATH}
            state={{ fromCloset: true }}
            aria-label="옷 등록하기"
            className="-mt-2.5 -mr-[7px] flex size-11 shrink-0 items-center justify-center"
          >
            <Icon name="add" />
          </Link>
        )}
      </div>

      {hasItems ? (
        <>
          <CategoryFilterTrigger
            value={filter}
            onOpen={() => setIsFilterOpen(true)}
            className="mt-[46px]"
          />
          <CategoryBottomSheet
            mode="filter"
            open={isFilterOpen}
            value={filter}
            onChange={setFilter}
            onClose={() => setIsFilterOpen(false)}
          />
          <p role="status" className="sr-only">
            {filter.kind !== 'all' && `필터 결과 ${filteredItems.length}벌`}
          </p>
          {filteredItems.length > 0 ? (
            <ul aria-label="내 옷 목록" className="mt-[14px] grid grid-cols-2 gap-x-3 gap-y-[14px]">
              {filteredItems.map((item) => (
                <li key={item.id} className="min-w-0">
                  <ClosetItemCard
                    item={item}
                    mode="browse"
                    onOpen={(id) =>
                      navigate(`/closet/${encodeURIComponent(id)}`, { state: { fromCloset: true } })
                    }
                  />
                </li>
              ))}
            </ul>
          ) : (
            <div className="mt-6 flex min-h-[338px] flex-col items-center justify-center gap-2 px-5 text-center">
              <img src={mascot} alt="" className="size-[214px] object-contain" />
              <p className="text-body1-ko text-black">{filterLabel}에 해당하는 옷이 없어요</p>
            </div>
          )}
        </>
      ) : (
        <ClosetEmptyState
          className="mt-[97px]"
          onRegister={() => navigate(ADD_CLOTHING_PATH, { state: { fromCloset: true } })}
        />
      )}
    </main>
  );
}
