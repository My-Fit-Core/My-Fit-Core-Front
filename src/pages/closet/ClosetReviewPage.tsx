import { MotionPacking, MotionReviewCard } from '@/components/closet/MotionRegistration';
import { motion } from '@/comparison';
import { useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { getSignedImageUrl } from '@/apis/closet';
import emptyImage from '@/assets/images/closet/empty.png';
import ClosetReadStatus from '@/components/closet/ClosetReadStatus';
import ConfirmDialog from '@/components/common/ConfirmDialog';
import { garmentReviewError, useGarmentReview } from '@/hooks/useGarmentReview';
import { MyProfileContext } from '@/hooks/useMyProfile';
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
import type { ClothingClassification, ClothingItem, ClothingThickness } from '@/types/clothing';
import {
  canSaveDraft,
  aiSuggestions,
  draftReviewItem,
  editClassification,
  reviewLabels,
  reviewable,
  type GarmentReviewSession,
} from './garmentReview';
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

function DemoReviewForm({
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
  /** saved: 저장을 마쳤으면 true, 검수 취소면 false */
  onFinish: (saved: boolean) => void;
}) {
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'failed'>('idle');
  const pendingSave = useRef<number | null>(null);
  const shouldFail = useRef(failFirstSave);
  const canSave = items.length > 0 && items.every((item) => item.classification !== null);
  const isSaving = saveState === 'saving';

  useHeader({
    type: 'back-only',
    showBack: !isSaving,
    onBack,
    right: isSaving ? null : { icon: 'delete', label: '검수 취소', onClick: () => onFinish(false) },
  });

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
      onFinish(true);
    }, 650);
  }

  return (
    <ReviewContent
      heading={
        items.length === initialItems.length && saveState === 'idle'
          ? `${items.length}벌의 옷을 찾았어요`
          : `저장할 옷 ${items.length}벌`
      }
      description={
        isSaving
          ? `선택한 ${items.length}벌을 내 옷장에 저장하고 있어요`
          : motion
            ? '사진을 눌러 저장할 옷을 고르고 이름을 눌러 분류를 바꾸세요.'
            : '분류와 두께를 확인하고, 잘못 찾은 옷은 제외해 주세요'
      }
      notice="시연용 Mock 분석 결과예요"
      items={items.map((item) => {
        const category = item.classification && CLOTHING_CATEGORIES[item.classification.category];
        return {
          ...item,
          categoryLabel:
            category && item.classification
              ? `${category.label} > ${getClothingSubcategoryLabel(item.classification)}`
              : '카테고리 미확정',
          thickness: category?.supportsThickness ? item.thickness : null,
        };
      })}
      locked={isSaving}
      canSave={canSave && !isSaving}
      saveLabel={isSaving ? '저장중…' : '저장하기'}
      onSave={handleSave}
      onExclude={(id) => setItems((current) => current.filter((item) => item.id !== id))}
      onClassification={(id, classification) => updateItem(id, { classification })}
      onThickness={(id, thickness) => updateItem(id, { thickness })}
      guidance={
        !items.length
          ? '저장할 옷이 없어요'
          : !canSave
            ? '남은 옷의 카테고리를 선택해 주세요'
            : '누락된 옷은 저장 후 다시 촬영할 수 있어요'
      }
    >
      {saveState === 'failed' && (
        <SaveFailureDialog onClose={() => setSaveState('idle')} onRetry={handleSave} />
      )}
    </ReviewContent>
  );
}

type ReviewCard = {
  excluded?: boolean;
  id: string;
  name: string;
  imageUrl: string | null;
  categoryLabel: string;
  classification: ClothingClassification | null;
  thickness: ClothingThickness | null;
  suggestions?: ClothingClassification[];
};

