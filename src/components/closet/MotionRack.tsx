import { useRef, useState } from 'react';
import Icon from '@/components/common/Icon';
import {
  getClothingCategoryLabel,
  getClothingSubcategoryLabel,
} from '@/constants/clothingCategories';
import type { ClothingDisplayItem } from '@/types/clothing';

export function ViewSwitch({
  slide,
  change,
}: {
  slide: boolean;
  change: (slide: boolean) => void;
}) {
  return (
    <div
      role="group"
      aria-label="옷장 보기 방식"
      className="flex shrink-0 rounded-[12px] border border-gray/40 p-px"
    >
      {[false, true].map((mode) => (
        <button
          key={String(mode)}
          type="button"
          aria-label={mode ? '슬라이드 보기' : '카드 보기'}
          aria-pressed={slide === mode}
          onClick={() => change(mode)}
          className="grid size-11 place-items-center rounded-codi text-black/60 aria-pressed:bg-black aria-pressed:text-white"
        >
          <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.65"
            aria-hidden="true"
          >
            {mode ? (
              <>
                <rect x="6.5" y="3.5" width="11" height="17" rx="2" />
                <path d="M3 6v12M21 6v12" />
              </>
            ) : (
              [3, 13].flatMap((x) =>
                [3, 13].map((y) => (
                  <rect key={x * 100 + y} x={x} y={y} width="8" height="8" rx="1.6" />
                )),
              )
            )}
          </svg>
        </button>
      ))}
    </div>
  );
}

export function Rack({
  items,
  open,
}: {
  items: ClothingDisplayItem[];
  open: (id: string) => void;
}) {
  const [selected, select] = useState(items[0].id);
  const [info, expand] = useState(false);
  const [offset, shift] = useState(0);
  const start = useRef<number | null>(null);
  const moved = useRef(false);
  const [failed, fail] = useState<Set<string>>(() => new Set());
  const index = Math.max(
    0,
    items.findIndex((item) => item.id === selected),
  );
  const current = items[index];
  const count = items.length;
  const at = (i: number) => (i + count) % count;
  const neighbors = count === 1 ? [0] : count === 2 ? [0, 1] : [-1, 0, 1];
  const label = current.classification.subcategory
    ? getClothingSubcategoryLabel(current.classification)
    : getClothingCategoryLabel(current.classification.category);
  function step(delta: number) {
    select(items[at(index + delta)].id);
  }
  return (
    <section className="mt-[14px]" aria-label="옷 돌려보기">
      <div
        className="relative isolate h-[clamp(186px,calc(100dvh-466px),366px)] w-full touch-pan-y overflow-clip rounded-[14px] bg-gray/10 select-none"
        onPointerDown={(event) => {
          if (!event.isPrimary || event.button !== 0) return;
          moved.current = false;
          start.current = event.clientX;
        }}
        onPointerMove={(event) => {
          if (!event.isPrimary || start.current === null || count === 1) return;
          const diff = event.clientX - start.current;
          if (Math.abs(diff) > 7) {
            event.currentTarget.setPointerCapture(event.pointerId);
            moved.current = true;
            shift(Math.max(-105, Math.min(diff, 105)));
          }
        }}
        onPointerCancel={() => {
          start.current = null;
          shift(0);
        }}
        onPointerUp={(event) => {
          if (start.current === null || !event.isPrimary) return;
          const diff = event.clientX - start.current;
          if (count > 1 && Math.abs(diff) > 35) {
            moved.current = true;
            step(diff < 0 ? 1 : -1);
          }
          start.current = null;
          shift(0);
        }}
      >
        {neighbors.map((d) => {
          const item = items[at(index + d)];
          const url = item.imageUrl;
          return (
            <button
              key={item.id}
              type="button"
              aria-label={d === 0 ? '옷 정보 보기' : d < 0 ? '왼쪽 옷 선택' : '오른쪽 옷 선택'}
              aria-expanded={d === 0 ? info : undefined}
              className="absolute top-[7%] left-[18%] grid h-[86%] w-[64%] place-items-center rounded-codi focus-visible:outline-2 motion-safe:transition-[transform,opacity] motion-safe:duration-300"
              style={{
                zIndex: d === 0 ? 2 : 1,
                opacity: d === 0 ? 1 : 0.55,
                transform:
                  'translateX(calc(' +
                  d * 76 +
                  '% + ' +
                  offset +
                  'px)) scale(' +
                  (d === 0 ? 1 : 0.77) +
                  ') rotate(' +
                  d * 7 +
                  'deg)',
                transitionDuration: offset ? '0ms' : undefined,
              }}
              onClick={(e) => {
                if (e.detail && moved.current) return;
                if (d) step(d);
                else expand(!info);
              }}
            >
              {url && !failed.has(url) ? (
                <img
                  src={url}
                  alt={item.name}
                  draggable={false}
                  onError={() => fail((old) => new Set(old).add(url))}
                  className="pointer-events-none absolute inset-0 size-full object-contain"
                />
              ) : (
                <span className="text-caption-ko">{item.name}</span>
              )}
            </button>
          );
        })}
      </div>
      <div className="mt-2 flex items-center justify-between gap-2">
        <button
          type="button"
          aria-label="이전 옷"
          className="grid size-11 shrink-0 place-items-center rounded-full border border-gray/40 disabled:opacity-30"
          disabled={count < 2}
          onClick={() => step(-1)}
        >
          <Icon name="prev" size={22} />
        </button>
        <button
          type="button"
          className="min-w-0 flex-1 py-1 text-center"
          aria-expanded={info}
          onClick={() => expand(!info)}
        >
          <span className="block truncate text-body2-ko">
            {current.name} {info ? '−' : '＋'}
          </span>
          <span aria-live="polite" className="block text-caption-ko text-black/60">
            {index + 1} / {count}
          </span>
        </button>
        <button
          type="button"
          aria-label="다음 옷"
          className="grid size-11 shrink-0 place-items-center rounded-full border border-gray/40 disabled:opacity-30"
          disabled={count < 2}
          onClick={() => step(1)}
        >
          <Icon className="rotate-180" name="prev" size={22} />
        </button>
      </div>
      {info ? (
        <div className="motion-details mt-2 flex items-center justify-between gap-2 rounded-codi bg-gray/10 px-3 py-2">
          <span className="min-w-0 truncate text-caption-ko">
            {getClothingCategoryLabel(current.classification.category)}{' '}
            {current.classification.subcategory && ' · ' + label}
          </span>
          <button
            type="button"
            onClick={() => open(current.id)}
            className="flex h-11 shrink-0 items-center gap-1 text-body2-ko"
          >
            상세 보기
            <Icon name="prev" className="rotate-180" size={16} />
          </button>
        </div>
      ) : (
        <p className="mt-3 text-center text-caption-ko text-black/60">
          {count > 1
            ? '옷을 좌우로 넘기고, 눌러서 정보를 확인하세요.'
            : '옷을 눌러 정보를 확인하세요.'}
        </p>
      )}
    </section>
  );
}
