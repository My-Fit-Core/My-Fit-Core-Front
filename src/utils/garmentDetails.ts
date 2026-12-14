import { ApiError } from '@/apis/client';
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

export function isUncertainGarmentMutation(error: unknown) {
  return (
    !(error instanceof ApiError) ||
    error.code === 'NETWORK_ERROR' ||
    error.code === 'INVALID_RESPONSE' ||
    error.code === 'UNEXPECTED_STATUS' ||
    error.status >= 500
  );
}

export function garmentMutationError(error: unknown, action: '저장' | '삭제') {
  const status = error instanceof ApiError ? error.status : undefined;
  switch (status) {
    case 401:
      return '로그인 정보를 확인하지 못했어요. 다시 로그인해 주세요.';
    case 404:
      return '이 의류를 더 이상 찾을 수 없거나 접근할 수 없어요.';
    case 409:
      return '요청이 충돌했어요. 의류를 다시 확인해 주세요.';
    case 422:
      return action === '저장'
        ? '서버에서 입력값을 받아들이지 않았어요. 이름, 분류, 두께와 비고를 확인해 주세요.'
        : '서버에서 이 의류의 삭제 요청을 받아들이지 않았어요.';
    case 429:
      return '요청이 많아요. 잠시 후 다시 시도해 주세요.';
    default:
      return `의류를 ${action}하지 못했어요. 잠시 후 다시 시도해 주세요.`;
  }
}
