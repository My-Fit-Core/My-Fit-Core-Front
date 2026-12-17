import { useEffect, useState } from 'react';
import { CLOTHING_THICKNESS_OPTIONS } from '@/constants/clothingThickness';
import type { ClothingThickness } from '@/types/clothing';
import Icon from '@/components/common/Icon';

type Piece = { id: string; name: string; imageUrl: string | null };
export function MotionReviewCard({
  item,
  order,
  toggle,
  edit,
  thickness,
}: {
  item: Piece & { excluded?: boolean; categoryLabel: string; thickness: ClothingThickness | null };
  order: number;
  toggle: () => void;
  edit: () => void;
  thickness: (v: ClothingThickness) => void;
}) {
  const chosen = !item.excluded;
  return (
    <li className="min-w-0 rounded-codi border border-gray/30 bg-white p-1">
      <button
        className="relative block w-full rounded-codi bg-gray/10 aria-pressed:bg-green/15"
        type="button"
        aria-pressed={chosen}
        aria-label={item.name + ' 선택'}
        onClick={toggle}
      >
        {item.imageUrl ? (
          <img
            src={item.imageUrl}
            alt=""
            className="motion-piece h-[clamp(104px,16dvh,154px)] w-full object-contain p-2"
            style={{ animationDelay: order * 250 + 'ms', opacity: chosen ? 1 : 0.32 }}
          />
        ) : (
          <span className="grid h-28 place-content-center text-caption-ko">사진 없음</span>
        )}
        <span
          className={
            'absolute top-2 right-2 grid size-6 place-content-center rounded-full ' +
            (chosen ? 'bg-green' : 'border border-gray bg-white')
          }
        >
          {chosen && <Icon name="check" size={16} />}
        </span>
      </button>
      <button
        type="button"
        aria-label={item.name + ' 카테고리 수정'}
        onClick={edit}
        disabled={!chosen}
        className="flex min-h-12 w-full items-center justify-between gap-1 px-1 text-left disabled:opacity-50"
      >
        <span className="min-w-0">
          <span className="block truncate text-body2-ko">{item.name}</span>
          <span className="block truncate text-caption-ko text-black/60">{item.categoryLabel}</span>
        </span>
        <Icon name="prev" size={15} className="rotate-180" />
      </button>
      {item.thickness && (
        <fieldset className="flex min-w-0 items-center gap-0.5" disabled={!chosen}>
          <legend className="sr-only">두께</legend>
          {CLOTHING_THICKNESS_OPTIONS.map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={v === item.thickness}
              onClick={() => thickness(v)}
              className="min-h-10 min-w-0 flex-1 text-caption-ko disabled:opacity-40"
            >
              <span
                className={
                  'inline-block rounded-full px-1 py-1 ' +
                  (v === item.thickness ? 'bg-black text-white' : 'bg-gray/15')
                }
              >
                {v}
              </span>
            </button>
          ))}
        </fieldset>
      )}
    </li>
  );
}

export function MotionPacking({ items }: { items: Piece[] }) {
  const [count, setCount] = useState(0);
  useEffect(() => {
    const timers = Array.from({ length: items.length }, (_, i) =>
      window.setTimeout(() => setCount(i + 1), 670 + i * 170),
    );
    return () => timers.forEach((t) => clearTimeout(t));
  }, [items.length]);
  return (
    <main role="status" className="mt-4">
      <h1 className="text-subheading1-ko">
        {count === items.length ? '내 옷장에 담았어요' : '내 옷장에 담고 있어요'}
      </h1>
      <p className="mt-2 text-body2-ko">
        {count} / {items.length}벌 수납
      </p>
      <div className="motion-shelf mt-8 grid grid-cols-2 gap-3 rounded-codi bg-gray/10 p-3">
        {items.map((item, i) => (
          <div
            key={item.id}
            className={
              'flex h-[clamp(108px,20dvh,170px)] items-center justify-center rounded-codi border-b-4 bg-white p-2 ' +
              (i < count ? 'border-green' : 'border-gray/30')
            }
          >
            {item.imageUrl ? (
              <img
                src={item.imageUrl}
                style={{ animationDelay: 80 + i * 170 + 'ms' }}
                alt={item.name}
                className="size-full min-h-0 min-w-0 object-contain"
              />
            ) : (
              item.name
            )}
          </div>
        ))}
      </div>
    </main>
  );
}
