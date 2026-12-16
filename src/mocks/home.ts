import sampleCodi1 from '@/assets/images/samples/outfit-01.jpg';
import sampleCodi2 from '@/assets/images/samples/outfit-02.jpg';
import sampleCodi3 from '@/assets/images/samples/outfit-03.jpg';
import sampleCodi4 from '@/assets/images/samples/outfit-04.jpg';
import sampleCodi5 from '@/assets/images/samples/outfit-05.jpg';
import sampleCodi6 from '@/assets/images/samples/outfit-06.jpg';
import sampleCodi7 from '@/assets/images/samples/outfit-07.jpg';
import sampleCodi8 from '@/assets/images/samples/outfit-08.jpg';
import { ApiError, apiRequest, createIdempotencyKey } from '@/apis/client';
import { getGarment, toClothingDisplayItem } from '@/apis/closet';
import type { Ootd } from '@/apis/ootd';
import { PURSUIT_STYLES, type PursuitStyleId } from '@/constants/pursuitStyles';
import { CLOCK_MARGIN_MS } from '@/hooks/usePhotoRefresh';
import { getClosetItems } from '@/mocks/closetItems';
import { auth } from '@/services/auth';
import type { WearRecommendation } from '@/types/calendar';
import type { ClothingDisplayItem } from '@/types/clothing';
import type {
  CodiRecommendation,
  RegionCode,
  TodayRecommendations,
  TodayWeather,
  WeatherLocation,
} from '@/types/home';
import { toDateKey } from '@/utils/calendarDate';

/*
 * 홈 화면 데이터 (UI 개발 전용 Mock)
 * 날씨와 추천 코디는 백엔드에서 받는다. API가 생기면 아래 함수 안쪽만 실제 서버 호출로 바꾼다.
 * 날씨는 연결됨 (Issue #83): 로그인 상태면 서버, 데모 모드(Supabase 값 없음)면 예시 값.
 * 추천 코디도 연결됨 (Issue #108): 로그인 상태면 서버 추천, 데모 모드면 예시 코디.
 */

const MOCK_DELAY_MS = 400;

/* 추천 코디 예시 사진. 스타일마다 다른 3장이 보이게 돌려 쓴다 (PR #58 리뷰: 오늘입기 사진 채움 확인용) */
const SAMPLE_CODI_IMAGES = [
  sampleCodi1,
  sampleCodi2,
  sampleCodi3,
  sampleCodi4,
  sampleCodi5,
  sampleCodi6,
  sampleCodi7,
  sampleCodi8,
];

function delay<T>(value: T): Promise<T> {
  return new Promise((resolve) => setTimeout(() => resolve(value), MOCK_DELAY_MS));
}

/** 시·도 17개 (명세 RegionCode 순서). 지역 고르기 창과 날씨 바 지역 이름에 쓴다 */
export const REGIONS: { code: RegionCode; name: string }[] = [
  { code: 'seoul', name: '서울' },
  { code: 'busan', name: '부산' },
  { code: 'daegu', name: '대구' },
  { code: 'incheon', name: '인천' },
  { code: 'gwangju', name: '광주' },
  { code: 'daejeon', name: '대전' },
  { code: 'ulsan', name: '울산' },
  { code: 'sejong', name: '세종' },
  { code: 'gyeonggi', name: '경기' },
  { code: 'gangwon', name: '강원' },
  { code: 'chungbuk', name: '충북' },
  { code: 'chungnam', name: '충남' },
  { code: 'jeonbuk', name: '전북' },
  { code: 'jeonnam', name: '전남' },
  { code: 'gyeongbuk', name: '경북' },
  { code: 'gyeongnam', name: '경남' },
  { code: 'jeju', name: '제주' },
];

/** 로그인 상태(서버 날씨)에서만 위치가 필요하다. 데모 모드는 예시 값이라 위치를 묻지 않는다 */
export const weatherNeedsLocation = Boolean(auth);

