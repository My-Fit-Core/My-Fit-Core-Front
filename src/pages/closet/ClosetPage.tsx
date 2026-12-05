import { useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import mascot from '@/assets/images/closet-empty-mascot.png';
import CategoryBottomSheet from '@/components/closet/CategoryBottomSheet';
import CategoryFilterTrigger from '@/components/closet/CategoryFilterTrigger';
import ClosetEmptyState from '@/components/closet/ClosetEmptyState';
import ClosetItemCard from '@/components/closet/ClosetItemCard';
import ClosetPhotoPicker from '@/components/closet/ClosetPhotoPicker';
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

import { useClosetRegistration } from './closetRegistration';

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
  const { pathname, search, hash, state } = useLocation();
  const { selectPhoto } = useClosetRegistration();
  const isRegisterOpen = state?.registerOpen === true;
  useHeader({ type: 'logo', showBack: true });
  // This total comes from the complete Mock collection, independent of the current filter.
  const items = getClosetItems();
  const totalItemCount = items.length;
  const filter = getCategoryFilter(searchParams);
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const hasItems = totalItemCount > 0;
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

  function openRegistration() {
    navigate({ pathname, search, hash }, { state: { registerOpen: true } });
  }

  function handlePhotoSelected(file: File) {
    selectPhoto(file);
    // Replace the sheet entry so the registration history remains closet → add → review.
    const mock = searchParams.get('mock');
    const registrationSearch = mock ? new URLSearchParams({ mock }).toString() : '';
    navigate(
      { pathname: '/closet/add', search: registrationSearch },
      { replace: true, state: { fromCloset: true } },
    );
  }

  return (
    <main className="w-full pb-4 text-black">
      <h1 className="sr-only">디지털 옷장</h1>
      {hasItems ? (
        <>
          {/* #56 병합 전까지 기존 등록 진입점을 유지한다. */}
          <div className="flex justify-end">
            <button
              type="button"
              aria-label="옷 등록하기"
              aria-haspopup="dialog"
              onClick={openRegistration}
              className="-mr-[7px] grid size-11 place-items-center"
            >
              <Icon name="add" />
            </button>
          </div>
          <CategoryFilterTrigger
            value={filter}
            onOpen={() => setIsFilterOpen(true)}
            showClosetIcon={false}
            totalItemCount={totalItemCount}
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
                    showSubcategory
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
        <ClosetEmptyState className="mt-[97px]" onRegister={openRegistration} />
      )}
      {isRegisterOpen && (
        <ClosetPhotoPicker onClose={() => navigate(-1)} onSelect={handlePhotoSelected} />
      )}
    </main>
  );
}
