import { ApiError, apiRequest } from '@/apis/client';
import {
  getClothingCategoryLabel,
  getClothingSubcategoryLabel,
  isClothingClassification,
  type ClothingCategoryId,
  type ClothingSubcategoryId,
} from '@/constants/clothingCategories';
import type { ClothingClassification, ClothingDisplayItem } from '@/types/clothing';

type SignedImage = { url: string; expires_at: string };
export type GarmentWarmth = 'thin' | 'normal' | 'warm';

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
    warmth?: GarmentWarmth | null;
  };
  image?: SignedImage | null;
  original_image?: SignedImage | null;
  version: number;
  created_at: string;
  updated_at: string;
};

export type GarmentPage = { items: Garment[]; next_cursor: string | null };

export type ClosetReadOptions = { userId: string; signal: AbortSignal };

export type GarmentPatch = {
  expected_version: number;
  attributes: Partial<{
    category: ClothingCategoryId;
    subcategory: ClothingClassification['subcategory'] | null;
    name: string | null;
    warmth: GarmentWarmth | null;
    note: string | null;
  }>;
};

type GarmentDeleteAccepted = { id: string; status: 'deletion_pending' };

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

export function isGarmentId(id?: string): id is string {
  return id !== undefined && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id);
}

function invalidGarmentResponse(status: number) {
  return new ApiError({
    status,
    code: 'INVALID_RESPONSE',
    message: '의류 응답을 확인하지 못했어요.',
  });
}

function readGarment(garment: Garment, id: string) {
  if (
    garment?.id !== id.toLowerCase() ||
    typeof garment.attributes?.category !== 'string' ||
    !Number.isInteger(garment.version) ||
    garment.version < 1
  ) {
    throw invalidGarmentResponse(200);
  }
  return garment;
}

export async function getGarment(id: string, options: ClosetReadOptions) {
  const garment = await apiRequest<Garment>(`/garments/${encodeURIComponent(id)}`, {
    ...options,
    expectedStatus: 200,
  });
  return readGarment(garment, id);
}

export async function updateGarment(id: string, body: GarmentPatch, options: ClosetReadOptions) {
  const response = await apiRequest<Garment>(`/garments/${encodeURIComponent(id)}`, {
    ...options,
    method: 'PATCH',
    expectedStatus: 200,
    body,
  });
  const garment = readGarment(response, id);
  if (garment.version <= body.expected_version) throw invalidGarmentResponse(200);
  return garment;
}

export async function deleteGarment(
  id: string,
  options: ClosetReadOptions & { idempotencyKey: string },
) {
  const response = await apiRequest<GarmentDeleteAccepted>(`/garments/${encodeURIComponent(id)}`, {
    ...options,
    method: 'DELETE',
    expectedStatus: 202,
  });
  if (response?.id !== id.toLowerCase() || response.status !== 'deletion_pending') {
    throw invalidGarmentResponse(202);
  }
  return response;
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
