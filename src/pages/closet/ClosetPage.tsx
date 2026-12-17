import { motion } from '@/comparison';
import { Rack, ViewSwitch, QuickCategories } from '@/components/closet/MotionRack';
import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { ApiError } from '@/apis/client';
import mascot from '@/assets/images/closet-empty-mascot.png';
import CategoryBottomSheet from '@/components/closet/CategoryBottomSheet';
import CategoryFilterTrigger from '@/components/closet/CategoryFilterTrigger';
import ClosetEmptyState from '@/components/closet/ClosetEmptyState';
import ClosetItemCard from '@/components/closet/ClosetItemCard';
import ClosetPhotoPicker from '@/components/closet/ClosetPhotoPicker';
import ClosetReadStatus from '@/components/closet/ClosetReadStatus';
import { useHeader } from '@/components/layout/HeaderContext';
import {
  CLOTHING_CATEGORY_IDS,
  getClothingCategoryLabel,
  getClothingSubcategoryLabel,
  isClothingClassification,
} from '@/constants/clothingCategories';
import { useClosetItems } from '@/hooks/useClosetItems';
import type { ClothingCategoryFilter, ClothingDisplayItem } from '@/types/clothing';

import { useClosetRegistration } from './closetRegistration';

const AUTO_PAGE_LIMIT = 3;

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

function matchesFilter(
  classification: ClothingDisplayItem['classification'],
  filter: ClothingCategoryFilter,
) {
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
  useHeader({
    type: 'logo',
    showBack: true,
    add: { label: '옷 등록하기', onClick: openRegistration },
  });
  const {
    items,
    garments,
    status,
    totalCount,
    pageCount,
    hasNextPage,
    isLoadingMore,
    isRefreshing,
    error,
    paginationError,
    refreshError,
    loadMore,
    refresh,
    retry,
  } = useClosetItems();
  const filter = getCategoryFilter(searchParams);
  const slide = motion && searchParams.get('display') !== 'cards';
  function switchView(next: boolean) {
    const params = new URLSearchParams(searchParams);
    if (next) params.delete('display');
    else params.set('display', 'cards');
    setSearchParams(params, { replace: true });
  }
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const filteredItems = items.filter(({ classification }) => matchesFilter(classification, filter));
  const listError = error ?? paginationError ?? refreshError;
  const canAutoLoad =
    status === 'success' && hasNextPage && pageCount < AUTO_PAGE_LIMIT && !listError;
  const listErrorMessage =
    listError instanceof ApiError && listError.status === 429
      ? '요청이 많아요. 잠시 후 다시 시도해 주세요.'
      : listError instanceof ApiError && listError.code === 'REPEATED_CURSOR'
        ? '같은 목록이 반복되어 전체 의류 수를 확인하지 못했어요.'
        : status === 'error'
          ? '옷장을 불러오지 못했어요.'
          : '의류 목록을 더 불러오지 못했어요.';
  const filterLabel =
    filter.kind === 'category'
      ? getClothingCategoryLabel(filter.category)
      : filter.kind === 'subcategory'
        ? getClothingSubcategoryLabel(filter.classification)
        : '';

  useEffect(() => {
    if (canAutoLoad && !isLoadingMore && !isRefreshing) void loadMore();
  }, [canAutoLoad, isLoadingMore, isRefreshing, loadMore, pageCount]);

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

  function handlePhotoSelected(file: File, rest: File[]) {
    selectPhoto(file, rest);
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
      {status === 'idle' || status === 'loading' ? (
        <p role="status" className="mt-[27px] text-body2-ko">
          {status === 'idle' ? '로그인하면 옷장을 볼 수 있어요.' : '옷장을 불러오는 중이에요.'}
        </p>
      ) : status === 'error' ? (
        <div className="mt-[27px]">
          <ClosetReadStatus error={error} message={listErrorMessage} retry={retry} />
        </div>
      ) : totalCount === 0 ? (
        <ClosetEmptyState className="mt-[97px]" onRegister={openRegistration} />
      ) : (
        <>
          <div
            className={
              motion ? 'mt-2 flex items-center gap-2' : 'mt-[27px] flex items-center gap-2'
            }
          >
            <CategoryFilterTrigger
              value={filter}
              onOpen={() => setIsFilterOpen(true)}
              showClosetIcon={false}
              totalItemCount={totalCount}
              className={
                motion
                  ? 'flex-1 max-[365px]:px-2! max-[365px]:gap-1! max-[365px]:[&>span]:whitespace-normal! max-[365px]:[&>span]:break-keep'
                  : 'flex-1'
              }
            />
            {motion && <ViewSwitch slide={slide} change={switchView} />}
          </div>
          {motion && <QuickCategories filter={filter} change={setFilter} />}
          <CategoryBottomSheet
            mode="filter"
            open={isFilterOpen}
            value={filter}
            onChange={setFilter}
            onClose={() => setIsFilterOpen(false)}
          />
          {filter.kind !== 'all' && totalCount !== null && (
            <p role="status" className="sr-only">
              필터 결과 {filteredItems.length}벌, 옷장 전체 {totalCount}벌
            </p>
          )}
          {filteredItems.length > 0 && motion ? (
            <Rack
              key={filterLabel}
              items={filteredItems}
              garments={garments}
              slide={slide}
              onRemoved={() => void refresh()}
            />
          ) : filteredItems.length > 0 ? (
            <ul aria-label="내 옷 목록" className="mt-[14px] grid grid-cols-2 gap-x-3 gap-y-[14px]">
              {filteredItems.map((item) => (
                <li key={item.id} className="min-w-0">
                  <ClosetItemCard
                    item={item}
                    mode="browse"
                    showSubcategory
                    lazyImage
                    onOpen={(id) =>
                      navigate(`/closet/${encodeURIComponent(id)}`, { state: { fromCloset: true } })
                    }
                  />
                </li>
              ))}
            </ul>
          ) : totalCount !== null ? (
            <div className="mt-6 flex min-h-[338px] flex-col items-center justify-center gap-2 px-5 text-center">
              <img src={mascot} alt="" className="size-[214px] object-contain" />
              <p className="text-body1-ko text-black">{filterLabel}에 해당하는 옷이 없어요</p>
            </div>
          ) : null}
          {listError ? (
            <div className="mt-4">
              <ClosetReadStatus error={listError} message={listErrorMessage} retry={retry} />
            </div>
          ) : isLoadingMore || canAutoLoad ? (
            <p role="status" className="mt-4 text-body2-ko">
              다음 의류를 불러오는 중이에요.
            </p>
          ) : hasNextPage ? (
            <div className="mt-4 text-body2-ko">
              {filteredItems.length === 0 && (
                <p>받은 목록에 해당하는 옷이 없어요. 다음 목록을 확인해 주세요.</p>
              )}
              <button
                type="button"
                className="min-h-11 underline underline-offset-4"
                onClick={loadMore}
                disabled={isRefreshing}
              >
                의류 더 불러오기
              </button>
            </div>
          ) : null}
        </>
      )}
      {isRegisterOpen && (
        <ClosetPhotoPicker onClose={() => navigate(-1)} onSelect={handlePhotoSelected} />
      )}
    </main>
  );
}
