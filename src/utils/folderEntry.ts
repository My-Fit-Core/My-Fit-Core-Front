import { useContext, useEffect, useState } from 'react';
import { ApiError } from '@/apis/client';
import { getGarment, toClothingDisplayItem } from '@/apis/closet';
import { MyProfileContext } from '@/hooks/useMyProfile';
import { CLOCK_MARGIN_MS, usePhotoRefresh } from '@/hooks/usePhotoRefresh';
import { getClosetItems } from '@/mocks/closetItems';
import { auth } from '@/services/auth';
import type { ClothingDisplayItem, ClothingItem } from '@/types/clothing';
import type { FolderEntry, SavedOutfit, SavedPostSummary } from '@/types/stylemixer';

/** id로 내 옷장 옷 찾기 (데모 모드 코디 묶음 그림·이름 표시용). 옷장 Mock(getClosetItems)을 같이 쓴다 */
export function findMyGarment(id: string): ClothingItem | undefined {
  return getClosetItems().find((item) => item.id === id);
}

type OutfitParts = { garments: ClothingDisplayItem[]; missingCount: number };
/** photosExpireAt: 이 코디가 지금 보여 주는 사진 주소들 중 가장 먼저 만료되는 시각 */
type LoadedParts = OutfitParts & { photosExpireAt?: string };

/**
 * 코디에 쓴 옷 (옷장에서 찾음)과, 옷장에서 삭제되어 볼 수 없는 옷의 개수 (데모 모드)
 * 볼 수 없는 옷 = 서버가 알려 준 unavailable_garment_ids 또는 옷장에서 찾지 못한 ID.
 * 빼 버리면 코디에서 말없이 사라지니 개수를 세어 "삭제된 옷" 자리로 보여 준다 (PR #54 리뷰)
 */
export function outfitParts(outfit: SavedOutfit): OutfitParts {
  const garments: ClothingDisplayItem[] = [];
  let missingCount = 0;
  for (const id of outfit.garment_ids) {
    const item = outfit.unavailable_garment_ids.includes(id) ? undefined : findMyGarment(id);
    if (item) garments.push(item);
    else missingCount += 1;
  }
  return { garments, missingCount };
}

/*
 * 로그인 상태: 코디의 옷을 GET /garments/{id}로 받아 기억한다 (Issue #112)
 * - 키는 "계정:옷 id" (다른 계정 옷이 섞이지 않게)
 * - 사진 주소가 만료되기 전까지 다시 받지 않는다. null = 옷장에서 삭제된 옷 (404)
 * - 같은 옷을 여러 카드가 동시에 찾으면 요청은 한 번만
 * 홈 추천(#109)의 옷 기억과 비슷하다 → #109 병합 뒤 #110에서 하나로 합친다
 */
type CachedGarment = { item: ClothingDisplayItem | null; expires: number };
const garmentCache = new Map<string, CachedGarment>();
const garmentRequests = new Map<string, Promise<CachedGarment>>();

/**
 * 내 옷 하나 (로그인 상태, 기억 사용). null = 옷장에서 삭제된 옷. 따라입기 찾음 화면도 쓴다 (Issue #120)
 * 요청을 여러 화면이 함께 쓰므로 화면·시간 제한 신호가 아니라 계정 신호를 넘긴다 (PR #121 리뷰)
 */
export async function loadMyGarment(id: string, userId: string, accountSignal: AbortSignal) {
  return (await loadGarment(id, userId, accountSignal)).item;
}

/**
 * 아직 응답이 없는 옷 조회를 함께 쓰는 목록에서 뺀다. 다음에 찾으면 새로 요청한다 (PR #121 리뷰)
 * 요청을 취소하지는 않아서 이미 기다리던 화면(폴더 등)은 그대로 결과를 받는다
 */
export function forgetPendingGarments(ids: string[], userId: string) {
  ids.forEach((id) => garmentRequests.delete(`${userId}:${id}`));
}

function loadGarment(id: string, userId: string, signal: AbortSignal) {
  const key = `${userId}:${id}`;
  const cached = garmentCache.get(key);
  if (cached && cached.expires > Date.now() + CLOCK_MARGIN_MS) return Promise.resolve(cached);
  const running = garmentRequests.get(key);
  if (running) return running;

  const request = getGarment(id, { userId, signal })
    .then((garment): CachedGarment => {
      const item = toClothingDisplayItem({
        id: garment.id,
        ...garment.attributes,
        image: garment.image,
      });
      const expires = garment.image ? Date.parse(garment.image.expires_at) : Infinity;
      const loaded = { item, expires: Number.isFinite(expires) ? expires : Infinity };
      garmentCache.set(key, loaded);
      return loaded;
    })
    .catch((error: unknown) => {
      if (error instanceof ApiError && error.status === 404) {
        const deleted = { item: null, expires: Infinity };
        garmentCache.set(key, deleted);
        return deleted;
      }
      throw error;
    })
    .finally(() => {
      /* 그 사이 새로 보낸 요청은 지우지 않는다 */
      if (garmentRequests.get(key) === request) garmentRequests.delete(key);
    });
  garmentRequests.set(key, request);
  return request;
}