/** 명세 WeatherSnapshot 중 화면에 쓰는 값 */
type WeatherSnapshot = {
  temperature_c: number;
  feels_like_c?: number | null;
  precipitation_probability?: number | null;
  precipitation_type: 'none' | 'rain' | 'snow' | 'mixed' | 'unknown';
  /** 하늘 상태 (#86 3번, 백엔드 배포). null = 정보 없음 */
  sky?: 'clear' | 'partly_cloudy' | 'cloudy' | null;
};

/** 하늘 상태 → 아이콘 (Issue #123, 사용자 결정). 공통 아이콘에 "구름만" 그림이 없어 흐림은 partly-cloudy */
const SKY_CONDITIONS = {
  clear: 'sunny',
  partly_cloudy: 'slightly-sunny',
  cloudy: 'partly-cloudy',
} as const;

/*
 * 아이콘: 비·눈·눈비 → 영하(얼음 아이콘) → 하늘 상태 sky (Issue #83·#123, 사용자 결정). sky가 없으면 맑음
 * 문구는 강수·기온으로 정하고, 그 밖의 날 중 흐림만 따로 (Issue #123, 사용자 결정)
 */
function toTodayWeather(snapshot: WeatherSnapshot, regionName?: string): TodayWeather {
  const temperature = Math.round(snapshot.temperature_c);
  const feelsLike = snapshot.feels_like_c == null ? undefined : Math.round(snapshot.feels_like_c);
  const feels = feelsLike ?? temperature;
  const type = snapshot.precipitation_type;
  const probability = snapshot.precipitation_probability ?? 0;

  const condition =
    type === 'rain'
      ? 'rainy'
      : type === 'snow'
        ? 'snowy'
        : type === 'mixed'
          ? 'snowy-rainy'
          : temperature <= 0
            ? 'cold'
            : snapshot.sky
              ? SKY_CONDITIONS[snapshot.sky]
              : 'sunny';

  const description =
    type === 'rain'
      ? '비가 와요, 우산을 챙기세요'
      : type === 'snow'
        ? '눈이 와요, 길이 미끄러워요'
        : type === 'mixed'
          ? '눈비가 와요, 우산을 챙기세요'
          : probability >= 60
            ? '비 소식이 있어요'
            : temperature <= 0
              ? '날씨가 영하로 떨어집니다'
              : feels <= 5
                ? '쌀쌀해요, 따뜻하게 입으세요'
                : temperature >= 28
                  ? '더워요, 가볍게 입으세요'
                  : snapshot.sky === 'cloudy'
                    ? '흐리지만 좋은 날씨예요'
                    : '외출하기 좋은 날씨예요';

  return { condition, temperature, feelsLike, description, regionName };
}

/**
 * 오늘 날씨 GET /weather/current
 * 로그인 상태: 현재 위치(lat·lon) 또는 고른 시·도(region_code) 중 하나로 서버에서 받는다.
 * 좌표는 소수 둘째 자리(약 1km)까지만 보낸다 (서버도 5km 격자로 줄여 저장)
 * 데모 모드: Figma 예시 값
 */
export async function getTodayWeather(location?: WeatherLocation): Promise<TodayWeather> {
  if (auth && location) {
    if ('region' in location) {
      const snapshot = await apiRequest<WeatherSnapshot>('/weather/current', {
        query: { region_code: location.region },
      });
      const name = REGIONS.find((region) => region.code === location.region)?.name;
      return toTodayWeather(snapshot, name);
    }
    const snapshot = await apiRequest<WeatherSnapshot>('/weather/current', {
      query: { lat: location.lat.toFixed(2), lon: location.lon.toFixed(2) },
    });
    return toTodayWeather(snapshot);
  }
  return delay({
    condition: 'cold',
    temperature: 5,
    feelsLike: 2,
    description: '날씨가 영하로 떨어집니다',
  });
}

