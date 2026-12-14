import { useState } from 'react';
import type { ClothingCategoryId } from '@/constants/clothingCategories';
import type { ClothingDisplayItem } from '@/types/clothing';

/** 소분류가 없는 서버 옷도 받는다 (홈 추천, Issue #108). 자리는 대분류로 정한다 */
type ClothingItem = ClothingDisplayItem;

export type OutfitCollageProps = {
  /** 코디에 쓴 옷 (고른 순서) */
  garments: ClothingItem[];
  /** 옷장에서 삭제되어 볼 수 없는 옷 개수. 오른쪽 맨 아래에 "삭제된 옷" 상자로 보여 준다 */
  missingCount?: number;
  /** 카드 비율 (예: aspect-square) */
  className: string;
};

/** 종류별 세로 크기 비율. 옷은 크게, 모자·액세서리는 작게 */
const HEIGHT: Record<ClothingCategoryId, number> = {
  dress: 2.6,
  bottom: 1.6,
  outerwear: 1.3,
  top: 1.1,
  bag: 1,
  shoes: 0.8,
  hat: 0.5,
  accessory: 0.5,
};

/** 오른쪽 열에 위에서부터 놓는 순서 (신발이 맨 아래) */
const SIDE_ORDER: ClothingCategoryId[] = [
  'outerwear',
  'top',
  'dress',
  'bottom',
  'hat',
  'accessory',
  'bag',
  'shoes',
];

const categoryOf = (item: ClothingItem) => item.classification.category;
/** 머플러는 액세서리지만 길어서 가방만큼 크게 */
const heightOf = (item: ClothingItem) =>
  item.classification.subcategory === 'scarf' ? HEIGHT.bag : HEIGHT[categoryOf(item)];
const isSmall = (item: ClothingItem) => heightOf(item) <= 0.5;

/** 왼쪽 = 입는 순서대로 상의와 하의, 또는 원피스 / 오른쪽 = 나머지 (아우터는 항상 오른쪽 맨 위) */
function arrange(items: ClothingItem[]): { main: ClothingItem[][]; side: ClothingItem[][] } {
  const find = (category: ClothingCategoryId) =>
    items.find((item) => categoryOf(item) === category);
  const dress = find('dress');
  const main = (dress ? [dress] : [find('top'), find('bottom')]).filter(
    (item) => item !== undefined,
  );

  const side: ClothingItem[][] = [];
  items
    .filter((item) => !main.includes(item))
    .sort((a, b) => SIDE_ORDER.indexOf(categoryOf(a)) - SIDE_ORDER.indexOf(categoryOf(b)))
    .forEach((item) => {
      /* 작은 것은 한 줄에 2개씩 */
      const last = side.at(-1);
      if (last?.length === 1 && isSmall(last[0]) && isSmall(item)) last.push(item);
      else side.push([item]);
    });

  return { main: main.map((item) => [item]), side };
}

/**
 * 누끼 딴 옷 사진을 입는 순서대로 놓는 콜라주 (배경은 옷장 카드 사진 칸과 같은 gray/12)
 * - 아우터는 상의가 있을 때만 상의 뒤로 살짝 겹친다 (원피스·하의만 있으면 겹치지 않는다)
 * - 사진이 없거나 불러오지 못한 옷도 빼지 않고 분류 자리에 회색 상자로 둔다 (옷 이름은 보여 주지 않는다)
 * - 옷장에서 삭제된 옷은 오른쪽 맨 아래에 회색 상자 + "삭제된 옷" (PR #54 리뷰)
 */
export default function OutfitCollage({
  garments,
  missingCount = 0,
  className,
}: OutfitCollageProps) {
  const [failedUrls, setFailedUrls] = useState<string[]>([]);
  const { main, side } = arrange(garments);
  const hasTop = main.some(([item]) => categoryOf(item) === 'top');
  const columns = [
    { key: 'main', rows: main, missing: 0, className: 'z-1 flex-[1.2]' },
    { key: 'side', rows: side, missing: missingCount, className: 'flex-1' },
  ].filter((column) => column.rows.length > 0 || column.missing > 0);

  return (
    <div
      className={`isolate flex w-full gap-[2%] overflow-hidden rounded-codi bg-gray/12 p-[4%] ${className}`}
    >
      {columns.map((column) => (
        <div key={column.key} className={`relative flex min-w-0 flex-col ${column.className}`}>
          {column.rows.map((row) => (
            <div
              key={row[0].id}
              className="flex min-h-0 basis-0 gap-[6%]"
              style={{ flexGrow: heightOf(row[0]) }}
            >
              {row.map((item) => {
                const behind = column.key === 'side' && hasTop && categoryOf(item) === 'outerwear';
                const url = item.imageUrl;
                return (
                  <div key={item.id} className="relative min-w-0 flex-1">
                    {url && !failedUrls.includes(url) ? (
                      <img
                        src={url}
                        alt=""
                        onError={() => setFailedUrls((urls) => [...urls, url])}
                        className={`absolute inset-y-0 right-0 h-full object-contain py-[2%] ${
                          behind ? 'w-[135%] max-w-none' : 'w-full'
                        } ${categoryOf(item) === 'shoes' ? 'object-bottom' : ''}`}
                      />
                    ) : (
                      <div
                        aria-hidden="true"
                        className="absolute inset-x-[4%] inset-y-[4%] rounded-codi bg-gray/20"
                      />
                    )}
                  </div>
                );
              })}
            </div>
          ))}
          {/* 옷장에서 삭제된 옷: 분류를 알 수 없어 오른쪽 맨 아래에 가방 크기 회색 상자 + 글자 */}
          {Array.from({ length: column.missing }, (_, i) => (
            <div
              key={`missing-${i}`}
              className="relative min-h-0 basis-0"
              style={{ flexGrow: HEIGHT.bag }}
            >
              <div className="absolute inset-x-[4%] inset-y-[4%] flex items-center justify-center rounded-codi bg-gray/20 text-center text-caption-ko text-black/50">
                삭제된 옷
              </div>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
