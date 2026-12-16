import { testing } from '@/comparison';
type AccessToken = string | { token: string; userId: string };
/** 로그인 쪽에서 연결해 주는 함수. 세션이 없으면 null */
export type AuthProvider = {
  getAccessToken: () => Promise<AccessToken | null>;
  /** 토큰을 새로 받는다. 받을 수 없으면 null */
  refreshAccessToken: () => Promise<AccessToken | null>;
};

type ApiErrorInfo = {
  /** HTTP 상태. 서버 응답을 받지 못했으면 0 */
  status: number;
  /** 서버의 error.code 또는 아래 코드에서 정한 값 (NETWORK_ERROR 등) */
  code: string;
  message: string;
  /** 같은 요청을 다시 보내 볼 만한지 */
  retryable?: boolean;
  requestId?: string;
  /** 429일 때 기다릴 시간(초) */
  retryAfter?: number;
  details?: unknown;
};

/** API 호출 실패는 모두 이 오류로 온다. 요청을 직접 취소한 경우만 AbortError */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly retryable: boolean;
  readonly requestId?: string;
  readonly retryAfter?: number;
  readonly details?: unknown;

  constructor(info: ApiErrorInfo) {
    super(info.message);
    this.name = 'ApiError';
    this.status = info.status;
    this.code = info.code;
    this.retryable = info.retryable ?? false;
    this.requestId = info.requestId;
    this.retryAfter = info.retryAfter;
    this.details = info.details;
  }
}

export type ApiRequestOptions = {
  expectedStatus?: number;
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  /** 주소 뒤에 붙는 값. undefined는 빼고 보낸다 */
  query?: Record<string, string | number | boolean | undefined>;
  /** JSON으로 보낼 내용 */
  body?: unknown;
  /** 로그인 없이 부르는 API(추구미 목록 등)만 false */
  auth?: boolean;
  /** 명세에서 Idempotency-Key가 필수인 요청에 넣는다. createIdempotencyKey() 참고 */
  idempotencyKey?: string;
  signal?: AbortSignal;
  userId?: string;
};

// 테스트 탭의 기본 목록만 계정별 메모리에 잠시 둔다. 필터·다음 페이지는 그대로 조회한다.
type FirstPage = { until: number; pending: ReturnType<typeof sendRequest> };
type PageScope = { userId: string; signal: AbortSignal; pages: Map<string, FirstPage> };
let firstPages: PageScope | undefined;
function clearFirstPages() {
  firstPages?.pages.clear();
}

export function prepareFirstPages(
  userId: string,
  signal: AbortSignal,
  onPhotos?: (urls: string[]) => void,
) {
  if (!testing || signal.aborted) return;
  if (firstPages?.signal !== signal || firstPages.userId !== userId) {
    firstPages = { userId, signal, pages: new Map() };
    signal.addEventListener(
      'abort',
      () => {
        if (firstPages?.signal === signal) firstPages = undefined;
      },
      { once: true },
    );
  }
  const network = (
    navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }
  ).connection;
  if (
    network?.saveData ||
    network?.effectiveType?.includes('2g') ||
    document.hidden ||
    window.frameElement?.hasAttribute('hidden')
  )
    return;
  for (const [path, limit, count] of [
    ['/feed', 20, 2],
    ['/garments', 50, 6],
  ] as const) {
    void apiRequest<{ items: { image?: { url: string }; media?: { url: string }[] }[] }>(path, {
      query: { limit },
      userId,
      signal,
    })
      .then((data) => {
        if (signal.aborted || firstPages?.signal !== signal || !firstPages.pages.has(path)) return;
        const photos: string[] = [];
        for (const item of data.items.slice(0, count)) {
          const src = path === '/feed' ? item.media?.[0]?.url : item.image?.url;
          if (!src || !src.startsWith(import.meta.env.VITE_SUPABASE_URL + '/storage/')) continue;
          const image = new Image();
          photos.push(src);
          image.fetchPriority = 'low';
          image.src = src;
        }
        if (path === '/garments') onPhotos?.(photos);
      })
      .catch(() => {
        /* 미리 읽지 못하면 화면을 열 때 다시 요청한다. */
      });
  }
}

