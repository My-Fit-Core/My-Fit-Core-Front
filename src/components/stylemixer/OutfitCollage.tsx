import { useLayoutEffect, useRef, useState } from 'react';
import type { ClothingCategoryId } from '@/constants/clothingCategories';

/**
 * 콜라주에 필요한 옷 정보만 (옷장 옷·홈 추천·폴더 표지 cover.items 모두 맞는다).
 * 소분류가 없는 서버 옷도 받는다 (Issue #108). 자리는 대분류로 정한다
 */
export type CollageGarment = {
  id: string;
  imageUrl?: string | null;
  classification: { category: ClothingCategoryId; subcategory?: string };
};
type ClothingItem = CollageGarment;

export type OutfitCollageProps = {
  /** 코디에 쓴 옷 (고른 순서) */
  garments: ClothingItem[];
  /** 옷장에서 삭제되어 볼 수 없는 옷 개수. 오른쪽 맨 아래에 "삭제된 옷" 상자로 보여 준다 */
  missingCount?: number;
  /** 카드 크기 (예: aspect-square, h-full) */
  className: string;
  /** 옷 사진을 못 불러왔을 때 (주소가 만료됐으면 화면이 다시 받는다, Issue #110) */
  onImageError?: () => void;
};

/**
 * 사진을 받기 전의 세로 ÷ 가로 (종류별 어림값). 사진을 받으면 실제 비율로 바꾼다 (Issue #116).
 * 예전에는 이 값으로만 칸을 정해서, 사진 모양과 칸 모양이 달라 빈 곳이 많았다
 */
const GUESS_RATIO: Record<ClothingCategoryId, number> = {
  dress: 1.9,
  bottom: 1.3,
  outerwear: 1,
  top: 0.9,
  bag: 0.9,
  shoes: 0.5,
  hat: 0.6,
  accessory: 0.9,
};
/** "삭제된 옷" 상자 비율 */
const MISSING_RATIO = 0.6;

/** 오른쪽 열에 위에서부터 놓는 순서 (두 번째 상의가 맨 위, 신발이 맨 아래) */
const SIDE_ORDER: ClothingCategoryId[] = [
  'top',
  'outerwear',
  'dress',
  'bottom',
  'hat',
  'accessory',
  'bag',
  'shoes',
];

/**
 * 종류별 너비 (상의 = 1). 실제 옷 크기에 가깝게 고정하고 콜라주 전체를 한 번에 줄인다.
 * 그래서 같은 상의는 어느 열·어느 코디에 있어도 다른 옷과 비교한 크기가 같다 (Issue #116, 사용자 결정)
 */
const WIDTH: Record<ClothingCategoryId, number> = {
  top: 1,
  outerwear: 1,
  dress: 1,
  bottom: 1,
  bag: 0.6,
  shoes: 0.7,
  hat: 0.5,
  accessory: 0.35,
};
/** 머플러는 액세서리지만 길어서 가방만큼 */
const SCARF_WIDTH = 0.6;
/** "삭제된 옷" 상자 너비 */
const MISSING_WIDTH = 0.6;

/** 상의 아래 끝과 하의 윗부분이 겹치는 정도 (상의 너비 대비) */
const WAIST_OVERLAP = 0.07;
/** 오른쪽 열 옷 사이 간격·두 열 사이 간격 (상의 너비 대비) */
const SIDE_GAP = 0.12;
const COLUMN_GAP = 0.1;
/** 아우터가 상의 뒤로 겹치는 정도 (상의 너비 대비). 사진 크기는 그대로 두고 왼쪽으로 옮긴다 (PR #122 리뷰) */
const BEHIND_OVERLAP = 0.25;

const categoryOf = (item: ClothingItem) => item.classification.category;
/** 모자·액세서리는 작아서 한 줄에 2개 (머플러는 길어서 혼자) */
const isSmall = (item: ClothingItem) =>
  (categoryOf(item) === 'hat' || categoryOf(item) === 'accessory') &&
  item.classification.subcategory !== 'scarf';

type Piece = { kind: 'item'; item: ClothingItem } | { kind: 'missing'; index: number };
type Row = Piece[];

/**
 * 왼쪽 = 입는 순서대로 상의와 하의, 또는 원피스 / 오른쪽 = 나머지
 * 상의가 두 개면 두 번째 상의는 오른쪽 맨 위 (첫 상의와 나란히, 그 밑에 아우터, 사용자 결정)
 * 상의가 없고 왼쪽이 하의 하나뿐이면 아우터를 왼쪽 위로 (한쪽만 길어지지 않게, 사용자 확인)
 */
function arrange(items: ClothingItem[], missingCount: number) {
  const of = (category: ClothingCategoryId) =>
    items.filter((item) => categoryOf(item) === category);
  const dress = of('dress')[0];
  const bottom = of('bottom')[0];
  let main: ClothingItem[];
  if (dress) main = [dress];
  else {
    const tops = of('top').slice(0, 1);
    const outer = of('outerwear')[0];
    const upper = tops.length === 0 && bottom && outer ? [outer] : tops;
    main = [...upper, ...(bottom ? [bottom] : [])];
  }

  const side: Row[] = [];
  items
    .filter((item) => !main.includes(item))
    .sort((a, b) => SIDE_ORDER.indexOf(categoryOf(a)) - SIDE_ORDER.indexOf(categoryOf(b)))
    .forEach((item) => {
      const last = side.at(-1);
      const lastPiece = last?.[0];
      if (
        last?.length === 1 &&
        lastPiece?.kind === 'item' &&
        isSmall(lastPiece.item) &&
        isSmall(item)
      ) {
        last.push({ kind: 'item', item });
      } else side.push([{ kind: 'item', item }]);
    });
  for (let i = 0; i < missingCount; i += 1) side.push([{ kind: 'missing', index: i }]);

  return { main: main.map((item): Row => [{ kind: 'item', item }]), side };
}