/** 로그인 상태면 추천을 서버에서 받는다 (Issue #108). 데모 모드는 예시 코디 */
export const recommendationsFromServer = Boolean(auth);

/** 명세 RecommendationSet 중 화면에 쓰는 값 */
type RecommendationSet = {
  id: string;
  status: 'ready' | 'insufficient_wardrobe';
  outfits: { id: string; garment_ids: string[] }[];
  missing_categories?: string[];
  /** requested_count_not_reached = 요청한 3개보다 적게 만들어짐 */
  shortfall_reasons?: string[];
  /** 추천을 만든 엔진. AI 하루 추천은 ai-server-daily-*, 예비 추천은 …:ai-fallback */
  engine_version?: string;
  expires_at: string;
  target_date: string;
};

/**
 * 받은 옷 정보 (사진 주소가 만료되기 전까지 다시 받지 않는다).
 * null = 옷장에서 삭제된 옷 (404)
 */
const garmentCache = new Map<string, { item: ClothingDisplayItem | null; expires: number }>();

/**
 * 추천에 쓰인 옷 하나 (GET /garments/{id}). 콜라주가 종류별 자리를 정하려면 분류가 필요하다.
 * 삭제된 옷(404)은 null → 콜라주에 "삭제된 옷" 상자. 그 밖의 실패는 추천 전체를 다시 시도하게 한다
 */
async function getRecommendedGarment(id: string, userId: string, signal: AbortSignal) {
  const cached = garmentCache.get(id);
  if (cached && cached.expires > Date.now() + CLOCK_MARGIN_MS) return cached.item;
  try {
    const garment = await getGarment(id, { userId, signal });
    const item = toClothingDisplayItem({
      id: garment.id,
      ...garment.attributes,
      image: garment.image,
    });
    const expires = garment.image ? Date.parse(garment.image.expires_at) : Infinity;
    garmentCache.set(id, { item, expires: Number.isFinite(expires) ? expires : Infinity });
    return item;
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) {
      garmentCache.set(id, { item: null, expires: Infinity });
      return null;
    }
    throw e;
  }
}

/** 시간대 기준 지금의 날짜·시각 조각. 시간대가 잘못됐으면 기기 시간대로 (PR #109 리뷰) */
function zonedParts(timeZone: string | undefined, now: Date) {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(now);
    const get = (type: Intl.DateTimeFormatPartTypes) =>
      parts.find((part) => part.type === type)?.value ?? '00';
    return {
      date: `${get('year')}-${get('month')}-${get('day')}`,
      seconds: Number(get('hour')) * 3600 + Number(get('minute')) * 60 + Number(get('second')),
    };
  } catch {
    return {
      date: toDateKey(now),
      seconds: now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds(),
    };
  }
}

/** 서버 사용자 시간대 기준 오늘 (YYYY-MM-DD) */
export function zonedToday(timeZone: string | undefined, now = new Date()) {
  return zonedParts(timeZone, now).date;
}

/**
 * 서버 사용자 시간대 기준 다음 자정의 시각(ms). 추천은 이때 새로 받는다.
 * 서머타임이 바뀌는 날은 하루가 23·25시간이라, 24시간으로 어림한 뒤
 * 그 시각의 실제 날짜·시각을 보고 날짜가 바뀐 첫 순간으로 맞춘다 (PR #109 리뷰)
 */
export function nextZonedMidnight(timeZone: string | undefined, now = new Date()) {
  const { date: today, seconds } = zonedParts(timeZone, now);
  const estimate = now.getTime() - now.getMilliseconds() + (86_400 - seconds) * 1000;
  let at = estimate;
  for (let i = 0; i < 3; i += 1) {
    const parts = zonedParts(timeZone, new Date(at));
    if (parts.date === today) at += (86_400 - parts.seconds) * 1000;
    else if (parts.seconds > 0) at -= parts.seconds * 1000;
    else return at;
  }
  /* 자정이 없는 날(00시를 건너뛰는 시간대) 등: 날짜가 바뀐 뒤라면 그 시각, 아니면 어림값 */
  return zonedParts(timeZone, new Date(at)).date !== today ? at : estimate;
}