function ReviewContent({
  heading,
  description,
  notice,
  items,
  locked,
  canSave,
  saveLabel,
  guidance,
  onSave,
  onExclude,
  onClassification,
  onThickness,
  onChoosePhoto,
  children,
}: {
  heading: string;
  description: string;
  notice?: ReactNode;
  items: ReviewCard[];
  locked: boolean;
  canSave: boolean;
  saveLabel: string;
  guidance: ReactNode;
  onSave: () => void;
  onExclude: (id: string) => void;
  onClassification: (id: string, classification: ClothingClassification) => void;
  onThickness: (id: string, thickness: ClothingThickness) => void;
  onChoosePhoto?: () => void;
  children?: ReactNode;
}) {
  const { photo } = useClosetRegistration();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const grid = useRef<HTMLUListElement>(null);
  const [reveal, setReveal] = useState(
    () => !motion || matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  useEffect(() => {
    if (reveal || !grid.current) return;
    let active = true;
    const ready = () => {
      if (active) setReveal(true);
    };
    const timer = window.setTimeout(ready, 1800);
    const photos = Array.from(
      grid.current.querySelectorAll<HTMLImageElement>('li img.motion-piece'),
    );
    void Promise.allSettled(photos.map((img) => img.decode())).then(ready);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [reveal]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const editingItem = items.find((item) => item.id === editingId);

  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
  }, []);

  return (
    <main className="flex h-[calc(100dvh-100px)] min-h-[350px] w-full flex-col bg-white pb-[max(32px,env(safe-area-inset-bottom))] text-black">
      <div>
        <h1 ref={headingRef} tabIndex={-1} className="mt-1 text-subheading1-ko outline-none!">
          {heading}
        </h1>
        <p className="mt-2.5 text-caption-ko text-black/60">{description}</p>
        {notice && <div className="mt-1 text-caption-ko text-black/60">{notice}</div>}
      </div>
      <fieldset
        disabled={locked}
        className="relative mt-2 min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain"
      >
        {motion && photo && (
          <img
            className={
              'pointer-events-none absolute inset-0 z-10 m-auto size-[214px] rounded-codi object-contain ' +
              (reveal ? 'motion-origin' : '')
            }
            src={photo.previewUrl}
            alt=""
          />
        )}
        <ul
          ref={grid}
          data-motion={motion && reveal ? 'split' : undefined}
          style={reveal ? undefined : { visibility: 'hidden' }}
          aria-label="검출 의류"
          className="grid grid-cols-2 items-start gap-x-3 gap-y-[14px]"
        >
          {items.map((item, i) =>
            motion && !demoLogin ? (
              <MotionReviewCard
                key={item.id}
                item={item}
                order={i}
                toggle={() => onExclude(item.id)}
                edit={() => setEditingId(item.id)}
                thickness={(v) => onThickness(item.id, v)}
              />
            ) : (
              <ClothingReviewCard
                key={item.id}
                name={item.name}
                imageUrl={item.imageUrl}
                categoryLabel={item.categoryLabel}
                thickness={item.thickness}
                onExclude={() => onExclude(item.id)}
                onEdit={() => setEditingId(item.id)}
                onThicknessChange={(thickness) => onThickness(item.id, thickness)}
              />
            ),
          )}
        </ul>
      </fieldset>
      <footer className="grid gap-2 pt-1">
        <div aria-live="polite" className="text-caption-ko text-black/60">
          {guidance}
        </div>
        {onChoosePhoto && <Button onClick={onChoosePhoto}>다른 사진 선택</Button>}
        <Button
          disabled={!canSave || !reveal}
          state={canSave ? 'selected' : 'default'}
          aria-pressed={undefined}
          onClick={onSave}
        >
          {saveLabel}
        </Button>
      </footer>
      {editingItem && !locked && (
        <CategoryBottomSheet
          mode="edit"
          open
          value={editingItem.classification}
          suggestions={editingItem.suggestions}
          onApply={(classification) => onClassification(editingItem.id, classification)}
          onClose={() => setEditingId(null)}
        />
      )}
      {children}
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

function ServerReviewForm({
  session,
  signal,
}: {
  session: GarmentReviewSession;
  signal: AbortSignal;
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const { clearPhoto, remainingPhotos } = useClosetRegistration();
  const { fromCloset, addKey } = (location.state as RegistrationEntryState | null) ?? {};
  const { state, edit, save, resolveConflict, retryLoad, dismissError } = useGarmentReview(
    session,
    signal,
  );
  const [showExit, setShowExit] = useState(false);
  const finishing = useRef(false);
  const items = state.items?.filter((item) => !item.excluded) ?? [];
  const [packed, setPacked] = useState(false);
  const packing =
    motion &&
    !!state.garmentIds &&
    !packed &&
    !matchMedia('(prefers-reduced-motion: reduce)').matches;
  const count = items.length;
  useEffect(() => {
    if (!packing) return;
    const timer = window.setTimeout(
      () => setPacked(true),
      980 + Math.min(8, Math.max(0, count - 1)) * 170,
    );
    return () => clearTimeout(timer);
  }, [packing, count]);
  const blocked = packing || state.saving || Boolean(state.retryAt);
  const canSave = items.length > 0 && items.every(canSaveDraft);
  const locked = packing || state.saving || Boolean(state.confirm || state.patch || state.conflict);

  function goBack() {
    if (fromCloset && addKey) navigate(-1);
    else navigate('/closet/add', { replace: true });
  }

  function finish() {
    if (signal.aborted || finishing.current) return;
    finishing.current = true;
    completedRegistrationKeys.add(location.key);
    if (addKey) completedRegistrationKeys.add(addKey);
    clearPhoto();
    if (fromCloset && addKey) navigate(-2);
    else navigate('/closet', { replace: true });
  }

  function choosePhoto() {
    clearPhoto();
    goBack();
  }

  useHeader({
    type: 'back-only',
    showBack: !packing && !state.saving,
    onBack: goBack,
    right:
      packing || state.saving
        ? null
        : {
            icon: 'delete',
            label: '검수 취소',
            onClick: () => (state.confirm ? setShowExit(true) : finish()),
          },
  });

  // The IDs exist only after a validated initial response or replay.
  useEffect(() => {
    if (packing || !state.garmentIds || signal.aborted || finishing.current) return;
    finishing.current = true;
    completedRegistrationKeys.add(location.key);
    if (addKey) completedRegistrationKeys.add(addKey);
    // 여러 장을 골랐으면 다음 사진의 분석 화면으로 간다. 지금 등록 기록은 끝난 것으로 남긴다
    if (remainingPhotos > 0) {
      navigate('/closet/add', { replace: true, state: { fromCloset, nextPhoto: true } });
      return;
    }
    clearPhoto();
    if (fromCloset && addKey) navigate(-2);
    else navigate('/closet', { replace: true });
  }, [
    addKey,
    clearPhoto,
    fromCloset,
    location.key,
    navigate,
    remainingPhotos,
    signal,
    packing,
    state.garmentIds,
  ]);

  if (packing)
    return (
      <MotionPacking
        items={items.map((item) => ({
          id: item.server.id,
          name: reviewLabels(item).name,
          imageUrl: getSignedImageUrl(item.server.image),
        }))}
      />
    );
  if (!state.items) {
    return (
      <main className="mt-12 grid gap-4">
        <h1 className="text-subheading1-ko">검출 결과</h1>
        {state.loadError ? (
          <ClosetReadStatus
            error={state.loadError}
            message={garmentReviewError(state.loadError)}
            retry={retryLoad}
          />
        ) : (
          <p role="status" className="text-body2-ko">
            검출 결과를 불러오고 있어요.
          </p>
        )}
      </main>
    );
  }

  if (!state.items.length && !state.conflict) {
    return (
      <main className="flex min-h-[calc(100dvh-100px)] flex-col pb-[max(32px,env(safe-area-inset-bottom))]">
        <div className="flex flex-1 flex-col items-center justify-center gap-6 text-center">
          <img src={emptyImage} alt="" width={214} height={214} />
          <h1 className="text-subheading1-ko">
            {state.hasClosedDrafts ? '이미 검수가 끝난 사진이에요' : '옷을 인식하지 못했어요'}
          </h1>
          <p className="text-body2-ko text-black/60">
            {state.hasClosedDrafts
              ? '옷장에서 등록한 옷을 확인해 주세요'
              : '다른 사진을 선택해 주세요'}
          </p>
        </div>
        <Button onClick={state.hasClosedDrafts ? finish : choosePhoto}>
          {state.hasClosedDrafts ? '옷장으로' : '다른 사진 선택'}
        </Button>
      </main>
    );
  }

  function toggleSelection(id: string) {
    if (!motion) {
      edit(id, (item) => ({ ...item, excluded: true }));
      return;
    }
    const current = session.getSnapshot();
    if (
      !current.items ||
      current.saving ||
      current.patch ||
      current.conflict ||
      current.confirm ||
      current.garmentIds
    )
      return;
    session.update({
      items: current.items.map((item) =>
        item.server.id === id ? { ...item, excluded: !item.excluded } : item,
      ),
    });
  }
  const conflict = state.conflict;
  const saveLabel = state.saving ? '저장중…' : state.confirm ? '저장 결과 확인' : '저장하기';

  return (
    <ReviewContent
      heading={
        items.length === state.items.length
          ? `${items.length}벌의 옷을 찾았어요`
          : `저장할 옷 ${items.length}벌`
      }
      description={
        state.saving && !conflict
          ? `선택한 ${items.length}벌을 내 옷장에 저장하고 있어요`
          : motion
            ? '사진을 눌러 저장할 옷을 고르고 이름을 눌러 분류를 바꾸세요.'
            : '분류와 두께를 확인하고, 잘못 찾은 옷은 제외해 주세요'
      }
      notice={
        <>
          {session.result.status === 'partial_failed' && (
            <p>일부 옷의 분석이 끝나지 않았어요. 누락된 옷은 다른 사진으로 등록할 수 있어요.</p>
          )}
          {state.imageWarning && <p>일부 누끼 이미지를 다시 불러오지 못했어요.</p>}
        </>
      }
      items={(motion ? state.items : items).map((item) => ({
        ...reviewLabels(item),
        excluded: item.excluded,
        id: item.server.id,
        imageUrl: getSignedImageUrl(item.server.image),
        classification: item.classification,
        thickness: item.thickness,
        suggestions: aiSuggestions(item.server),
      }))}
      locked={locked}
      canSave={!blocked && !conflict && (canSave || Boolean(state.confirm))}
      guidance={
        conflict ? (
          <div className="grid gap-1" role="status">
            <p>서버에서 검출 결과가 변경됐어요. 최신 정보와 편집값을 확인해 주세요.</p>
            {conflict.latest && (
              <ul className="max-h-28 overflow-y-auto">
                {items.map((item) => {
                  const latest = conflict.latest?.find((draft) => draft.id === item.server.id);
                  if (latest?.version === item.server.version && reviewable(latest)) return null;
                  const label =
                    latest && reviewable(latest)
                      ? reviewLabels(draftReviewItem(latest)).categoryLabel
                      : '검수 종료';
                  const updated =
                    latest && reviewable(latest) ? draftReviewItem(latest).thickness : null;
                  return (
                    <li key={item.server.id}>
                      {reviewLabels(item).name} · 서버 분류 {label}
                      {updated && ` · ${updated}`}
                    </li>
                  );
                })}
              </ul>
            )}
            <Button disabled={blocked} onClick={() => void resolveConflict()}>
              {conflict.latest ? '변경 확인하고 검수 계속하기' : '최신 결과 확인'}
            </Button>
          </div>
        ) : state.confirm ? (
          '이전 저장 결과를 확인한 뒤 검수를 마칠 수 있어요.'
        ) : state.patch ? (
          '이전 수정이 반영됐는지 확인한 뒤 저장해요.'
        ) : !items.length ? (
          motion ? (
            '저장할 옷을 선택하세요.'
          ) : (
            '저장할 옷이 없어요. 다른 사진을 선택하거나 검수를 종료해 주세요.'
          )
        ) : !canSave ? (
          '남은 옷의 카테고리를 선택해 주세요'
        ) : (
          '누락된 옷은 저장 후 다시 촬영할 수 있어요'
        )
      }
      saveLabel={motion && saveLabel === '저장하기' ? items.length + '벌 옷장에 저장' : saveLabel}
      onSave={() => void save()}
      onExclude={toggleSelection}
      onClassification={(id, classification) =>
        edit(id, (item) => editClassification(item, classification))
      }
      onThickness={(id, thickness) => edit(id, (item) => ({ ...item, thickness }))}
      onChoosePhoto={!items.length && !locked ? choosePhoto : undefined}
    >
      {!!state.saveError && !showExit && (
        <SaveFailureDialog
          description={garmentReviewError(state.saveError)}
          retryLabel={conflict ? '최신 결과 확인' : state.confirm ? '저장 결과 확인' : '다시 저장'}
          retryDisabled={blocked}
          onClose={dismissError}
          onRetry={() => void (conflict ? resolveConflict() : save())}
        />
      )}
      {showExit && (
        <ConfirmDialog
          title="검수를 종료할까요?"
          description="저장 응답을 확인하지 못했어요. 종료하면 옷장에서 등록 여부를 확인해 주세요."
          confirmLabel="검수 종료"
          onConfirm={finish}
          onCancel={() => setShowExit(false)}
        />
      )}
    </ReviewContent>
  );
}

export default function ClosetReviewPage() {
  const live = useContext(MyProfileContext);
  const { garmentReview, photo } = useClosetRegistration();
  if (demoLogin) return <DemoReviewPage />;
  const result = garmentReview?.result;
  if (
    !result ||
    !live ||
    live.signal.aborted ||
    result.mode !== 'server' ||
    live.account.id !== result.userId ||
    photo?.task?.userId !== result.userId ||
    photo.task.upload.batchId !== result.batchId ||
    photo.task.job?.id !== result.jobId ||
    photo.task.job.status !== result.status ||
    (result.status !== 'succeeded' && result.status !== 'partial_failed')
  )
    return <Navigate to="/closet/add" replace />;

  return <ServerReviewForm key={result.batchId} session={garmentReview} signal={live.signal} />;
}

function DemoReviewPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { photo, analysis, setAnalysis, remainingPhotos } = useClosetRegistration();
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
    <DemoReviewForm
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
      onFinish={(saved) => {
        if (finishing.current) return;
        finishing.current = true;
        completedRegistrationKeys.add(location.key);
        if (addKey) completedRegistrationKeys.add(addKey);
        if (saved && remainingPhotos > 0) {
          navigate(addPath, { replace: true, state: { fromCloset, nextPhoto: true } });
          return;
        }
        // In-app history holds closet → add → review. Return to the existing closet entry.
        if (fromCloset === true) navigate(-2);
        else navigate('/closet', { replace: true });
      }}
    />
  );
}
