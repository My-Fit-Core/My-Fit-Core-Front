import { useLayoutEffect, useRef, useState } from 'react';
import {
  categoryOf,
  COLLAGE_INSET,
  GUESS_RATIO,
  layoutCollage,
  MISSING_RATIO,
  type CollageGarment,
  type Piece,
} from '@/utils/collageLayout';

export type OutfitCollageProps = {
  /** 코디에 쓴 옷 (고른 순서) */
  garments: CollageGarment[];
  /** 옷장에서 삭제되어 볼 수 없는 옷 개수. 오른쪽 맨 아래에 "삭제된 옷" 상자로 보여 준다 */
  missingCount?: number;
  /** 카드 크기 (예: aspect-square, h-full) */
  className: string;
  /** 옷 사진을 못 불러왔을 때 (주소가 만료됐으면 화면이 다시 받는다, Issue #110) */
  onImageError?: () => void;
};

/**
 * 누끼 딴 옷 사진을 입는 순서대로 놓는 콜라주 (배경은 옷장 카드 사진 칸과 같은 gray/12)
 * - 너비는 종류별로 고정(상의 = 1), 높이는 사진의 실제 비율(받기 전에는 어림값). 전체를 한 번에 줄여 가운데에 (Issue #116)
 * - 상의와 하의는 허리에서 살짝 겹치고, 아우터는 상의가 있을 때 상의 뒤로 살짝 겹친다
 * - 사진이 없거나 불러오지 못한 옷도 빼지 않고 분류 자리에 회색 상자로 둔다 (옷 이름은 보여 주지 않는다)
 * - 옷장에서 삭제된 옷은 오른쪽 맨 아래에 회색 상자 + "삭제된 옷" (PR #54 리뷰)
 */
export default function OutfitCollage({
  garments,
  missingCount = 0,
  className,
  onImageError,
}: OutfitCollageProps) {
  const boxRef = useRef<HTMLDivElement>(null);
  /* 안쪽 칸의 높이 ÷ 너비 (카드 모양마다 다르다: 정사각형·2:3·홈 카드) */
  const [aspect, setAspect] = useState(1);
  const [failedUrls, setFailedUrls] = useState<string[]>([]);
  /* 받은 사진의 실제 세로 ÷ 가로 */
  const [ratios, setRatios] = useState<Record<string, number>>({});

  useLayoutEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const measure = () => {
      const { width, height } = box.getBoundingClientRect();
      if (width > 0 && height > 0) setAspect(height / width);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    return () => observer.disconnect();
  }, []);

  const urlOf = (piece: Piece) =>
    piece.kind === 'item' && piece.item.imageUrl && !failedUrls.includes(piece.item.imageUrl)
      ? piece.item.imageUrl
      : undefined;
  const ratioOf = (piece: Piece) => {
    if (piece.kind === 'missing') return MISSING_RATIO;
    const url = urlOf(piece);
    return (url && ratios[url]) || GUESS_RATIO[categoryOf(piece.item)];
  };

  const placed = layoutCollage(garments, missingCount, ratioOf, aspect);

  return (
    <div className={`relative isolate w-full overflow-hidden rounded-codi bg-gray/12 ${className}`}>
      <div ref={boxRef} className="absolute" style={{ inset: `${COLLAGE_INSET * 100}%` }}>
        {placed.map(({ piece, x, y, w, h, z }) => {
          const url = urlOf(piece);
          return (
            <div
              key={piece.kind === 'item' ? piece.item.id : `missing-${piece.index}`}
              className="absolute"
              style={{
                left: `${x * 100}%`,
                top: `${y * 100}%`,
                width: `${w * 100}%`,
                height: `${h * 100}%`,
                zIndex: z,
              }}
            >
              {piece.kind === 'missing' ? (
                <div className="flex size-full items-center justify-center rounded-codi bg-gray/20 text-center text-caption-ko text-black/50">
                  삭제된 옷
                </div>
              ) : url ? (
                <img
                  src={url}
                  alt=""
                  onLoad={(event) => {
                    const { naturalWidth, naturalHeight } = event.currentTarget;
                    if (naturalWidth > 0 && !ratios[url]) {
                      setRatios((prev) => ({ ...prev, [url]: naturalHeight / naturalWidth }));
                    }
                  }}
                  onError={() => {
                    setFailedUrls((urls) => [...urls, url]);
                    onImageError?.();
                  }}
                  className="size-full object-contain"
                />
              ) : (
                <div aria-hidden="true" className="size-full rounded-codi bg-gray/20" />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