/**
 * 같은 날·같은 추구미 추천을 다시 보여 주려고 기억해 두는 추천 세트 id (Issue #108 협의)
 * 날짜는 서버 사용자 시간대 기준 (PR #109 리뷰)
 */
const RECOMMENDATION_PREFIX = 'mapiko.recommendation.';
function recommendationStorageKey(userId: string, aestheticId: string | undefined, today: string) {
  return `${RECOMMENDATION_PREFIX}${userId}.${today}.${aestheticId ?? 'main'}`;
}

function readStorage(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* 저장소를 못 쓰면 다음에 새로 추천받는다 */
  }
}

/** 날씨와 같은 위치를 명세 Location 모양으로 (좌표는 소수 둘째 자리까지) */
function toLocationBody(location: WeatherLocation) {
  return 'region' in location
    ? { region_code: location.region }
    : { lat: Number(location.lat.toFixed(2)), lon: Number(location.lon.toFixed(2)) };
}

/** 오늘 받아 둔 추천 세트. 없거나 만료됐거나 날짜가 지났으면 undefined */
async function getSavedRecommendation(
  key: string,
  userId: string,
  today: string,
  signal: AbortSignal,
) {
  const savedId = readStorage(key);
  if (!savedId) return undefined;
  try {
    const set = await apiRequest<RecommendationSet>(
      `/recommendations/${encodeURIComponent(savedId)}`,
      { userId, signal },
    );
    /*
     * 서버 사용자 시간대 기준 오늘의 세트이고 아직 만료 전일 때만 다시 쓴다.
     * expires_at은 만든 시각 + 24시간이라 자정이 지나도 남아 있을 수 있다 (PR #109 리뷰)
     */
    /*
     * AI 하루 추천으로 만든 세트만 다시 쓴다. 예비 추천(AI 실패·시간 초과)은 추구미마다 거의 같은 코디라
     * 하루 종일 붙잡지 않고 다음에 다시 받는다 (12/16 사용자)
     * ponytail: AI가 계속 실패하는 날엔 홈에 올 때마다 다시 기다린다(최대 10초). 실패 횟수 제한은 필요할 때
     */
    const fromAi = set.engine_version?.startsWith('ai-server-daily') ?? false;
    return set.target_date === today && Date.parse(set.expires_at) > Date.now() && fromAi
      ? set
      : undefined;
  } catch (e) {
    /* 찾을 수 없으면(지워졌거나 다른 계정) 새로 받는다. 그 밖의 실패는 다시 시도 안내 */
    if (e instanceof ApiError && (e.status === 404 || e.status === 403)) return undefined;
    throw e;
  }
}

/** 추천 코디 하나의 옷 정보·사진. 사진 주소가 만료된 옷만 서버에서 다시 받는다 */
async function loadCodiGarments(garmentIds: string[], userId: string, signal: AbortSignal) {
  const found = await Promise.all(
    garmentIds.map((garmentId) => getRecommendedGarment(garmentId, userId, signal)),
  );
  const garments = found.filter((item) => item !== null);
  const expiry = Math.min(...garments.map(({ id }) => garmentCache.get(id)?.expires ?? Infinity));
  return {
    items: garments.map((item) => ({
      id: item.id,
      imageUrl: item.imageUrl ?? undefined,
      name: item.name,
    })),
    garments,
    missingCount: found.length - garments.length,
    photosExpireAt: Number.isFinite(expiry) ? new Date(expiry).toISOString() : undefined,
  };
}

/** 사진 주소가 만료된 추천 코디의 옷 사진을 새로 받는다. 추천은 그대로다 (Issue #110) */
export async function renewCodiPhotos(
  codi: CodiRecommendation,
  userId: string,
  signal: AbortSignal,
): Promise<CodiRecommendation> {
  if (!codi.garments) return codi;
  const ids = codi.garments.map(({ id }) => id);
  const fresh = await loadCodiGarments(ids, userId, signal);
  return { ...codi, ...fresh, missingCount: (codi.missingCount ?? 0) + fresh.missingCount };
}