/** 옷 하나의 너비 (상의 너비 단위) */
function widthOf(piece: Piece) {
  if (piece.kind === 'missing') return MISSING_WIDTH;
  return piece.item.classification.subcategory === 'scarf'
    ? SCARF_WIDTH
    : WIDTH[categoryOf(piece.item)];
}

/** 한 줄의 너비·높이 (상의 너비 단위). 한 줄에 2개면 나란히 */
function rowSize(row: Row, ratioOf: (p: Piece) => number) {
  const width = row.reduce((sum, p) => sum + widthOf(p), 0) + (row.length - 1) * SIDE_GAP;
  const height = Math.max(...row.map((p) => widthOf(p) * ratioOf(p)));
  return { width, height };
}

/** 열 하나의 높이. 왼쪽 열은 허리에서 살짝 겹치고, 오른쪽 열은 간격을 둔다 */
function columnHeight(rows: Row[], ratioOf: (p: Piece) => number, main: boolean) {
  return rows.reduce(
    (sum, row, i) =>
      sum + rowSize(row, ratioOf).height + (i > 0 ? (main ? -WAIST_OVERLAP : SIDE_GAP) : 0),
    0,
  );
}

/** 놓인 자리: x·w는 안쪽 너비 대비, y·h는 안쪽 높이 대비 (0~1) */
type Placed = {
  piece: Piece;
  x: number;
  y: number;
  w: number;
  h: number;
  z: number;
};

/**
 * 종류별 고정 너비로 두 열을 놓고, 콜라주 전체를 카드에 맞게 한 번에 줄여 가운데에 둔다 (Issue #116).
 * 열 안의 옷은 가운데 정렬, 두 번째 상의가 오른쪽 맨 위면 두 열의 윗선을 맞춘다
 */
function layout(
  main: Row[],
  side: Row[],
  ratioOf: (p: Piece) => number,
  aspect: number,
  hasTop: boolean,
): Placed[] {
  const columns = [main, side].filter((rows) => rows.length > 0);
  const widths = columns.map((rows) => Math.max(...rows.map((row) => rowSize(row, ratioOf).width)));
  const heights = columns.map((rows) => columnHeight(rows, ratioOf, rows === main));
  const totalWidth = widths.reduce((sum, w) => sum + w, 0) + (columns.length - 1) * COLUMN_GAP;
  const totalHeight = Math.max(...heights);
  /* 상의 너비 1이 안쪽 너비의 몇 배인지 (모든 옷에 같은 값) */
  const k = Math.min(1 / totalWidth, aspect / totalHeight);

  const firstSide = side[0]?.[0];
  const alignTop =
    columns.length === 2 && firstSide?.kind === 'item' && categoryOf(firstSide.item) === 'top';

  const placed: Placed[] = [];
  let x = (1 - totalWidth * k) / 2;
  columns.forEach((rows, c) => {
    const isMain = rows === main;
    const columnWidth = widths[c];
    let y = (aspect - (alignTop ? totalHeight : heights[c]) * k) / 2;
    rows.forEach((row, r) => {
      if (r > 0) y += (isMain ? -WAIST_OVERLAP : SIDE_GAP) * k;
      const size = rowSize(row, ratioOf);
      let rowX = x + ((columnWidth - size.width) / 2) * k;
      row.forEach((piece) => {
        const pw = widthOf(piece) * k;
        const ph = widthOf(piece) * ratioOf(piece) * k;
        /* 상의 바로 옆(오른쪽 맨 위)일 때만. 두 번째 상의 밑에 있으면 옮기지 않는다 */
        const behind =
          !isMain &&
          r === 0 &&
          hasTop &&
          piece.kind === 'item' &&
          categoryOf(piece.item) === 'outerwear';
        placed.push({
          piece,
          x: behind ? rowX - (COLUMN_GAP + BEHIND_OVERLAP) * k : rowX,
          y: (y + (size.height * k - ph) / 2) / aspect,
          w: pw,
          h: ph / aspect,
          /* 왼쪽 열이 위, 그 안에서는 상의가 하의 위 */
          z: isMain ? 10 - r : behind ? 0 : 5,
        });
        rowX += pw + SIDE_GAP * k;
      });
      y += size.height * k;
    });
    x += (columnWidth + COLUMN_GAP) * k;
  });
  /* 아우터를 왼쪽으로 옮기면 오른쪽이 비므로, 실제로 놓인 옷 전체를 다시 가로 가운데로 */
  const left = Math.min(...placed.map((p) => p.x));
  const right = Math.max(...placed.map((p) => p.x + p.w));
  const shift = (1 - left - right) / 2;
  return placed.map((p) => ({ ...p, x: p.x + shift }));
}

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

  const { main, side } = arrange(garments, missingCount);
  const hasTop = main.some(([p]) => p.kind === 'item' && categoryOf(p.item) === 'top');
  const placed = layout(main, side, ratioOf, aspect, hasTop);

  return (
    <div className={`relative isolate w-full overflow-hidden rounded-codi bg-gray/12 ${className}`}>
      <div ref={boxRef} className="absolute inset-[3%]">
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
