import { ApiError, apiRequest } from '@/apis/client';
import {
  getClothingCategoryLabel,
  getClothingSubcategoryLabel,
  isClothingClassification,
  type ClothingCategoryId,
  type ClothingSubcategoryId,
} from '@/constants/clothingCategories';
import type { ClothingDisplayItem } from '@/types/clothing';

type SignedImage = { url: string; expires_at: string };

export type WearReportCard = {
  garment_id: string;
  category: 'top' | 'bottom';
  subcategory: string | null;
  name: string | null;
  image: SignedImage | null;
  wear_count: number;
};

type WearReportGroup = {
  registered_count: number;
  most_worn: WearReportCard[];
  least_worn: WearReportCard[];
};

export type WearReport = {
  period: { start_date: string; end_date: string };
  top: WearReportGroup;
  bottom: WearReportGroup;
};

/** 원본 응답. 서버 버전에 따라 이름·따뜻함 등이 생략될 수 있다. */
export type Garment = {
  id: string;
  attributes: {
    category: ClothingCategoryId;
    subcategory?: string | null;
    note?: string | null;
    name?: string | null;
    warmth?: 'thin' | 'normal' | 'warm' | null;
  };
  image?: SignedImage | null;
  original_image?: SignedImage | null;
  version: number;
  created_at: string;
  updated_at: string;
};

export type GarmentPage = { items: Garment[]; next_cursor: string | null };

export type ClosetReadOptions = { userId: string; signal: AbortSignal };

type GarmentListFilter =
  | { category?: ClothingCategoryId; subcategory?: never }
  | {
      [C in ClothingCategoryId]: { category: C; subcategory: ClothingSubcategoryId<C> };
    }[ClothingCategoryId];

export type GarmentListOptions = ClosetReadOptions &
  GarmentListFilter & { limit?: number; cursor?: string };

/** 분류 쿼리는 대상 서버가 해당 값과 필터를 지원할 때만 전달한다. */
export async function getGarments({
  userId,
  signal,
  limit,
  cursor,
  category,
  subcategory,
}: GarmentListOptions): Promise<GarmentPage> {
  const page = await apiRequest<GarmentPage>('/garments', {
    userId,
    signal,
    query: { limit, cursor, category, subcategory },
  });
  if (
    !Array.isArray(page?.items) ||
    (page.next_cursor !== null &&
      (typeof page.next_cursor !== 'string' || page.next_cursor.length === 0))
  ) {
    throw new ApiError({
      status: 200,
      code: 'INVALID_RESPONSE',
      message: '의류 목록 응답을 읽지 못했어요.',
    });
  }
  return page;
}

export function getWearReport(options: ClosetReadOptions) {
  return apiRequest<WearReport>('/closet/statistics', {
    ...options,
    query: { report: 'wear_30d' },
  });
}

export function getGarment(id: string, options: ClosetReadOptions) {
  return apiRequest<Garment>(`/garments/${encodeURIComponent(id)}`, options);
}

export function getImageExpiry(images: readonly (SignedImage | null | undefined)[]) {
  let earliest = Infinity;
  for (const image of images) {
    const expires = Date.parse(image?.expires_at ?? '');
    if (Number.isFinite(expires)) earliest = Math.min(earliest, expires);
  }
  return earliest;
}

export function getSignedImageUrl(image?: SignedImage | null) {
  return image?.url && Date.parse(image.expires_at) > Date.now() ? image.url : null;
}

export function toClothingDisplayItem({
  id,
  name,
  category,
  subcategory,
  image,
}: {
  id: string;
  name?: string | null;
  category: ClothingCategoryId;
  subcategory?: string | null;
  image?: SignedImage | null;
}): ClothingDisplayItem {
  const candidate = { category, subcategory: subcategory ?? '' };
  const classification: ClothingDisplayItem['classification'] = isClothingClassification(candidate)
    ? candidate
    : { category };
  const fallback = classification.subcategory
    ? getClothingSubcategoryLabel(classification)
    : getClothingCategoryLabel(category);
  return { id, name: name?.trim() || fallback, classification, imageUrl: getSignedImageUrl(image) };
}
