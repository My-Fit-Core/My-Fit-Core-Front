import { useRef, useState, type FormEvent } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { ApiError } from '@/apis/client';
import {
  getGarment,
  isGarmentId,
  updateGarment,
  type ClosetReadOptions,
  type Garment,
  type GarmentPatch,
} from '@/apis/closet';
import CategoryBottomSheet from '@/components/closet/CategoryBottomSheet';
import CategoryFilterTrigger from '@/components/closet/CategoryFilterTrigger';
import ClosetItemScreen, { ClosetItemUnavailable } from '@/components/closet/ClosetItemScreen';
import ClothingImage from '@/components/closet/ClothingImage';
import GarmentReadStatus from '@/components/closet/GarmentReadStatus';
import Button from '@/components/common/Button';
import StyleTag from '@/components/common/StyleTag';
import TextField from '@/components/common/TextField';
import {
  CLOTHING_CATEGORY_IDS,
  getClothingCategoryLabel,
  getClothingSubcategoryLabel,
} from '@/constants/clothingCategories';
import { CLOTHING_THICKNESS_OPTIONS } from '@/constants/clothingThickness';
import { useGarmentDetail } from '@/hooks/useGarmentDetail';
import { useGarmentMutationOptions } from '@/hooks/useGarmentMutationOptions';
import { getClosetItemById, updateClosetItem } from '@/mocks/closetItems';
import { demoLogin } from '@/services/auth';
import type {
  ClothingCategoryFilter,
  ClothingClassification,
  ClothingDisplayItem,
} from '@/types/clothing';
import {
  garmentMutationError,
  isUncertainGarmentMutation,
  toGarmentDetailItem,
} from '@/utils/garmentDetails';
import {
  createGarmentDraft,
  garmentMatchesPatch,
  getGarmentDraftErrors,
  getGarmentPatchAttributes,
  rebaseGarmentDraft,
  supportsGarmentThickness,
} from '@/utils/garmentEdit';

const FIELD_LABEL = 'text-body2-ko text-black/60';
const EDIT_TITLE = '의류 정보 수정';

type SaveReview = {
  reason: 'conflict' | 'uncertain';
  patch: GarmentPatch;
  latest?: Garment;
  readError?: unknown;
};

function getCategoryFilter(
  classification: ClothingClassification | null,
  category: ClothingDisplayItem['classification']['category'],
): ClothingCategoryFilter {
  if (classification) return { kind: 'subcategory', classification };
  const knownCategory = CLOTHING_CATEGORY_IDS.find((id) => id === category);
  return knownCategory ? { kind: 'category', category: knownCategory } : { kind: 'all' };
}

function LatestGarment({ garment }: { garment: Garment }) {
  const item = toGarmentDetailItem(garment);
  const { classification } = item;
  return (
    <dl className="grid gap-1 wrap-anywhere whitespace-pre-wrap">
      <div>
        <dt className="inline">이름 </dt>
        <dd className="inline">{garment.attributes.name?.trim() || '미설정'}</dd>
      </div>
      <div>
        <dt className="inline">카테고리 </dt>
        <dd className="inline">
          {getClothingCategoryLabel(classification.category)}
          {classification.subcategory && ` > ${getClothingSubcategoryLabel(classification)}`}
        </dd>
      </div>
      {supportsGarmentThickness(classification.category) && (
        <div>
          <dt className="inline">두께 </dt>
          <dd className="inline">{item.thickness ?? '미설정'}</dd>
        </div>
      )}
      <div>
        <dt className="inline">비고 </dt>
        <dd className="inline">{item.memo || '미설정'}</dd>
      </div>
    </dl>
  );
}

