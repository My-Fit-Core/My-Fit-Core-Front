import { useEffect, useRef, useState } from 'react';
import {
  Navigate,
  useLocation,
  useNavigate,
  useNavigationType,
  useOutletContext,
} from 'react-router-dom';
import CategoryBottomSheet from '@/components/closet/CategoryBottomSheet';
import ClothingReviewCard from '@/components/closet/ClothingReviewCard';
import SaveFailureDialog from '@/components/closet/SaveFailureDialog';
import Button from '@/components/common/Button';
import Icon from '@/components/common/Icon';
import {
  CLOTHING_CATEGORIES,
  CLOTHING_CATEGORY_IDS,
  getClothingSubcategoryLabel,
  isClothingClassification,
} from '@/constants/clothingCategories';
import { addClosetItems } from '@/mocks/closetItems';
import type { DetectedItem } from '@/mocks/closetPhotoAnalysis';
import type { ClothingClassification, ClothingItem, ClothingThickness } from '@/types/clothing';
import type { ClosetRegistrationContext } from './ClosetRegistrationLayout';

type ReviewItem = Omit<DetectedItem, 'classification'> & {
  classification: ClothingClassification | null;
  thickness: ClothingThickness;
};

function readClassification(value: unknown): ClothingClassification | null {
  if (
    !value ||
    typeof value !== 'object' ||
    !('category' in value) ||
    !('subcategory' in value) ||
    typeof value.subcategory !== 'string'
  )
    return null;
  const category = CLOTHING_CATEGORY_IDS.find((id) => id === value.category);
  if (!category) return null;
  const candidate = { category, subcategory: value.subcategory };
  return isClothingClassification(candidate) ? candidate : null;
}

function readReviewItems(state: unknown): ReviewItem[] {
  if (
    !state ||
    typeof state !== 'object' ||
    !('detectedItems' in state) ||
    !Array.isArray(state.detectedItems)
  )
    return [];
  const items: ReviewItem[] = [];
  const ids = new Set<string>();
  for (const item of state.detectedItems) {
    if (
      !item ||
      typeof item.id !== 'string' ||
      !item.id.trim() ||
      ids.has(item.id) ||
      typeof item.name !== 'string' ||
      typeof item.imageUrl !== 'string'
    )
      return [];
    ids.add(item.id);
    items.push({
      id: item.id,
      name: item.name,
      imageUrl: item.imageUrl,
      classification: readClassification(item.classification),
      thickness: '보통',
    });
  }
  return items;
}