async function firstPage(
  scope: PageScope,
  path: string,
  request: (signal?: AbortSignal) => ReturnType<typeof sendRequest>,
  signal?: AbortSignal,
) {
  let item = scope.pages.get(path);
  if (!item || item.until <= Date.now()) {
    const pending = request(scope.signal);
    item = { until: Date.now() + 12000, pending };
    scope.pages.set(path, item);
    const forget = () => {
      if (scope.pages.get(path)?.pending === pending) scope.pages.delete(path);
    };
    window.setTimeout(forget, 12000);
    void pending.then(({ response, text }) => {
      if (response.status !== 200) {
        forget();
        return;
      }
      try {
        const page = JSON.parse(text);
        if (!Array.isArray(page.items)) forget();
      } catch {
        forget();
      }
    }, forget);
  }
  const result = await item.pending;
  scope.signal.throwIfAborted();
  signal?.throwIfAborted();
  return result;
}

let authProvider: AuthProvider | null = null;
let refreshing: Promise<AccessToken | null> | null = null;

/** 로그인 코드에서 앱을 시작할 때 한 번 부른다 */
export function setAuthProvider(provider: AuthProvider | null) {
  authProvider = provider;
  refreshing = null;
}

/**
 * 중복 저장 방지 키. 저장 버튼을 한 번 누를 때 하나 만들고,
 * 실패해서 같은 내용을 다시 보낼 때는 같은 키를 쓴다
 * (crypto.randomUUID는 http로 연 휴대폰 화면에서 쓸 수 없어서 직접 만든다)
 */
export function createIdempotencyKey() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** 서버에 요청을 보내고, 취소가 아닌 연결 실패를 ApiError로 바꾼다 */
export async function sendRequest(url: string, init: RequestInit) {
  try {
    const response = await fetch(url, init);
    return { response, text: await response.text() };
  } catch (error) {
    if (init.signal?.aborted) throw error;
    throw new ApiError({
      status: 0,
      code: 'NETWORK_ERROR',
      message: '서버에 연결하지 못했어요. 인터넷 연결을 확인해 주세요.',
      retryable: true,
    });
  }
}

/**
 * 백엔드 API 호출
 * 예: apiRequest<Profile>('/me'), apiRequest('/me', { method: 'PATCH', body: { display_name } })
 * path에는 /api/v1을 빼고 적는다 (VITE_API_BASE_URL에 들어 있음)
 */
export async function apiRequest<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const { method = 'GET', body, auth = true, idempotencyKey, signal } = options;
  const url = buildUrl(path, options.query);

  const send = (access: AccessToken | null) => {
    if (
      method !== 'GET' &&
      (path.startsWith('/feed') ||
        path.startsWith('/garment') ||
        path.startsWith('/outfit-folders'))
    )
      clearFirstPages();
    if (options.userId && (typeof access !== 'object' || access?.userId !== options.userId))
      throw new ApiError({ status: 0, code: 'ACCOUNT_CHANGED', message: '계정이 변경되었습니다.' });
    const token = typeof access === 'string' ? access : access?.token;
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey;
    const fetchPage = (requestSignal?: AbortSignal) =>
      sendRequest(url, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: requestSignal,
      });
    if (
      testing &&
      method === 'GET' &&
      access &&
      typeof access !== 'string' &&
      firstPages?.userId === access.userId &&
      !firstPages.signal.aborted &&
      ((path === '/feed' && url === buildUrl(path, { limit: 20 })) ||
        (path === '/garments' && url === buildUrl(path, { limit: 50 })))
    ) {
      return firstPage(firstPages, path, fetchPage, signal);
    }
    return fetchPage(signal);
  };

  if (!auth) return readResponse<T>(await send(null), options.expectedStatus);

  /* 토큰을 가져오다 실패해도 ApiError로 (PR #60 리뷰) */
  let token: AccessToken | null;
  try {
    token = (await authProvider?.getAccessToken()) ?? null;
  } catch (cause) {
    throw new ApiError({
      status: 401,
      code: 'SESSION_ERROR',
      message: '로그인 정보를 확인하지 못했어요. 다시 로그인해 주세요.',
      details: cause,
    });
  }
  if (!token) {
    throw new ApiError({ status: 401, code: 'NO_SESSION', message: '로그인이 필요해요.' });
  }
  signal?.throwIfAborted();

  let result = await send(token);
  /*
   * 토큰이 만료됐으면 새로 받아 한 번만 다시 보낸다.
   * 새로 받지 못하면(null이든 실패든) 서버가 처음 준 401 오류(코드·요청 ID)를 그대로 낸다 (PR #60 리뷰)
   */
  if (result.response.status === 401) {
    const newToken = await refreshToken().catch(() => null);
    signal?.throwIfAborted();
    if (newToken) result = await send(newToken);
  }
  return readResponse<T>(result, options.expectedStatus);
}

