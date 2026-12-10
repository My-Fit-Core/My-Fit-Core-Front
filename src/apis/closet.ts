import { apiRequest } from '@/apis/client';
import {
  getClothingCategoryLabel,
  getClothingSubcategoryLabel,
  isClothingClassification,
  type ClothingCategoryId,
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

type Garment = {
  id: string;
  attributes: {
    category: ClothingCategoryId;
    subcategory: string | null;
    note: string | null;
  };
  image: SignedImage | null;
  original_image: SignedImage | null;
  version: number;
  created_at: string;
  updated_at: string;
};

export type ClosetReadOptions = { userId: string; signal: AbortSignal };

export function getWearReport(options: ClosetReadOptions) {
  return apiRequest<WearReport>('/closet/statistics', {
    ...options,
    query: { report: 'wear_30d' },
  });
}

export function getGarment(id: string, options: ClosetReadOptions) {
  return apiRequest<Garment>(`/garments/${encodeURIComponent(id)}`, options);
}

export function getImageExpiry(images: readonly (SignedImage | null)[]) {
  return Math.min(
    ...images.flatMap((image) => {
      const expires = Date.parse(image?.expires_at ?? '');
      return Number.isFinite(expires) ? [expires] : [];
    }),
  );
}

export function getSignedImageUrl(image: SignedImage | null) {
  return image && Date.parse(image.expires_at) > Date.now() ? image.url : null;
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
  subcategory: string | null;
  image: SignedImage | null;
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
