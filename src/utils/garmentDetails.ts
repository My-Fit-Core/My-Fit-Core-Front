import {
  getImageExpiry,
  toClothingDisplayItem,
  type Garment,
  type GarmentWarmth,
} from '@/apis/closet';
import type { ClothingThickness } from '@/types/clothing';

export const WARMTH_BY_THICKNESS = {
  얇음: 'thin',
  보통: 'normal',
  두꺼움: 'warm',
} as const satisfies Record<ClothingThickness, GarmentWarmth>;

const THICKNESS_BY_WARMTH = {
  thin: '얇음',
  normal: '보통',
  warm: '두꺼움',
} as const satisfies Record<GarmentWarmth, ClothingThickness>;

export function getGarmentExpiry(garment: Garment) {
  return getImageExpiry([garment.image]);
}

export function toGarmentDetailItem({ id, attributes, image }: Garment) {
  const { warmth, note } = attributes;
  return {
    ...toClothingDisplayItem({ id, ...attributes, image }),
    thickness:
      warmth && Object.hasOwn(THICKNESS_BY_WARMTH, warmth)
        ? THICKNESS_BY_WARMTH[warmth]
        : undefined,
    memo: note ?? undefined,
  };
}
