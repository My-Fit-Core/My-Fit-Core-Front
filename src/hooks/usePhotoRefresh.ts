import { useCallback, useEffect, useRef } from 'react';

/** 서버와 기기 시계가 조금 달라도 만료로 보는 여유 */
export const CLOCK_MARGIN_MS = 30_000;
/**
 * 같은 목록을 다시 받는 최소 간격. 새 주소의 사진도 깨지면 또 받지 않고 회색 칸으로 둔다
 * (기기 시계가 많이 빨라 새 주소까지 만료로 보여도 요청이 되풀이되지 않게)
 */
const RETRY_GAP_MS = 60_000;

/** 함께 받은 사진들 중 가장 먼저 만료되는 시각. 사진이 없으면 undefined */
export function earliestExpiry(photos: ({ expires_at: string } | null | undefined)[]) {
  return photos
    .flatMap((photo) => (photo ? [photo.expires_at] : []))
    .sort((a, b) => Date.parse(a) - Date.parse(b))[0];
}

/**
 * 서버 사진 주소(AssetRead: url·expires_at)가 만료돼 깨졌을 때 목록을 한 번 다시 받는다 (Issue #110).
 * 사진의 onError에서 부른다. 만료가 아니면 아무것도 하지 않는다 → 화면은 회색 칸 그대로
 * - key: 다시 받을 단위 (예: 보고 있는 달·날짜·필터). 단위마다 간격을 따로 잰다
 * - refresh: 새 사진 주소를 받아 화면에 반영. signal은 화면을 나가면 취소된다
 */
export function usePhotoRefresh() {
  const startedAt = useRef(new Map<string, number>());
  const lifetime = useRef<AbortController | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    lifetime.current = controller;
    return () => controller.abort();
  }, []);

  return useCallback(
    (
      key: string,
      expiresAt: string | undefined,
      refresh: (signal: AbortSignal) => Promise<void>,
    ) => {
      const now = Date.now();
      if (!expiresAt || !(Date.parse(expiresAt) <= now + CLOCK_MARGIN_MS)) return;
      const signal = lifetime.current?.signal;
      if (!signal || signal.aborted) return;
      if (now - (startedAt.current.get(key) ?? -Infinity) < RETRY_GAP_MS) return;
      startedAt.current.set(key, now);
      /* 다시 받지 못하면 회색 칸 그대로 둔다 */
      refresh(signal).catch(() => {});
    },
    [],
  );
}