/** 코디의 옷을 모두 받는다. 볼 수 없는 옷은 요청하지 않고 "삭제된 옷"으로 센다 */
async function loadOutfitParts(
  garmentIds: string[],
  unavailableIds: string[],
  userId: string,
  signal: AbortSignal,
): Promise<LoadedParts> {
  const found = await Promise.all(
    garmentIds.map((id) => (unavailableIds.includes(id) ? null : loadGarment(id, userId, signal))),
  );
  const garments = found.flatMap((garment) => garment?.item ?? []);
  const expiry = Math.min(...found.map((garment) => garment?.expires ?? Infinity));
  return {
    garments,
    missingCount: found.length - garments.length,
    photosExpireAt: Number.isFinite(expiry) ? new Date(expiry).toISOString() : undefined,
  };
}

const NO_PARTS: LoadedParts = { garments: [], missingCount: 0 };

/**
 * 코디 그림에 쓸 옷 (폴더 카드·크게 보기)
 * - 데모 모드: 옷장 Mock에서 바로 찾는다
 * - 옷 사진을 못 불러오면 onImageError를 부른다: 주소가 만료된 옷만 새로 받는다 (Issue #110).
 *   만료는 기억해 둔 옷이 아니라 이 카드가 보여 주는 주소로 판단한다. 다른 카드가 먼저 새로 받아 두었으면
 *   요청 없이 그 주소를 쓴다 (PR #160 리뷰)
 * - 로그인 상태: 옷을 받는 동안·받지 못하면 빈 그림(회색 칸). 삭제된 옷(404)은 "삭제된 옷" 자리 (Issue #112)
 */
export function useOutfitParts(outfit: SavedOutfit): OutfitParts & { onImageError?: () => void } {
  const account = useContext(MyProfileContext);
  const userId = account?.account.id;
  const signal = account?.signal;
  const { garment_ids: garmentIds, unavailable_garment_ids: unavailableIds } = outfit;
  const [loaded, setLoaded] = useState<{ source: unknown[]; parts: LoadedParts } | null>(null);

  useEffect(() => {
    if (!auth || !userId || !signal) return;
    let active = true;
    const source = [userId, garmentIds, unavailableIds];
    loadOutfitParts(garmentIds, unavailableIds, userId, signal).then(
      (parts) => {
        if (active) setLoaded({ source, parts });
      },
      () => {
        if (active) setLoaded({ source, parts: NO_PARTS });
      },
    );
    return () => {
      active = false;
    };
  }, [garmentIds, signal, unavailableIds, userId]);

  const refreshPhotos = usePhotoRefresh();
  function onImageError() {
    if (!userId || !signal) return;
    refreshPhotos(outfit.id, loaded?.parts.photosExpireAt, async (pageSignal) => {
      const parts = await loadOutfitParts(garmentIds, unavailableIds, userId, signal);
      if (pageSignal.aborted) return;
      /* 그 사이 다른 코디·계정으로 바뀌었으면 넣지 않는다 */
      setLoaded((current) =>
        current?.source[0] === userId &&
        current.source[1] === garmentIds &&
        current.source[2] === unavailableIds
          ? { ...current, parts }
          : current,
      );
    });
  }

  if (!auth) return outfitParts(outfit);
  const [loadedUser, loadedIds, loadedUnavailable] = loaded?.source ?? [];
  return loaded &&
    loadedUser === userId &&
    loadedIds === garmentIds &&
    loadedUnavailable === unavailableIds
    ? {
        garments: loaded.parts.garments,
        missingCount: loaded.parts.missingCount,
        onImageError,
      }
    : NO_PARTS;
}

const pad = (n: number) => String(n).padStart(2, '0');

/**
 * 저장한 게시물의 작성자("@yjinny_ch")와 게시 시각("2026.10.06 14:32", 휴대폰 시간대 기준)
 * 같은 사람이 같은 날 올린 게시물도 구분되게 시각까지 보여 준다 (PR #58 리뷰)
 */
export function postBylineParts(post: SavedPostSummary): { author: string; date: string } {
  const d = new Date(post.created_at);
  return {
    author: `@${post.author.display_name ?? '알 수 없는 사용자'}`,
    date: Number.isNaN(d.getTime())
      ? post.created_at
      : `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`,
  };
}

/** 저장한 게시물의 작성자·게시 시각 한 줄 (예: "@yjinny_ch · 2026.10.06 14:32") */
export function postByline(post: SavedPostSummary): string {
  const { author, date } = postBylineParts(post);
  return `${author} · ${date}`;
}

/** 비공개로 바뀐 게시물 칸에 보여 줄 문구 (작성자·게시일은 서버가 주지 않는다) */
export const PRIVATE_POST_TEXT = '비공개 처리되었습니다';

/** 폴더 항목 이름 (화면 읽기·크게 보기 제목). 게시물은 작성자·게시일로 서로 구분한다 */
export function entryLabel(entry: FolderEntry): string {
  if (entry.type === 'saved_outfit') return entry.saved_outfit.title;
  return entry.post.status === 'private'
    ? `저장한 게시물, ${PRIVATE_POST_TEXT}`
    : `저장한 게시물 ${postByline(entry.post)}`;
}