/**
 * 오늘의 추천 코디 (Issue #108)
 * 로그인 상태: 같은 날·같은 추구미로 받아 둔 추천이 있으면 GET으로 다시 보여 주고, 없으면 POST로 새로 받는다.
 * 응답에는 옷 ID만 있어서 옷 사진은 옷마다 GET /garments/{id}로 받는다.
 * 옷이 2벌 미만(insufficient_wardrobe)이면 빈 배열 → 화면은 옷 등록 안내.
 * 세트의 expires_at과 사용자 시간대의 다음 자정을 함께 돌려준다:
 * 화면은 둘 중 빠른 시각이 지나면 새로 받는다 (PR #109 리뷰)
 */
export async function getTodayRecommendations(options: {
  /** 고른 추구미 Chip. 없으면 서버가 메인 추구미로 추천 */
  aestheticId?: string;
  /** 데모 예시용 스타일 코드 */
  style?: PursuitStyleId;
  location?: WeatherLocation;
  userId?: string;
  /** 서버 프로필의 사용자 시간대. 없으면 기기 시간대 */
  timeZone?: string;
  signal: AbortSignal;
}): Promise<TodayRecommendations> {
  const { aestheticId, location, userId, timeZone, signal } = options;
  if (!recommendationsFromServer) {
    return {
      codis: await getMockRecommendations(options.style),
      expiresAt: Infinity,
      dayEndsAt: Infinity,
    };
  }
  if (!location || !userId) throw new Error('추천에 필요한 위치나 계정이 없어요');

  const today = zonedToday(timeZone);
  const key = recommendationStorageKey(userId, aestheticId, today);
  let set = await getSavedRecommendation(key, userId, today, signal);
  if (!set) {
    set = await apiRequest<RecommendationSet>('/recommendations', {
      method: 'POST',
      body: {
        location: toLocationBody(location),
        aesthetic_id: aestheticId,
        requested_count: 3,
      },
      idempotencyKey: createIdempotencyKey(),
      userId,
      signal,
    });
    writeStorage(key, set.id);
  }
  const parsedExpiry = Date.parse(set.expires_at);
  const expiresAt = Number.isFinite(parsedExpiry) ? parsedExpiry : Infinity;
  const dayEndsAt = nextZonedMidnight(timeZone);
  if (set.status !== 'ready') {
    return { codis: [], expiresAt, dayEndsAt, missingCategories: set.missing_categories ?? [] };
  }

  const { id: setId, target_date: targetDate } = set;
  const codis = await Promise.all(
    set.outfits.map(async (outfit) => ({
      id: outfit.id,
      setId,
      targetDate,
      ...(await loadCodiGarments(outfit.garment_ids, userId, signal)),
    })),
  );
  return {
    codis,
    expiresAt,
    dayEndsAt,
    missingCategories: set.missing_categories ?? [],
    fewerThanRequested: set.shortfall_reasons?.includes('requested_count_not_reached') ?? false,
  };
}

/** 옷장 빈틈이 비어 있을 때 다시 묻기 전에 기다리는 시간 */
const GAPS_RETRY_DELAY_MS = 3000;

/**
 * 옷장 빈틈 (GET /closet/gaps, AI 빈틈 분석). 무엇이 없어서 추천이 막히는지 한국어 문장으로 받는다.
 * 보조 안내라서 실패하면 빈 배열(안내를 숨긴다). 데모는 예시 한 줄.
 * 서버는 AI가 늦거나 실패해도 빈 목록을 주어 "빈틈 없음"과 구분할 수 없다. 그래서 비어 있으면 한 번만 다시 묻는다
 */