function ClothingEditForm({
  item,
  garment,
  returnToDetail,
}: {
  item: ClothingDisplayItem;
  garment?: Garment;
  returnToDetail: () => void;
}) {
  const [base, setBase] = useState(garment);
  const [draft, setDraft] = useState(() => createGarmentDraft(item, garment));
  const [isCategoryOpen, setIsCategoryOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [review, setReview] = useState<SaveReview>();
  const submission = useRef<'idle' | 'pending' | 'done'>('idle');
  const getOptions = useGarmentMutationOptions();
  const category =
    draft.classification?.category ?? base?.attributes.category ?? item.classification.category;
  const supportsThickness = supportsGarmentThickness(category);
  const isNameRequired = !base || Boolean(base.attributes.name?.trim());
  const errors = getGarmentDraftErrors(draft, isNameRequired);
  const inputsValid = !errors.name && !errors.memo && !errors.classification;
  const canSave = inputsValid && !isSaving && !review;

  function applyClassification(classification: ClothingClassification) {
    const nextSupportsThickness = supportsGarmentThickness(classification.category);
    setDraft({
      ...draft,
      classification,
      thickness: nextSupportsThickness ? (supportsThickness ? draft.thickness : '보통') : undefined,
    });
  }

  function finishEditing() {
    submission.current = 'done';
    returnToDetail();
  }

  async function checkSavedGarment(pending: SaveReview, options: ClosetReadOptions) {
    try {
      const latest = await getGarment(item.id, options);
      options.signal.throwIfAborted();
      if (pending.reason === 'uncertain') {
        if (
          latest.version > pending.patch.expected_version &&
          garmentMatchesPatch(latest, pending.patch)
        ) {
          finishEditing();
          return;
        }
        if (latest.version === pending.patch.expected_version) {
          setReview(undefined);
          setFeedback(
            '서버에서 변경사항을 확인하지 못했어요. 입력값을 확인한 뒤 다시 저장할 수 있어요.',
          );
          return;
        }
      }
      const { reason, patch } = pending;
      setReview(
        latest.version > patch.expected_version ? { reason, patch, latest } : { reason, patch },
      );
    } catch (error) {
      if (!options.signal.aborted) setReview({ ...pending, readError: error });
    }
  }

  async function retryCheck() {
    const options = getOptions();
    if (!review || !options || submission.current !== 'idle') return;
    submission.current = 'pending';
    setIsSaving(true);
    try {
      await checkSavedGarment(review, options);
    } finally {
      if (!options.signal.aborted && submission.current === 'pending') {
        submission.current = 'idle';
        setIsSaving(false);
      }
    }
  }

  function useLatestVersion() {
    if (!review?.latest || submission.current !== 'idle') return;
    setDraft(rebaseGarmentDraft(draft, review.patch, review.latest));
    setBase(review.latest);
    setReview(undefined);
    setFeedback('최신 정보를 반영했어요. 저장할 내용을 확인한 뒤 다시 저장해 주세요.');
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSave || !draft.classification || submission.current !== 'idle') return;
    if (demoLogin) {
      const saved = updateClosetItem(item.id, {
        ...draft,
        classification: draft.classification,
      });
      if (saved) finishEditing();
      return;
    }
    const options = getOptions();
    if (!base || !options) return;
    const patch = {
      expected_version: base.version,
      attributes: getGarmentPatchAttributes(base, draft),
    };
    if (Object.keys(patch.attributes).length === 0) {
      finishEditing();
      return;
    }
    submission.current = 'pending';
    setFeedback('');
    setIsSaving(true);
    try {
      const saved = await updateGarment(item.id, patch, options);
      options.signal.throwIfAborted();
      if (!garmentMatchesPatch(saved, patch)) {
        await checkSavedGarment({ reason: 'uncertain', patch }, options);
        return;
      }
      finishEditing();
    } catch (error) {
      if (options.signal.aborted) return;
      if (error instanceof ApiError && error.status === 409 && error.code === 'VERSION_CONFLICT') {
        await checkSavedGarment({ reason: 'conflict', patch }, options);
      } else if (isUncertainGarmentMutation(error)) {
        await checkSavedGarment({ reason: 'uncertain', patch }, options);
      } else {
        setFeedback(garmentMutationError(error, '저장'));
      }
    } finally {
      if (!options.signal.aborted && submission.current === 'pending') {
        submission.current = 'idle';
        setIsSaving(false);
      }
    }
  }

  return (
    <ClosetItemScreen header={{ type: 'title', title: EDIT_TITLE, onBack: returnToDetail }}>
      <ClothingImage
        key={item.imageUrl}
        src={item.imageUrl}
        label="누끼 이미지"
        className="mt-7 h-[154px] w-[130px] rounded-2xl [&_img]:h-[81%] [&_img]:w-[82%]"
      />
      <form onSubmit={handleSubmit} className="mt-8 flex flex-1 flex-col">
        <fieldset disabled={isSaving || Boolean(review)} className="grid min-w-0 gap-3.5">
          <div className="grid gap-2">
            <label className={FIELD_LABEL} htmlFor="clothing-name">
              이름
            </label>
            <TextField
              id="clothing-name"
              value={draft.name}
              required={isNameRequired}
              placeholder={
                base && !isNameRequired ? toGarmentDetailItem(base).name : '예: 스파오 셔츠'
              }
              aria-invalid={Boolean(errors.name)}
              aria-describedby={errors.name ? 'clothing-name-error' : undefined}
              onChange={(event) => setDraft({ ...draft, name: event.currentTarget.value })}
            />
            {errors.name && (
              <p id="clothing-name-error" className="text-caption-ko text-error">
                {errors.name}
              </p>
            )}
          </div>
          <div className="grid gap-3">
            <p className={FIELD_LABEL}>카테고리</p>
            <CategoryFilterTrigger
              value={getCategoryFilter(draft.classification, category)}
              onOpen={() => setIsCategoryOpen(true)}
            />
            {errors.classification && (
              <p className="text-caption-ko text-error">{errors.classification}</p>
            )}
          </div>
          {supportsThickness && (
            <fieldset className="min-w-0">
              <legend className={FIELD_LABEL}>두께</legend>
              <div className="mt-2 flex flex-wrap gap-2">
                {CLOTHING_THICKNESS_OPTIONS.map((option) => (
                  <StyleTag
                    key={option}
                    type="pill"
                    state={draft.thickness === option ? 'selected' : 'default'}
                    onClick={() => setDraft({ ...draft, thickness: option })}
                  >
                    {option}
                  </StyleTag>
                ))}
              </div>
            </fieldset>
          )}
          <div className="grid gap-2">
            <label className={FIELD_LABEL} htmlFor="clothing-memo">
              비고 (선택)
            </label>
            <textarea
              id="clothing-memo"
              value={draft.memo}
              placeholder="예: 봄·가을에 자주 입는 셔츠"
              aria-invalid={Boolean(errors.memo)}
              aria-describedby={errors.memo ? 'clothing-memo-error' : undefined}
              onChange={(event) => setDraft({ ...draft, memo: event.currentTarget.value })}
              className="min-h-[100px] w-full min-w-0 resize-y rounded-btn border border-gray/60 bg-white px-3.5 py-4 text-body1-ko leading-6 wrap-anywhere placeholder:text-black/60"
            />
            {errors.memo && (
              <p id="clothing-memo-error" className="text-caption-ko text-error">
                {errors.memo}
              </p>
            )}
          </div>
        </fieldset>
        {feedback && (
          <p role="status" className="mt-4 text-body2-ko">
            {feedback}
          </p>
        )}
        {review && (
          <section
            aria-label="저장 결과 확인"
            className="mt-4 grid gap-3 rounded-btn border border-gray/40 p-3 text-body2-ko"
          >
            <p role="alert">
              {review.reason === 'conflict'
                ? '다른 변경이 먼저 저장됐어요. 입력값과 최신 서버 정보를 확인해 주세요.'
                : '저장 결과를 확인하지 못했어요. 입력값을 보관했어요.'}
            </p>
            {review.latest ? (
              <>
                <h2 className="font-medium">최신 서버 정보</h2>
                <LatestGarment garment={review.latest} />
                {review.patch.attributes.warmth &&
                  !review.patch.attributes.category &&
                  !review.patch.attributes.subcategory &&
                  !supportsGarmentThickness(review.latest.attributes.category) && (
                    <p>
                      최신 카테고리에는 두께를 적용할 수 없어요. 두께를 저장하려면 적용되는
                      카테고리를 선택해 주세요.
                    </p>
                  )}
                <Button variant="secondary" onClick={useLatestVersion}>
                  최신 정보 확인
                </Button>
              </>
            ) : (
              <>
                {review.readError && <p>{garmentMutationError(review.readError, '저장')}</p>}
                <Button variant="secondary" disabled={isSaving} onClick={retryCheck}>
                  서버 정보 다시 확인
                </Button>
              </>
            )}
          </section>
        )}
        <div className="mt-auto pt-8">
          <Button
            type="submit"
            disabled={!canSave}
            state={canSave ? 'selected' : 'default'}
            aria-pressed={undefined}
          >
            {isSaving ? '저장 결과 확인 중…' : '저장하기'}
          </Button>
        </div>
      </form>
      <CategoryBottomSheet
        mode="edit"
        open={isCategoryOpen}
        value={draft.classification}
        onApply={applyClassification}
        onClose={() => setIsCategoryOpen(false)}
      />
    </ClosetItemScreen>
  );
}