function ReviewForm({
  initialItems,
  failFirstSave,
  originalPhoto,
}: {
  initialItems: ReviewItem[];
  failFirstSave: boolean;
  originalPhoto: File;
}) {
  const navigate = useNavigate();
  const [items, setItems] = useState(initialItems);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'failed'>('idle');
  const pendingSave = useRef<number | null>(null);
  const shouldFail = useRef(failFirstSave);
  const editingItem = items.find((item) => item.id === editingId);
  const canSave = items.length > 0 && items.every((item) => item.classification !== null);
  const showSaveProgress = saveState !== 'idle';
  const isSaving = saveState === 'saving';

  useEffect(
    () => () => {
      if (pendingSave.current !== null) window.clearTimeout(pendingSave.current);
    },
    [],
  );

  function updateItem(
    id: string,
    changes: Partial<Pick<ReviewItem, 'classification' | 'thickness'>>,
  ) {
    setItems((current) => current.map((item) => (item.id === id ? { ...item, ...changes } : item)));
  }

  function handleSave() {
    if (!canSave || pendingSave.current !== null) return;
    const confirmed: ClothingItem[] = [];
    for (const { id, name, imageUrl, classification, thickness } of items) {
      if (!classification) return;
      confirmed.push({
        id,
        name,
        imageUrl,
        originalPhoto,
        classification,
        ...(CLOTHING_CATEGORIES[classification.category].supportsThickness && { thickness }),
      });
    }
    setSaveState('saving');
    pendingSave.current = window.setTimeout(() => {
      pendingSave.current = null;
      if (shouldFail.current) {
        shouldFail.current = false;
        setSaveState('failed');
        return;
      }
      try {
        addClosetItems(confirmed);
      } catch {
        setSaveState('failed');
        return;
      }
      navigate('/closet', { replace: true });
    }, 650);
  }

  return (
    <main className="mx-auto flex h-dvh w-full max-w-[480px] flex-col bg-white px-5 pt-[max(48px,env(safe-area-inset-top))] pb-[max(32px,env(safe-area-inset-bottom))] text-[#27272c]">
      <header>
        <div className="-mx-2.5 flex justify-between">
          <button
            type="button"
            aria-label="사진 선택으로 돌아가기"
            disabled={isSaving}
            onClick={() => navigate('/closet/add', { replace: true })}
            className="grid size-11 place-items-center"
          >
            <Icon name="prev" />
          </button>
          <button
            type="button"
            aria-label="검수 취소"
            disabled={isSaving}
            onClick={() => navigate('/closet', { replace: true })}
            className="grid size-11 place-items-center"
          >
            <Icon name="delete" />
          </button>
        </div>
        <h1 className="mt-1 text-subheading1-ko">
          {items.length === initialItems.length && saveState === 'idle'
            ? `${items.length}벌의 옷을 찾았어요`
            : `저장할 옷 ${items.length}벌`}
        </h1>
        <p className="mt-2.5 text-caption-ko text-[#70737d]">
          {showSaveProgress
            ? `선택한 ${items.length}벌을 내 옷장에 저장하고 있어요`
            : '분류와 두께를 확인하고, 잘못 찾은 옷은 제외해 주세요'}
        </p>
      </header>
      <fieldset
        disabled={isSaving}
        className="mt-2 min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain"
      >
        <ul aria-label="검출 의류" className="grid grid-cols-2 items-start gap-x-3 gap-y-[14px]">
          {items.map((item) => {
            const category =
              item.classification && CLOTHING_CATEGORIES[item.classification.category];
            return (
              <ClothingReviewCard
                key={item.id}
                name={item.name}
                imageUrl={item.imageUrl}
                categoryLabel={
                  category && item.classification
                    ? `${category.label} > ${getClothingSubcategoryLabel(item.classification)}`
                    : '카테고리 미확정'
                }
                thickness={category?.supportsThickness ? item.thickness : null}
                onExclude={() =>
                  setItems((current) => current.filter((other) => other.id !== item.id))
                }
                onEdit={() => setEditingId(item.id)}
                onThicknessChange={(thickness) => updateItem(item.id, { thickness })}
              />
            );
          })}
        </ul>
      </fieldset>
      <footer className="pt-1">
        <p aria-live="polite" className="mb-2 text-caption-ko text-[#70737d]">
          {!items.length
            ? '저장할 옷이 없어요'
            : !canSave
              ? '남은 옷의 카테고리를 선택해 주세요'
              : '누락된 옷은 저장 후 다시 촬영할 수 있어요'}
        </p>
        <Button
          disabled={!canSave || isSaving}
          state={canSave ? 'selected' : 'default'}
          aria-pressed={undefined}
          onClick={handleSave}
        >
          {showSaveProgress ? '저장중…' : '저장하기'}
        </Button>
      </footer>
      {editingItem && (
        <CategoryBottomSheet
          mode="edit"
          open
          value={editingItem.classification}
          onApply={(classification) => updateItem(editingItem.id, { classification })}
          onClose={() => setEditingId(null)}
        />
      )}
      {saveState === 'failed' && (
        <SaveFailureDialog onClose={() => setSaveState('idle')} onRetry={handleSave} />
      )}
    </main>
  );
}

export default function ClosetReviewPage() {
  const location = useLocation();
  const navigationType = useNavigationType();
  const [originalPhoto] = useOutletContext<ClosetRegistrationContext>();
  const initialItems = readReviewItems(location.state);
  // 브라우저가 새로고침 후 복원한 history.state로 지난 분석을 다시 저장하지 않는다.
  if (navigationType === 'POP' || !originalPhoto || !initialItems.length)
    return <Navigate to="/closet/add" replace />;
  return (
    <ReviewForm
      key={location.key}
      initialItems={initialItems}
      originalPhoto={originalPhoto}
      failFirstSave={new URLSearchParams(location.search).get('mock') === 'save-error'}
    />
  );
}