export async function getClosetGaps(userId: string | undefined, signal: AbortSignal) {
  if (!recommendationsFromServer) return ['하의를 한 벌 더 등록하면 코디가 2개에서 4개로 늘어요'];
  if (!userId) return [];
  for (let attempt = 0; attempt < 2; attempt += 1) {
    if (attempt > 0) await new Promise((resolve) => setTimeout(resolve, GAPS_RETRY_DELAY_MS));
    if (signal.aborted) return [];
    try {
      const { gaps } = await apiRequest<{ gaps: { message: string }[] }>('/closet/gaps', {
        userId,
        signal,
      });
      if (gaps.length > 0) return gaps.map((gap) => gap.message);
    } catch {
      /* 실패도 빈 목록과 같이 한 번만 다시 묻는다 */
    }
  }
  return [];
}

/**
 * "오늘입기": 추천 코디를 착장 기록으로 저장 (POST /recommendations/{id}/accept, Issue #108).
 * 기록 화면에서 "저장"을 누를 때 부른다 (Issue #116).
 * 저장 날짜(worn_on)는 세트의 target_date여야 한다 (명세, PR #109 리뷰).
 * 같은 날 다른 코디도 기록할 수 있고 같은 코디를 다시 저장하면 기존 기록을 돌려준다.
 * 409 = 추천이 만료됐거나 추천에 쓴 옷이 삭제됨 등 → 화면은 홈에서 다시 고르게 안내한다
 */
export function acceptRecommendation(
  wear: WearRecommendation,
  wornOn: string,
  idempotencyKey: string,
) {
  return apiRequest<Ootd>(`/recommendations/${encodeURIComponent(wear.setId)}/accept`, {
    method: 'POST',
    body: { outfit_id: wear.outfitId, worn_on: wornOn },
    userId: wear.userId,
    idempotencyKey,
  });
}

/** 못 쓰게 된 추천 세트를 잊는다. 홈에 돌아가면 새로 추천받는다 (PR #109 리뷰의 409 처리, Issue #116) */
export function forgetRecommendationSet(setId: string) {
  try {
    Object.keys(localStorage)
      .filter((key) => key.startsWith(RECOMMENDATION_PREFIX) && localStorage.getItem(key) === setId)
      .forEach((key) => localStorage.removeItem(key));
  } catch {
    /* 저장소를 못 쓰면 기억해 둔 추천도 없다 */
  }
}

/** 오늘입기 콜라주에 쓸 옷 정보. 사진 주소가 만료됐으면 새로 받는다. 삭제된 옷은 뺀다 (Issue #116) */
export async function getOutfitGarments(ids: string[], userId: string, signal: AbortSignal) {
  const found = await Promise.all(ids.map((id) => getRecommendedGarment(id, userId, signal)));
  return found.filter((item) => item !== null);
}

/**
 * 데모 모드 예시: 스타일별 추천 코디 3개
 * 코디에 쓰인 옷은 내 옷장 옷(옷장 화면과 같은 Mock)에서 3개씩 돌려 고른다.
 * "추가 스타일링"에서 이 옷들을 미리 선택해 두므로 실제 옷장 옷 ID여야 한다
 */
function getMockRecommendations(style: PursuitStyleId | undefined): Promise<CodiRecommendation[]> {
  if (!style) return Promise.resolve([]);
  const offset = Object.keys(PURSUIT_STYLES).indexOf(style) * 3;
  const closet = getClosetItems();
  return delay(
    Array.from({ length: 3 }, (_, i) => ({
      id: `${style}-codi-${i + 1}`,
      imageUrl: SAMPLE_CODI_IMAGES[(offset + i) % SAMPLE_CODI_IMAGES.length],
      items: Array.from({ length: Math.min(3, closet.length) }, (_, j) => {
        const item = closet[(offset + i + j) % closet.length];
        return { id: item.id, imageUrl: item.imageUrl ?? undefined, name: item.name };
      }),
    })),
  );
}