/** 여러 요청이 동시에 401을 받아도 토큰은 한 번만 새로 받는다 */
function refreshToken(): Promise<AccessToken | null> {
  if (!refreshing && authProvider) {
    const provider = authProvider;
    /* then 안에서 불러서, 함수가 바로 예외를 던져도 거절된 Promise로 받는다 */
    const current = Promise.resolve()
      .then(() => provider.refreshAccessToken())
      .finally(() => {
        if (refreshing === current) refreshing = null;
      });
    refreshing = current;
  }
  return refreshing ?? Promise.resolve(null);
}

function buildUrl(path: string, query: ApiRequestOptions['query'] = {}) {
  const baseUrl: string | undefined = import.meta.env.VITE_API_BASE_URL;
  if (!baseUrl) {
    throw new ApiError({
      status: 0,
      code: 'NO_BASE_URL',
      message: '.env에 VITE_API_BASE_URL(서버 주소, /api/v1까지)을 넣어 주세요.',
    });
  }
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined) params.set(key, String(value));
  }
  const search = params.toString();
  return `${baseUrl.replace(/\/+$/, '')}${path}${search && `?${search}`}`;
}

type ErrorBody = {
  error?: {
    code?: string;
    message?: string;
    retryable?: boolean;
    request_id?: string;
    details?: unknown;
  };
};

function readResponse<T>(
  { response, text }: { response: Response; text: string },
  expectedStatus?: number,
): T {
  const { status, headers } = response;
  if (response.ok && expectedStatus !== undefined && status !== expectedStatus)
    throw new ApiError({
      status,
      code: 'UNEXPECTED_STATUS',
      message: '서버의 요청 수락을 확인하지 못했어요.',
    });
  /* 204: 본문이 없는 성공 */
  if (status === 204) return undefined as T;

  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    data = undefined;
  }

  if (!response.ok) {
    const error = (data as ErrorBody | null | undefined)?.error;
    throw new ApiError({
      status,
      code: error?.code ?? `HTTP_${status}`,
      message: error?.message ?? '요청을 처리하지 못했어요. 잠시 후 다시 시도해 주세요.',
      retryable: error?.retryable ?? (status === 429 || status >= 500),
      requestId: error?.request_id ?? headers.get('X-Request-Id') ?? undefined,
      retryAfter: Number(headers.get('Retry-After')) || undefined,
      details: error?.details,
    });
  }
  /* 서버 주소가 잘못되면 성공(200)인데 HTML 화면이 온다 */
  if (data === undefined) {
    throw new ApiError({
      status,
      code: 'INVALID_RESPONSE',
      message: '서버 응답을 읽지 못했어요.',
      requestId: headers.get('X-Request-Id') ?? undefined,
    });
  }
  return data as T;
}
