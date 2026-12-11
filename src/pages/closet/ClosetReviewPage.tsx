import { useEffect, useRef, useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import CategoryBottomSheet from '@/components/closet/CategoryBottomSheet';
import ClothingReviewCard from '@/components/closet/ClothingReviewCard';
import SaveFailureDialog from '@/components/closet/SaveFailureDialog';
import Button from '@/components/common/Button';
import { useHeader } from '@/components/layout/HeaderContext';
import {
  CLOTHING_CATEGORIES,
  CLOTHING_CATEGORY_IDS,
  getClothingSubcategoryLabel,
  isClothingClassification,
} from '@/constants/clothingCategories';
import { addClosetItems } from '@/mocks/closetItems';
import { demoLogin } from '@/services/auth';
import type { ServerReview } from '@/hooks/useGarmentAnalysis';
import type { ClothingClassification, ClothingItem } from '@/types/clothing';
import {
  completedRegistrationKeys,
  useClosetRegistration,
  type RegistrationEntryState,
  type ReviewItem,
} from './closetRegistration';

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
      colorHex: typeof item.colorHex === 'string' ? item.colorHex : undefined,
      classification: readClassification(item.classification),
      thickness: '보통',
    });
  }
  return items;
}

function ReviewForm({
  initialItems,
  items,
  setItems,
  failFirstSave,
  originalPhoto,
  onBack,
  onFinish,
}: {
  initialItems: ReviewItem[];
  items: ReviewItem[];
  setItems: (update: (items: ReviewItem[]) => ReviewItem[]) => void;
  failFirstSave: boolean;
  originalPhoto: File;
  onBack: () => void;
  onFinish: () => void;
}) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'failed'>('idle');
  const pendingSave = useRef<number | null>(null);
  const shouldFail = useRef(failFirstSave);
  const editingItem = items.find((item) => item.id === editingId);
  const canSave = items.length > 0 && items.every((item) => item.classification !== null);
  const isSaving = saveState === 'saving';

  useHeader({
    type: 'back-only',
    showBack: !isSaving,
    onBack,
    right: isSaving ? null : { icon: 'delete', label: '검수 취소', onClick: onFinish },
  });

  useEffect(
    () => () => {
      if (pendingSave.current !== null) window.clearTimeout(pendingSave.current);
    },
    [],
  );

  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
  }, []);

  function updateItem(
    id: string,
    changes: Partial<Pick<ReviewItem, 'classification' | 'thickness'>>,
  ) {
    setItems((current) => current.map((item) => (item.id === id ? { ...item, ...changes } : item)));
  }

  function handleSave() {
    if (!canSave || pendingSave.current !== null) return;
    const confirmed: ClothingItem[] = [];
    for (const { id, name, imageUrl, colorHex, classification, thickness } of items) {
      if (!classification) return;
      confirmed.push({
        id,
        name,
        imageUrl,
        colorHex,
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
      onFinish();
    }, 650);
  }

  return (
    <main className="flex h-[calc(100dvh-100px)] min-h-[350px] w-full flex-col bg-white pb-[max(32px,env(safe-area-inset-bottom))] text-black">
      <div>
        <h1 ref={headingRef} tabIndex={-1} className="mt-1 text-subheading1-ko outline-none!">
          {items.length === initialItems.length && saveState === 'idle'
            ? `${items.length}벌의 옷을 찾았어요`
            : `저장할 옷 ${items.length}벌`}
        </h1>
        <p className="mt-2.5 text-caption-ko text-black/60">
          {isSaving
            ? `선택한 ${items.length}벌을 내 옷장에 저장하고 있어요`
            : '분류와 두께를 확인하고, 잘못 찾은 옷은 제외해 주세요'}
        </p>
        <p className="mt-1 text-caption-ko text-black/60">시연용 Mock 분석 결과예요</p>
      </div>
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
                colorHex={item.colorHex}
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
        <p aria-live="polite" className="mb-2 text-caption-ko text-black/60">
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
          {isSaving ? '저장중…' : '저장하기'}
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

function ReturnToPreviousPhoto() {
  const navigate = useNavigate();
  const redirected = useRef(false);
  useEffect(() => {
    if (redirected.current) return;
    redirected.current = true;
    navigate(-1);
  }, [navigate]);
  return null;
}

function ServerReviewBoundary({ result }: { result: ServerReview }) {
  const navigate = useNavigate();
  useHeader({ type: 'back-only', onBack: () => navigate('/closet/add', { replace: true }) });
  return (
    <main className="mt-12 grid gap-4">
      <h1 className="text-subheading1-ko">
        {result.status === 'partial_failed' ? '일부 옷의 분석이 끝났어요' : '사진 분석이 끝났어요'}
      </h1>
      <p className="text-body2-ko">분석 결과의 검수와 옷장 저장 기능은 준비 중이에요.</p>
      <Button onClick={() => navigate('/closet', { replace: true })}>옷장으로</Button>
    </main>
  );
}

export default function ClosetReviewPage() {
  const { serverReview } = useClosetRegistration();
  if (demoLogin) return <DemoReviewPage />;
  return serverReview ? (
    <ServerReviewBoundary result={serverReview} />
  ) : (
    <Navigate to="/closet/add" replace />
  );
}

function DemoReviewPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { photo, analysis, setAnalysis } = useClosetRegistration();
  const finishing = useRef(false);
  const { fromCloset, addKey } = (location.state as RegistrationEntryState | null) ?? {};
  const initialItems = readReviewItems(location.state);
  const failFirstSave = new URLSearchParams(location.search).get('mock') === 'save-error';
  const addPath = failFirstSave ? '/closet/add?mock=save-error' : '/closet/add';
  if (!photo || !analysis || analysis.detectedItems[0]?.id !== initialItems[0]?.id) {
    // A restored review entry already has its photo entry behind it.
    return fromCloset === true && addKey ? (
      <ReturnToPreviousPhoto />
    ) : (
      <Navigate to={addPath} replace />
    );
  }

  return (
    <ReviewForm
      key={location.key}
      initialItems={initialItems}
      items={analysis.draft ?? initialItems}
      setItems={(update) =>
        setAnalysis(
          (current) => current && { ...current, draft: update(current.draft ?? initialItems) },
        )
      }
      failFirstSave={failFirstSave}
      originalPhoto={photo.file}
      onBack={() => {
        if (fromCloset === true) navigate(-1);
        else navigate(addPath, { replace: true });
      }}
      onFinish={() => {
        if (finishing.current) return;
        finishing.current = true;
        completedRegistrationKeys.add(location.key);
        if (addKey) completedRegistrationKeys.add(addKey);
        // In-app history holds closet → add → review. Return to the existing closet entry.
        if (fromCloset === true) navigate(-2);
        else navigate('/closet', { replace: true });
      }}
    />
  );
}
