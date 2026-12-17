import { useEffect, useEffectEvent, useRef, useState } from 'react';
import type { CodiRecommendation } from '@/types/home';
import { garment, renderer } from './recommendationRail';

type Props = {
  photos?: string[];
  looks: CodiRecommendation[] | null;
  selected: number;
  expanded: boolean;
  onOpen: () => void;
  onPick: (i: number) => void;
  onFailure: () => void;
};

export default function MotionLooks({
  photos,
  looks,
  selected,
  expanded,
  onOpen,
  onPick,
  onFailure,
}: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const phase = useRef(0);
  const touch = useRef<number | null>(null);
  const cache = useRef(new Map<string, Promise<HTMLCanvasElement>>());
  const [run, replay] = useState(0);
  const [complete, finish] = useState('');
  const [skip, skipTo] = useState('');
  const id = JSON.stringify([run, looks?.map((c) => c.id)]);
  const data = JSON.stringify(
    looks?.map((c) => {
      if (!c.garments || c.garments.length !== c.items.length || c.items.length < 4)
        return c.items.map((i) => i.imageUrl);
      const order = ['top', 'bottom', 'dress', 'outerwear', 'shoes', 'bag', 'hat', 'accessory'];
      return [...c.garments]
        .sort(
          (a, b) =>
            order.indexOf(a.classification.category) - order.indexOf(b.classification.category),
        )
        .map((i) => i.imageUrl);
    }) ?? [],
  );
  const ready = !!looks && complete === id;
  const fail = useEffectEvent(onFailure);
  const waitingPhotos = JSON.stringify(photos?.slice(0, 8) ?? []);
  const spinner = useRef<{ urls: string[]; images: HTMLCanvasElement[] } | null>(null);
  useEffect(() => {
    const target = canvas.current;
    if (!target) return;
    const groups: string[][] = JSON.parse(data);
    const loading = !groups.length;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    let active = true,
      frame = 0;
    const pool = cache.current;
    const load = (src: string) => {
      if (!pool.has(src)) pool.set(src, garment(src));
      return pool.get(src)!;
    };
    async function prepare(view: HTMLCanvasElement) {
      const candidates: string[] = JSON.parse(waitingPhotos);
      // 응답을 받는 동안에도 같은 옷과 같은 속도로 회전을 이어간다.
      const previous = spinner.current;
      if (!loading && previous && !ready && skip !== id && !reduced.matches) {
        const loop = renderer(view, previous.images, [[0]]);
        const since = performance.now(),
          offset = phase.current;
        const advance = (now: number) => {
          if (!active) return;
          phase.current = offset + Math.max(0, now - since) * 0.015;
          loop(0, 0, true, phase.current);
          frame = requestAnimationFrame(advance);
        };
        frame = requestAnimationFrame(advance);
      }
      const required = [...new Set(groups.flat())];
      const initial = loading ? candidates : (previous?.urls ?? []);
      const urls = [...new Set([...initial, ...required])];
      if (!urls.length) return;
      const results = await Promise.allSettled(urls.map(load));
      if (!active) return;
      cancelAnimationFrame(frame);
      const good: string[] = [],
        images: HTMLCanvasElement[] = [];
      results.forEach((r, i) => {
        if (r.status === 'fulfilled') {
          good.push(urls[i]);
          images.push(r.value);
        }
      });
      if (!images.length || required.some((url) => !good.includes(url))) {
        fail();
        return;
      }
      if (loading) spinner.current = { urls: good, images };
      const indices = loading ? [[0]] : groups.map((g) => g.map((url) => good.indexOf(url)));
      const paint = renderer(view, images, indices);
      const start = performance.now();
      function tick(now: number) {
        if (!active) return;
        const elapsed = Math.max(0, (now - start) / 1000);
        if (loading) phase.current = elapsed < 0.2 ? 37.5 * elapsed ** 2 : 15 * (elapsed - 0.1);
        const end = paint(
          ready || skip === id || reduced.matches ? 100 : elapsed,
          selected,
          loading,
          phase.current,
        );
        if (end && !loading) {
          finish(id);
          return;
        }
        if (!reduced.matches) frame = requestAnimationFrame(tick);
      }
      tick(start);
    }
    const timeout = window.setTimeout(() => {
      if (active) fail();
    }, 8500);
    prepare(target)
      .then(() => clearTimeout(timeout))
      .catch(() => {
        if (active) fail();
      });
    return () => {
      active = false;
      cancelAnimationFrame(frame);
      clearTimeout(timeout);
    };
  }, [data, id, selected, ready, skip, waitingPhotos]);
  return (
    <div className="w-full">
      <div className="motion-canvas relative mx-auto aspect-[350/368] w-full">
        <canvas
          ref={canvas}
          className="absolute inset-0 size-full rounded-codi bg-gray/10"
          width={700}
          height={736}
          aria-hidden="true"
        />
        {!looks && !photos?.length && (
          <p className="absolute inset-0 grid place-items-center text-body2-ko">
            추천 코디를 만들고 있어요
          </p>
        )}
        {looks && ready && (
          <>
            <button
              type="button"
              className="absolute inset-y-0 left-0 w-[65.43%] touch-pan-y rounded-codi aria-expanded:bg-white/40 aria-expanded:ring-2 aria-expanded:ring-black/25"
              aria-expanded={expanded}
              aria-label={'추천 코디 ' + (selected + 1) + ' 선택'}
              onTouchStart={(e) => {
                touch.current = e.touches[0].clientX;
              }}
              onTouchEnd={(e) => {
                if (touch.current === null) return;
                const dx = e.changedTouches[0].clientX - touch.current;
                touch.current = null;
                if (Math.abs(dx) > 40)
                  onPick((selected + (dx < 0 ? 1 : -1) + looks.length) % looks.length);
              }}
              onClick={onOpen}
            />
            {looks.map((look, i) => (
              <button
                key={look.id}
                type="button"
                className="absolute right-0 h-[31.52%] w-[30.86%] rounded-codi"
                style={{ top: ((i * 126) / 368) * 100 + '%' }}
                aria-label={i + 1 + '번 코디 보기'}
                aria-pressed={i === selected}
                onClick={() => onPick(i)}
              >
                <span className="sr-only">{look.items.map((t) => t.name).join(', ')}</span>
              </button>
            ))}
          </>
        )}
      </div>
      <div className="motion-canvas mx-auto flex min-h-11 w-full items-center justify-between gap-2">
        <span role="status" className="text-caption-ko text-black/80">
          {ready
            ? selected + 1 + '번 코디 선택 중'
            : looks
              ? '추천 코디를 담고 있어요'
              : '내 옷장에서 코디를 찾고 있어요'}
        </span>
        {looks && (
          <button
            type="button"
            className="rounded-full border border-gray/40 px-3 py-2 text-caption-ko"
            onClick={() => {
              if (!ready) {
                skipTo(id);
                return;
              }
              phase.current = 0;
              onPick(0);
              replay((v) => v + 1);
            }}
          >
            {ready ? '다시 보기' : '건너뛰기'}
          </button>
        )}
      </div>
      <span className="sr-only">
        {ready ? looks?.[selected].items.map((i) => i.name).join(', ') : ''}
      </span>
    </div>
  );
}
