// 테스트 탭이 열린 동안만 대상 서버를 유지한다. 주소와 인증 키는 서버에서 결정한다.
const entry = new URL(location.href);
const gpu = entry.searchParams.get('gpu');
export const testing =
  import.meta.env.VITE_TEAM_TEST === '1' &&
  parent !== window &&
  !!window.frameElement &&
  (entry.pathname === '/login' || entry.pathname === '/compare/index.html') &&
  (gpu === 'modal' || gpu === 'home4060');
export const home = testing && gpu === 'home4060';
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

export function comparisonPath(path: string) {
  if (home && path === '/home4060-status') return '/api/home4060/status';
  if (!home) return null;
  if (/^\/(garment-batches\/[^/]+\/analysis-jobs|analysis-jobs\/[^/]+\/retry)$/.test(path))
    return '/api/home4060' + path;
  return null;
}

let pending: Promise<boolean> | undefined,
  checkedAt = 0;
export async function checkHome(refresh = false) {
  if (!home) return true;
  if (pending && (!checkedAt || (!refresh && performance.now() - checkedAt < 15000)))
    return pending;
  checkedAt = 0;
  send({ state: '연결 확인 중' });
  pending = (async () => {
    let state = '연결 안 됨';
    try {
      const { apiRequest } = await import('./apis/client');
      const result = await apiRequest<{ ready: boolean }>('/home4060-status', {
        signal: AbortSignal.timeout(6000),
      });
      if (result?.ready === true) state = '분석 준비 완료';
    } catch (err) {
      const status = (err as { status?: number }).status;
      if (status === 401) state = '로그인 필요';
      if (status === 403) state = '테스터 권한 필요';
      if (status === 503 || status === 404) state = '연결 설정 대기';
    }
    checkedAt = performance.now();
    send({ state });
    if (state !== '분석 준비 완료') pending = undefined;
    return state === '분석 준비 완료';
  })();
  return pending;
}
if (home) {
  addEventListener('message', (event) => {
    if (
      event.origin === location.origin &&
      event.source === parent &&
      event.data === 'check-home4060'
    )
      void checkHome(true);
  });
  addEventListener(
    'load',
    () => {
      void checkHome();
    },
    { once: true },
  );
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
  const selector = '[aria-label="검출 의류"] li > img';
  let frame = 0;
  const seen = () => {
    if (stopped || signal.aborted) return;
    const img = Array.from(document.querySelectorAll<HTMLImageElement>(selector)).find(
      (item) => item.complete && item.naturalWidth && item.getClientRects().length,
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
