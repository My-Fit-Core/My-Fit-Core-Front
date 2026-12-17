import '@/styles/teamMotion.css';
// 같은 팀 테스트 빌드에서 모션을 선택한 프레임에만 적용한다.
const entry = new URL(location.href);
const gpu = entry.searchParams.get('gpu');
export const testing =
  import.meta.env.VITE_TEAM_TEST === '1' &&
  parent !== window &&
  !!window.frameElement &&
  (entry.pathname === '/login' || entry.pathname === '/compare/index.html') &&
  (gpu === 'modal' || gpu === 'motion');
export const motion = testing && gpu === 'motion';
const send = (event: object) => {
  if (testing) parent.postMessage({ type: 'mafico-compare', ...event }, location.origin);
};
const start = entry.searchParams.get('start');
if (testing) {
  const connection = document.createElement('link');
  connection.rel = 'preconnect';
  connection.href = import.meta.env.VITE_SUPABASE_URL;
  document.head.append(connection);
  document.documentElement.classList.add('team-test');
  performance.setResourceTimingBufferSize?.(1000);
  const allowed = [
    '/login',
    '/home',
    '/closet',
    '/calendar',
    '/feed',
    '/mypage',
    '/onboarding',
    '/stylemixer',
  ];
  history.replaceState(null, '', start && allowed.includes(start) ? start : '/login');
}

// 원본은 창 밖으로 전달하지 않는다. 같은 파일의 측정값만 짝지어 보여 준다.
let cancel = () => {};
export function measurePhoto(file: File, signal: AbortSignal) {
  if (!testing || signal.aborted) return;
  cancel();
  const begin = performance.now();
  send({ progress: '분석 중' });
  const digest = file
    .arrayBuffer()
    .then((b) => crypto.subtle.digest('SHA-256', b))
    .then((b) => Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, '0')).join(''))
    .catch(() => null);
  // Home은 사진을 선택 버튼 안에 둔다. 검수 목록을 공개한 뒤에만 측정한다.
  const selector = motion
    ? '[aria-label="검출 의류"][data-motion="split"] img.motion-piece'
    : '[aria-label="검출 의류"] li > img';
  let frame = 0;
  const seen = () => {
    if (stopped || signal.aborted) return;
    const img = Array.from(document.querySelectorAll<HTMLImageElement>(selector)).find(
      (item) =>
        item.complete &&
        item.naturalWidth &&
        item.getClientRects().length &&
        (!motion || Number(getComputedStyle(item).opacity) > 0),
    );
    if (!img) {
      frame = requestAnimationFrame(seen);
      return;
    }
    frame = requestAnimationFrame(async () => {
      if (signal.aborted || stopped) return;
      if (!img.isConnected) {
        frame = requestAnimationFrame(seen);
        return;
      }
      const end = performance.now();
      const resources = (
        performance.getEntriesByType('resource') as PerformanceResourceTiming[]
      ).filter((r) => r.startTime >= begin && r.startTime <= end);
      const job = resources.find((r) => /\/(analysis-jobs|retry)$/.test(new URL(r.name).pathname));
      const drafts = resources.find((r) => new URL(r.name).pathname.endsWith('/drafts'));
      const hash = await digest;
      if (!stopped && hash && job && drafts) {
        send({
          result: {
            hash,
            total: Math.round(end - begin),
            upload: Math.round(job.startTime - begin),
            accept: Math.round(job.duration),
            wait: Math.max(0, Math.round(drafts.startTime - job.responseEnd)),
            drafts: Math.round(drafts.duration),
            render: Math.round(end - drafts.responseEnd),
            polls: resources.filter((r) => /\/analysis-jobs\/[^/]+$/.test(new URL(r.name).pathname))
              .length,
          },
        });
        stop(false);
      } else stop(true);
    });
  };
  let stopped = false;
  const expired = setTimeout(() => stop(true), 310000);
  const aborted = () => stop(true);
  function stop(reset: boolean) {
    if (stopped) return;
    stopped = true;
    cancelAnimationFrame(frame);
    clearTimeout(expired);
    signal.removeEventListener('abort', aborted);
    if (reset) send({ progress: '' });
  }
  frame = requestAnimationFrame(seen);
  signal.addEventListener('abort', aborted, { once: true });
  cancel = aborted;
}
export function stopMeasurement() {
  cancel();
}
