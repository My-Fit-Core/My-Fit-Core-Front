import type {
  ConfirmGarmentBatch,
  GarmentDraft,
  GarmentWarmth,
  UpdateGarmentDraft,
} from '@/apis/garmentRegistration';
import {
  CLOTHING_CATEGORIES,
  CLOTHING_CATEGORY_IDS,
  getClothingSubcategoryLabel,
  isClothingClassification,
} from '@/constants/clothingCategories';
import type { ServerReview } from '@/hooks/useGarmentAnalysis';
import type { ClothingClassification, ClothingThickness } from '@/types/clothing';

const WARMTH_BY_THICKNESS = { 얇음: 'thin', 보통: 'normal', 두꺼움: 'warm' } as const;
const THICKNESS_BY_WARMTH: Record<GarmentWarmth, ClothingThickness> = {
  thin: '얇음',
  normal: '보통',
  warm: '두꺼움',
};

export type DraftReviewItem = {
  server: GarmentDraft;
  classification: ClothingClassification | null;
  thickness: ClothingThickness | null;
  excluded: boolean;
};

export function categoryOf(value: string | null) {
  return CLOTHING_CATEGORY_IDS.find((category) => category === value);
}

export function reviewable(draft: GarmentDraft) {
  return draft.status === 'predicted' || draft.status === 'edited';
}

export function draftReviewItem(server: GarmentDraft): DraftReviewItem {
  const { category, subcategory, warmth } = server.current_attributes;
  const categoryId = categoryOf(category);
  const candidate = categoryId && { category: categoryId, subcategory: subcategory ?? '' };
  return {
    server,
    classification: candidate && isClothingClassification(candidate) ? candidate : null,
    thickness:
      categoryId && CLOTHING_CATEGORIES[categoryId].supportsThickness
        ? (warmth && THICKNESS_BY_WARMTH[warmth]) || '보통'
        : null,
    excluded: false,
  };
}

/** 검수 화면에 먼저 보여 줄 AI 후보. 프론트 분류표에 있는 것만 남긴다 */
export function aiSuggestions(server: GarmentDraft): ClothingClassification[] {
  const candidates = server.predicted_attributes.category_candidates;
  if (!Array.isArray(candidates)) return [];
  return candidates
    .slice(0, 3)
    .map(({ category, subcategory }) => {
      const id = categoryOf(category);
      const value = id && { category: id, subcategory };
      return value && isClothingClassification(value) ? value : null;
    })
    .filter((value): value is ClothingClassification => value !== null);
}

export function reviewLabels({ server, classification }: DraftReviewItem) {
  const category = categoryOf(classification?.category ?? server.current_attributes.category);
  const categoryLabel = category ? CLOTHING_CATEGORIES[category].label : null;
  const subcategoryLabel = classification ? getClothingSubcategoryLabel(classification) : null;
  return {
    name:
      server.current_attributes.name?.trim() || subcategoryLabel || categoryLabel || '미분류 의류',
    categoryLabel: subcategoryLabel
      ? `${categoryLabel} > ${subcategoryLabel}`
      : categoryLabel
        ? `${categoryLabel} > 세부 분류 미확정`
        : '카테고리 미확정',
  };
}

export function editClassification(item: DraftReviewItem, classification: ClothingClassification) {
  return {
    ...item,
    classification,
    thickness: CLOTHING_CATEGORIES[classification.category].supportsThickness
      ? (item.thickness ?? '보통')
      : null,
  };
}

export function reviewChanges({ server, classification, thickness }: DraftReviewItem) {
  const attributes: UpdateGarmentDraft['attributes'] = {};
  if (!classification) return attributes;
  const current = server.current_attributes;
  if (
    current.category !== classification.category ||
    current.subcategory !== classification.subcategory
  ) {
    attributes.category = classification.category;
    attributes.subcategory = classification.subcategory;
  }
  const warmth = thickness ? WARMTH_BY_THICKNESS[thickness] : null;
  if (current.warmth !== warmth) attributes.warmth = warmth;
  return attributes;
}

export function canSaveDraft(item: DraftReviewItem) {
  return (
    item.classification !== null &&
    isClothingClassification(item.classification) &&
    CLOTHING_CATEGORIES[item.classification.category].supportsThickness ===
      (item.thickness !== null)
  );
}

type PendingDraftPatch = { before: GarmentDraft; body: UpdateGarmentDraft };
type PendingConfirm = { key: string; body: ConfirmGarmentBatch };

export type GarmentReviewState = {
  items: DraftReviewItem[] | null;
  hasClosedDrafts: boolean;
  loadError: unknown;
  saveError: unknown;
  saving: boolean;
  retryAt: number;
  conflict: { latest: GarmentDraft[] | null } | null;
  patch: PendingDraftPatch | null;
  confirm: PendingConfirm | null;
  garmentIds: string[] | null;
  renewedThrough: number;
  imageWarning: boolean;
};

export function createGarmentReview(result: ServerReview) {
  let snapshot: GarmentReviewState = {
    items: null,
    hasClosedDrafts: false,
    loadError: null,
    saveError: null,
    saving: false,
    retryAt: 0,
    conflict: null,
    patch: null,
    confirm: null,
    garmentIds: null,
    renewedThrough: -Infinity,
    imageWarning: false,
  };
  const listeners = new Set<() => void>();
  return {
    result,
    getSnapshot: () => snapshot,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    update(changes: Partial<GarmentReviewState>) {
      snapshot = { ...snapshot, ...changes };
      listeners.forEach((listener) => listener());
    },
  };
}

export type GarmentReviewSession = ReturnType<typeof createGarmentReview>;