function ServerClothingEdit({
  itemId,
  returnToDetail,
}: {
  itemId: string;
  returnToDetail: () => void;
}) {
  const read = useGarmentDetail(itemId);
  if (read.hasAccount && read.state.status === 'success') {
    const garment = read.state.data;
    return (
      <ClothingEditForm
        item={toGarmentDetailItem(garment)}
        garment={garment}
        returnToDetail={returnToDetail}
      />
    );
  }
  return (
    <GarmentReadStatus
      read={read}
      header={{ type: 'title', title: EDIT_TITLE, onBack: returnToDetail }}
    />
  );
}

export default function ClosetEditPage() {
  const { itemId } = useParams();
  const navigate = useNavigate();
  const { state } = useLocation();

  function returnToDetail() {
    if (state?.fromDetail === true) navigate(-1);
    else if (itemId) navigate(`/closet/${encodeURIComponent(itemId)}`, { replace: true });
  }

  if (demoLogin) {
    const item = itemId ? getClosetItemById(itemId) : undefined;
    return item ? (
      <ClothingEditForm key={item.id} item={item} returnToDetail={returnToDetail} />
    ) : (
      <ClosetItemUnavailable />
    );
  }
  return isGarmentId(itemId) ? (
    <ServerClothingEdit key={itemId} itemId={itemId} returnToDetail={returnToDetail} />
  ) : (
    <ClosetItemUnavailable />
  );
}
