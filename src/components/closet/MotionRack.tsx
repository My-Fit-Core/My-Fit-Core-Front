import ClosetItemCard from '@/components/closet/ClosetItemCard';
import { ClothingDetail } from '@/pages/closet/ClosetDetailPage';
import { useRef, useState, useLayoutEffect, useEffectEvent } from 'react';
import type { Garment } from '@/apis/closet';
import { toGarmentDetailItem } from '@/utils/garmentDetails';
import type { ClothingCategoryFilter } from '@/types/clothing';
import { CLOTHING_CATEGORY_IDS } from '@/constants/clothingCategories';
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
      className="flex shrink-0 rounded-codi border border-gray/40 p-px"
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

export function QuickCategories({
  filter,
  change,
}: {
  filter: ClothingCategoryFilter;
  change: (next: ClothingCategoryFilter) => void;
}) {
  const active =
    filter.kind === 'all'
      ? null
      : filter.kind === 'category'
        ? filter.category
        : filter.classification.category;
  const order = ['top', 'bottom', 'outerwear', 'dress', 'shoes', 'bag', 'hat', 'accessory'];
  const categories = [
    null,
    ...[...CLOTHING_CATEGORY_IDS].sort((a, b) => order.indexOf(a) - order.indexOf(b)),
  ];
  return (
    <div
      className="flex gap-1.5 overflow-x-auto py-3 [scrollbar-width:none]"
      role="group"
      aria-label="대분류 바로 선택"
    >
      {categories.map((c) => (
        <button
          type="button"
          key={c ?? 'all'}
          aria-pressed={active === c}
          className="h-9 shrink-0 rounded-full bg-gray/15 px-2.5 text-caption-ko aria-pressed:bg-black aria-pressed:text-white"
          onClick={() => change(c ? { kind: 'category', category: c } : { kind: 'all' })}
        >
          {c ? getClothingCategoryLabel(c) : '전체'}
        </button>
      ))}
    </div>
  );
}

// 목록 응답에는 색상이 없다. 투명한 배경을 제외하고 가장 넓은 색상 구간을 찾는다.
function dominant(img: HTMLImageElement) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 40;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.drawImage(img, 0, 0, 40, 40);
  const pixels = ctx.getImageData(0, 0, 40, 40).data;
  const bins = new Map<number, number[]>();
  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i + 3] < 160) continue;
    const key = (pixels[i] >> 5) * 64 + (pixels[i + 1] >> 5) * 8 + (pixels[i + 2] >> 5);
    const bin = bins.get(key) ?? [0, 0, 0, 0];
    for (let k = 0; k < 3; k++) bin[k] += pixels[i + k];
    bin[3]++;
    bins.set(key, bin);
  }
  const most = [...bins.values()].sort((a, b) => b[3] - a[3])[0];
  if (!most) return;
  const rgb = most.slice(0, 3).map((x) => Math.round(x / most[3]));
  const swatches: Record<string, number[]> = {
    검정: [24, 22, 25],
    짙은회색: [64, 64, 67],
    회색: [131, 132, 136],
    연회색: [195, 195, 197],
    흰색: [245, 245, 245],
    아이보리: [240, 232, 213],
    베이지: [205, 178, 143],
    갈색: [115, 77, 55],
    남색: [34, 45, 74],
    파랑: [66, 106, 166],
    하늘색: [167, 197, 231],
    빨강: [189, 41, 52],
    분홍: [230, 165, 181],
    주황: [226, 117, 51],
    노랑: [228, 201, 82],
    카키: [113, 115, 78],
    초록: [54, 127, 76],
    보라: [127, 83, 160],
  };
  const distance = (v: number[]) => v.reduce((d, x, k) => d + (x - rgb[k]) ** 2, 0);
  const name = Object.keys(swatches).sort(
    (a, b) => distance(swatches[a]) - distance(swatches[b]),
  )[0];
  return { name, hex: 'rgb(' + rgb.join(',') + ')' };
}
function Color({ url }: { url?: string | null }) {
  const [sample, set] = useState<ReturnType<typeof dominant>>();
  useLayoutEffect(() => {
    if (!url) return;
    const im = new Image();
    im.crossOrigin = 'anonymous';
    im.onload = () => {
      try {
        set(dominant(im));
      } catch {
        set(undefined);
      }
    };
    im.src = url;
    return () => {
      im.onload = null;
    };
  }, [url]);
  return (
    <dd className="flex items-center gap-1">
      {sample ? (
        <>
          <i
            className="size-3 rounded-full border border-black/10"
            style={{ background: sample.hex }}
          />
          {sample.name}
        </>
      ) : (
        '—'
      )}
    </dd>
  );
}

