import {
  categoryOf,
  COLLAGE_INSET,
  GUESS_RATIO,
  layoutCollage,
  MISSING_RATIO,
  type CollageGarment,
  type Piece,
} from '@/utils/collageLayout';

/** 일 상세 착장 사진 칸(209×257)과 같은 비율, 5배 크기 */
const WIDTH = 1045;
const HEIGHT = 1285;

/** 이보다 오래 걸리면 이미지 없이 진행한다 */
const LIMIT_MS = 10_000;

/**
 * 옷 사진 받기. 홈에서 <img>로 먼저 받은 사진이 브라우저에 남아 있으면 canvas에서 못 쓸 수 있어
 * (CORS 응답 헤더가 없는 채로 저장됨) 새로 받는다
 */
async function loadPhoto(url: string, signal: AbortSignal) {
  const response = await fetch(url, { signal, cache: 'no-store' });
  if (!response.ok) throw new Error(`옷 사진을 받지 못함: ${response.status}`);
  return createImageBitmap(await response.blob());
}

/**
 * 코디 콜라주를 사진 파일(JPEG)로 만든다. 화면의 OutfitCollage와 같은 배치 (Issue #116)
 * 사진이 없는 옷은 화면처럼 회색 상자. 사진을 하나라도 못 받으면 실패로 넘긴다
 * (회색 상자가 기록 사진에 영영 남지 않게)
 */
export async function createCollageImage(
  garments: CollageGarment[],
  signal: AbortSignal,
): Promise<Blob> {
  const limited = AbortSignal.any([signal, AbortSignal.timeout(LIMIT_MS)]);
  const withPhoto = garments.filter((garment) => garment.imageUrl);
  if (withPhoto.length === 0) throw new Error('콜라주에 쓸 옷 사진이 없음');

  const photos = new Map<string, ImageBitmap>();
  try {
    const loaded = await Promise.allSettled(
      withPhoto.map(async ({ id, imageUrl }) => {
        if (imageUrl) photos.set(id, await loadPhoto(imageUrl, limited));
      }),
    );
    limited.throwIfAborted();
    const failed = loaded.find((result) => result.status === 'rejected');
    if (failed) throw failed.reason;

    const canvas = document.createElement('canvas');
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('canvas를 쓸 수 없음');
    /* 카드 배경 gray/12를 흰색 위에. 색은 tokens.css에서 읽는다 */
    const gray = getComputedStyle(document.documentElement).getPropertyValue('--color-gray').trim();
    const fillGray = (opacity: number, x: number, y: number, w: number, h: number) => {
      context.globalAlpha = opacity;
      context.fillStyle = gray || '#bcbcbc';
      context.fillRect(x, y, w, h);
      context.globalAlpha = 1;
    };
    context.fillStyle = '#fff';
    context.fillRect(0, 0, WIDTH, HEIGHT);
    fillGray(0.12, 0, 0, WIDTH, HEIGHT);

    const inner = { w: WIDTH * (1 - COLLAGE_INSET * 2), h: HEIGHT * (1 - COLLAGE_INSET * 2) };
    const ratioOf = (piece: Piece) => {
      if (piece.kind === 'missing') return MISSING_RATIO;
      const photo = photos.get(piece.item.id);
      return photo ? photo.height / photo.width : GUESS_RATIO[categoryOf(piece.item)];
    };
    layoutCollage(garments, 0, ratioOf, inner.h / inner.w)
      .sort((a, b) => a.z - b.z)
      .forEach(({ piece, x, y, w, h }) => {
        if (piece.kind === 'missing') return;
        const box = [
          WIDTH * COLLAGE_INSET + x * inner.w,
          HEIGHT * COLLAGE_INSET + y * inner.h,
          w * inner.w,
          h * inner.h,
        ] as const;
        const photo = photos.get(piece.item.id);
        if (photo) context.drawImage(photo, ...box);
        else fillGray(0.2, ...box);
      });

    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error('이미지로 바꾸지 못함'))),
        'image/jpeg',
        0.92,
      ),
    );
  } finally {
    photos.forEach((photo) => photo.close());
  }
}
