import type { Garment, GarmentPatch } from '@/apis/closet';
import {
  CLOTHING_CATEGORIES,
  isClothingClassification,
  type ClothingCategoryId,
} from '@/constants/clothingCategories';
import type {
  ClothingClassification,
  ClothingDisplayItem,
  ClothingThickness,
} from '@/types/clothing';
import { toGarmentDetailItem, WARMTH_BY_THICKNESS } from '@/utils/garmentDetails';

export type GarmentEditDraft = {
  name: string;
  classification: ClothingClassification | null;
  thickness?: ClothingThickness;
  memo: string;
};

export function supportsGarmentThickness(category: ClothingCategoryId) {
  return (
    Object.hasOwn(CLOTHING_CATEGORIES, category) && CLOTHING_CATEGORIES[category].supportsThickness
  );
}

export function createGarmentDraft(item: ClothingDisplayItem, garment?: Garment): GarmentEditDraft {
  return {
    name: garment ? (garment.attributes.name ?? '') : item.name,
    classification: item.classification.subcategory ? item.classification : null,
    thickness: supportsGarmentThickness(item.classification.category) ? item.thickness : undefined,
    memo: item.memo ?? '',
  };
}

export function getGarmentDraftErrors(draft: GarmentEditDraft, isNameRequired: boolean) {
  const name = draft.name.trim();
  return {
    name:
      isNameRequired && !name
        ? '이름을 입력해 주세요.'
        : [...name].length > 40
          ? '이름을 40자 이하로 입력해 주세요.'
          : name.includes('\0')
            ? '이름에 사용할 수 없는 문자가 있어요.'
            : undefined,
    memo:
      [...draft.memo].length > 1000
        ? '비고를 1,000자 이하로 입력해 주세요.'
        : draft.memo.includes('\0')
          ? '비고에 사용할 수 없는 문자가 있어요.'
          : undefined,
    classification:
      !draft.classification || !isClothingClassification(draft.classification)
        ? '대분류와 세부 분류를 선택해 주세요.'
        : undefined,
  };
}

export function getGarmentPatchAttributes(base: Garment, draft: GarmentEditDraft) {
  const { attributes } = base;
  const patch: GarmentPatch['attributes'] = {};
  const { classification, thickness, memo } = draft;
  if (draft.name.trim() !== (attributes.name ?? '').trim()) patch.name = draft.name.trim();
  if (classification && classification.category !== attributes.category) {
    patch.category = classification.category;
  }
  if (classification && classification.subcategory !== attributes.subcategory) {
    patch.subcategory = classification.subcategory;
  }
  const persistedNote = memo.trim() || null;
  if (memo !== (attributes.note ?? '') && persistedNote !== (attributes.note ?? null)) {
    patch.note = persistedNote;
  }

  const category = classification?.category ?? attributes.category;
  if (supportsGarmentThickness(category)) {
    if (thickness && WARMTH_BY_THICKNESS[thickness] !== attributes.warmth) {
      patch.warmth = WARMTH_BY_THICKNESS[thickness];
    }
  } else if (patch.category && attributes.warmth != null) {
    patch.warmth = null;
  }
  return patch;
}

export function garmentMatchesPatch(garment: Garment, patch: GarmentPatch) {
  return (Object.keys(patch.attributes) as (keyof GarmentPatch['attributes'])[]).every(
    (key) => (garment.attributes[key] ?? null) === patch.attributes[key],
  );
}

export function rebaseGarmentDraft(draft: GarmentEditDraft, patch: GarmentPatch, latest: Garment) {
  const current = createGarmentDraft(toGarmentDetailItem(latest), latest);
  const { attributes } = patch;
  const classification =
    attributes.category || attributes.subcategory ? draft.classification : current.classification;
  const category = classification?.category ?? latest.attributes.category;
  let thickness;
  if (supportsGarmentThickness(category)) {
    thickness = attributes.warmth
      ? draft.thickness
      : supportsGarmentThickness(latest.attributes.category)
        ? current.thickness
        : ('보통' as const);
  }
  return {
    name: attributes.name !== undefined ? draft.name : current.name,
    memo: attributes.note !== undefined ? draft.memo : current.memo,
    classification,
    thickness,
  };
}