function wrap(x: number, n: number) {
  return ((x % n) + n) % n;
}
export function Rack({
  items,
  garments,
  slide,
  onRemoved,
}: {
  items: ClothingDisplayItem[];
  garments: Garment[];
  slide: boolean;
  onRemoved: () => void;
}) {
  const n = items.length;
  const [open, setOpen] = useState(true);
  const tiles = useRef<HTMLUListElement>(null);
  const [pull, setPull] = useState(0);
  const [pos, P] = useState(0);
  const [size, S] = useState([0, 0]);
  const [broken, fail] = useState<Set<string>>(() => new Set());
  const rack = useRef<HTMLDivElement>(null),
    frame = useRef(0),
    actual = useRef(0),
    target = useRef(0);
  const startY = useRef(0);
  const drag = useRef<{
    x: number;
    last: number;
    t: number;
    speed: number;
    start: number;
    moved: boolean;
    i?: string | null;
  } | null>(null);
  const pending = useRef<number | null>(null);
  const index = wrap(Math.round(pos), n),
    item = items[index];
  const raw = garments.find((g) => g.id === item.id);
  const d = raw ? toGarmentDetailItem(raw) : item;
  useLayoutEffect(() => () => cancelAnimationFrame(frame.current), []);
  const [w, h] = size,
    side = Math.min(h * 0.9, w * 0.72),
    step = Math.max(1, side * 0.39);
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([e]) => S([e.contentRect.width, e.contentRect.height]));
    observer.observe(rack.current!);
    return () => observer.disconnect();
  }, []);
  function put(x: number) {
    actual.current = x;
    P(x);
  }
  function snap(to: number, instant = false) {
    cancelAnimationFrame(frame.current);
    drag.current = null;
    const start = actual.current,
      finish = n === 1 ? 0 : Math.round(to);
    target.current = finish;
    if (instant || matchMedia('(prefers-reduced-motion:reduce)').matches) {
      put(finish);
      return;
    }
    let time: number | undefined;
    function tick(now: number) {
      time ??= now;
      const t = Math.min(1, Math.max(0, (now - time) / 320));
      put(start + (finish - start) * (1 - (1 - t) ** 3));
      if (t < 1) frame.current = requestAnimationFrame(tick);
    }
    frame.current = requestAnimationFrame(tick);
  }
  function change(k: number) {
    snap(target.current + k);
  }
  function select(i: number) {
    const a = actual.current,
      delta = wrap(i - a + n / 2, n) - n / 2;
    snap(a + delta);
    setOpen(true);
  }
  const wheelStep = useEffectEvent(change);
  useLayoutEffect(() => {
    const el = rack.current!;
    let last = -Infinity;
    function wheel(e: WheelEvent) {
      e.preventDefault();
      if (performance.now() - last < 145) return;
      const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      if (delta) {
        wheelStep(Math.sign(delta));
        last = performance.now();
      }
    }
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, []);
  useLayoutEffect(() => {
    const grid = tiles.current;
    if (slide || !grid) return;
    const reveal = () => {
      const active = grid.querySelector<HTMLElement>('[aria-pressed="true"]');
      if (!active) return;
      const start = active.offsetTop;
      if (
        start < grid.scrollTop ||
        start + active.offsetHeight > grid.scrollTop + grid.clientHeight
      )
        grid.scrollTop = start;
    };
    reveal();
    const observer = new ResizeObserver(reveal);
    observer.observe(grid);
    return () => observer.disconnect();
  }, [index, slide, open]);
  const axis = (e: React.PointerEvent) => e.clientX;

  return (
    <section
      aria-label="옷 돌려보기"
      onKeyDown={(e) => {
        if ((e.target as HTMLElement).closest('dialog')) return;
        if (e.key === 'Escape') setOpen(false);
        if (['ArrowLeft', 'ArrowRight'].includes(e.key)) {
          e.preventDefault();
          change(e.key === 'ArrowLeft' ? -1 : 1);
        }
      }}
    >
      <div className="motion-wardrobe" data-open={open}>
        <div
          ref={rack}
          role="group"
          aria-label="옷걸이"
          tabIndex={0}
          className="motion-hangers"
          hidden={!slide}
          onClick={() => {
            if (pending.current !== null) select(pending.current);
            pending.current = null;
          }}
          onPointerDown={(e) => {
            pending.current = null;
            if (e.button !== 0) return;
            cancelAnimationFrame(frame.current);
            e.currentTarget.setPointerCapture(e.pointerId);
            const x = axis(e);
            drag.current = {
              x,
              last: x,
              t: e.timeStamp,
              speed: 0,
              start: actual.current,
              i: (e.target as HTMLElement).closest('[data-i]')?.getAttribute('data-i'),
              moved: false,
            };
          }}
          onPointerMove={(e) => {
            const g = drag.current;
            if (!g || n === 1) return;
            const x = axis(e),
              dx = g.x - x;
            if (Math.abs(dx) > 5) g.moved = true;
            if (g.moved) {
              put(g.start + dx / step);
              if (e.timeStamp > g.t) g.speed = (g.last - x) / step / (e.timeStamp - g.t);
              g.t = e.timeStamp;
              g.last = x;
            }
          }}
          onPointerCancel={() => snap(actual.current)}
          onPointerUp={(e) => {
            const g = drag.current;
            if (!g) return;
            drag.current = null;
            if (!g.moved && g.i != null) pending.current = +g.i;
            else
              snap(
                actual.current +
                  (e.timeStamp - g.t < 90 ? Math.max(-1.4, Math.min(1.4, g.speed * 85)) : 0),
              );
          }}
        >
          {Array.from({ length: Math.min(7, n) }, (_, k) =>
            wrap(index + k - Math.floor(Math.min(n, 7) / 2), n),
          ).map((i) => {
            const x = items[i],
              delta = wrap(i - pos + n / 2, n) - n / 2,
              a = Math.abs(delta),
              scale = 1 - 0.17 * Math.min(1.8, a);
            const opacity =
              n === 1
                ? 1
                : n === 2
                  ? 1 - 0.44 * a
                  : Math.max(0.12, 1 - 0.32 * a) * Math.min(1, (n / 2 - a) * 3);
            const url = x.imageUrl;
            return (
              <button
                type="button"
                key={x.id}
                data-i={i}
                className="absolute top-1/2 left-1/2"
                aria-label={i === index ? '옷 정보 보기' : x.name + ' 선택'}
                aria-expanded={i === index ? open : undefined}
                onClick={(e) => {
                  if (!e.detail) select(i);
                }}
                style={{
                  width: side,
                  height: side,
                  zIndex: 100 - Math.round(a * 10),
                  opacity,
                  transform:
                    'translate(-50%,-50%) translate3d(' +
                    delta * step +
                    'px,0,0) scale(' +
                    scale +
                    ') rotate(' +
                    delta * 6 +
                    'deg)',
                }}
              >
                {url && !broken.has(url) ? (
                  <img
                    src={url}
                    alt={x.name}
                    draggable={false}
                    onError={() => fail((old) => new Set(old).add(url))}
                    className="pointer-events-none size-full object-contain drop-shadow-md"
                  />
                ) : (
                  x.name
                )}
              </button>
            );
          })}
        </div>
        {!slide && (
          <ul
            aria-label="내 옷 목록"
            ref={tiles}
            className="relative grid min-h-0 flex-1 grid-cols-2 content-start gap-3 overflow-y-auto overscroll-contain p-1"
          >
            {items.map((x, i) => (
              <li key={x.id} className="min-w-0">
                <button
                  type="button"
                  aria-label={x.name + ' 정보 보기'}
                  aria-pressed={index === i && open}
                  onClick={() => {
                    snap(i, true);
                    setOpen(true);
                  }}
                  className="w-full rounded-codi text-left aria-pressed:ring-2 aria-pressed:ring-green"
                >
                  <ClosetItemCard item={x} mode="display" lazyImage showSubcategory />
                </button>
              </li>
            ))}
          </ul>
        )}
        {open && (
          <aside
            className="motion-sheet"
            aria-label="선택한 옷 정보"
            style={{ transform: 'translateY(' + pull + 'px)' }}
          >
            <button
              type="button"
              className="absolute top-0 left-1/2 grid h-8 w-14 -translate-x-1/2 touch-none place-content-center"
              aria-label="의류 정보 내리기"
              onPointerDown={(e) => {
                startY.current = e.clientY;
                e.currentTarget.setPointerCapture(e.pointerId);
              }}
              onPointerMove={(e) => {
                if (e.currentTarget.hasPointerCapture(e.pointerId))
                  setPull(Math.max(0, e.clientY - startY.current));
              }}
              onPointerCancel={() => setPull(0)}
              onPointerUp={(e) => {
                if (e.clientY - startY.current > 48) setOpen(false);
                setPull(0);
              }}
              onClick={() => setOpen(false)}
            >
              <span className="h-[5px] w-12 rounded-full bg-gray/60" />
            </button>
            <button
              type="button"
              aria-label="정보 닫기"
              className="absolute top-0 right-1 size-10 text-xl text-black/60"
              onClick={() => setOpen(false)}
            >
              ×
            </button>
            <div className="flex min-h-9 items-center justify-between pr-6">
              <h3 className="text-body2-ko font-medium">의류 정보</h3>
              <div className="flex">
                <ClothingDetail key={d.id} item={d} actionsOnly returnToList={onRemoved} />
              </div>
            </div>
            <div aria-live="polite" key={d.id}>
              <div className="text-caption-ko text-black/60">
                {getClothingCategoryLabel(d.classification.category)}
                {d.classification.subcategory &&
                  ' · ' + getClothingSubcategoryLabel(d.classification)}
              </div>
              <h2 className="mt-1 truncate text-body1-ko font-medium">{d.name}</h2>
              <dl className="my-2 flex flex-wrap items-center gap-x-2 border-y border-gray/30 py-2.5 text-caption-ko">
                <dt className="text-black/60">색상(추정)</dt>
                <Color url={d.imageUrl} />
                <dt className="ml-3 text-black/60">두께</dt>
                <dd>{d.thickness ?? '미입력'}</dd>
              </dl>
              <p className="text-caption-ko text-black/60">메모</p>
              <p className="mt-1 text-caption-ko whitespace-pre-wrap break-words">
                {d.memo || '등록된 메모가 없어요'}
              </p>
            </div>
          </aside>
        )}
      </div>
      <div className="mt-2 flex items-center justify-between gap-2">
        <button
          type="button"
          aria-label="이전 옷"
          disabled={n < 2}
          className="grid size-11 place-items-center rounded-full border border-gray/40 disabled:opacity-30"
          onClick={() => change(-1)}
        >
          <Icon name="prev" size={22} />
        </button>
        <button
          type="button"
          className="min-w-0 flex-1"
          aria-label={open ? '정보 접기' : '정보 펼치기'}
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          <span className="block truncate text-body2-ko">{open ? d.name : d.name + ' ＋'}</span>
          <span className="block text-caption-ko text-black/60">
            {index + 1} / {n}
          </span>
        </button>
        <button
          type="button"
          aria-label="다음 옷"
          disabled={n < 2}
          className="grid size-11 place-items-center rounded-full border border-gray/40 disabled:opacity-30"
          onClick={() => change(1)}
        >
          <Icon name="prev" className="rotate-180" size={22} />
        </button>
      </div>
    </section>
  );
}
