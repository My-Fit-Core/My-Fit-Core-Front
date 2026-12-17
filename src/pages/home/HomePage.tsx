import { motion } from '@/comparison';
import { useContext, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ApiError } from '@/apis/client';
import StyleTag from '@/components/common/StyleTag';
import FolderPicker from '@/components/feed/FolderPicker';
import RegionSheet from '@/components/home/RegionSheet';
import TodayCodiCarousel from '@/components/home/TodayCodiCarousel';
import WeatherBar from '@/components/home/WeatherBar';
import { PURSUIT_STYLES, type PursuitStyleId } from '@/constants/pursuitStyles';
import AestheticsStatus from '@/components/mypage/AestheticsStatus';
import { useAesthetics } from '@/hooks/useAesthetics';
import { prepareFirstPages } from '@/apis/client';
import { MyProfileContext } from '@/hooks/useMyProfile';
import { usePhotoRefresh } from '@/hooks/usePhotoRefresh';
import {
  REGIONS,
  getClosetGaps,
  getTodayRecommendations,
  getTodayWeather,
  renewCodiPhotos,
  recommendationsFromServer,
  weatherNeedsLocation,
} from '@/mocks/home';
import type {
  CodiRecommendation,
  RegionCode,
  TodayRecommendations,
  TodayWeather,
  WeatherLocation,
} from '@/types/home';
import type { OutfitFolder } from '@/types/stylemixer';
import { toDateKey } from '@/utils/calendarDate';

/** 직접 고른 날씨 지역을 기억하는 브라우저 저장소 이름 (Issue #83) */
const REGION_STORAGE_KEY = 'mapiko.weatherRegion';

/** setTimeout이 받을 수 있는 가장 긴 대기 (약 24.8일) */
const MAX_TIMER_DELAY = 2_147_483_647;

/**
 * 받은 추천을 최소 이만큼은 보여 준다. 휴대폰 시계가 서버보다 빠르면 방금 받은 세트도
 * 이미 만료로 보여서 끝없이 다시 받게 되는 것을 막는다
 */
const MIN_RECOMMENDATION_MS = 60_000;

type WeatherState =
  | { status: 'loading' }
  | { status: 'ready'; weather: TodayWeather }
  /** 위치 권한 거절·위치 못 받음·지원 안 되는 위치 → 시·도 고르기 */
  | { status: 'need-region' }
  | { status: 'error' };

function readSavedRegion(): RegionCode | undefined {
  try {
    const saved = localStorage.getItem(REGION_STORAGE_KEY);
    return REGIONS.find((region) => region.code === saved)?.code;
  } catch {
    return undefined;
  }
}

/** 위치 권한 상태. 브라우저가 알려 주지 않으면 'prompt'(물어봐야 앎)로 본다 */
async function getLocationPermission(): Promise<PermissionState> {
  try {
    return (await navigator.permissions.query({ name: 'geolocation' })).state;
  } catch {
    return 'prompt';
  }
}

/** 현재 위치. 권한 거절·시간 초과·지원 안 함이면 실패 */
function getCurrentPosition(): Promise<{ lat: number; lon: number }> {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) {
      reject(new Error('위치를 지원하지 않는 브라우저'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({ lat: coords.latitude, lon: coords.longitude }),
      reject,
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 10 * 60_000 },
    );
  });
}

/**
 * 홈 (Issue #42, Figma HOM-001 641:3301 / 선택 시 649:6251)
 * 공통 틀(AppLayout + MainLayout)이 로고 헤더·NavBar·좌우 여백을 붙여 준다.
 * Figma와 다른 점은 design-notes "홈" 항목 참고 (스타일 pill: 대표+보조만, 체감온도, 스와이프 점 등)
 */
export default function HomePage() {
  const navigate = useNavigate();
  /*
   * 날씨 (Issue #83): 위치 권한이 허용돼 있으면 항상 현재 위치 (지역을 골라 둔 뒤 허용해도 현재 위치로).
   * 허용 안 됨: 골라 둔 지역 → 없으면 권한을 물어보고, 못 받으면 날씨 바를 눌러 지역을 고른다.
   * 현재 위치가 날씨를 못 주는 곳(해외 등)이면 그 뒤로는 고른 지역으로 본다 (PR #85 리뷰)
   * 데모 모드는 위치 없이 예시 값
   */
  const [weatherState, setWeatherState] = useState<WeatherState>({ status: 'loading' });
  const [region, setRegion] = useState<RegionCode | undefined>(readSavedRegion);
  /** 지금 보여 주는 날씨가 고른 지역 기준인지 (그때만 바를 눌러 지역을 바꾼다) */
  const [usingRegion, setUsingRegion] = useState(false);
  const [weatherAttempt, setWeatherAttempt] = useState(0);
  const [regionSheetOpen, setRegionSheetOpen] = useState(false);
  /** 현재 위치로 물었더니 지원하지 않는 위치였음 (위치 권한이 바뀌면 다시 현재 위치로 해 본다) */
  const [positionUnsupported, setPositionUnsupported] = useState(false);
  const { main, secondary, items, error } = useAesthetics();
  const isLoadingAesthetics = !main && items === undefined && !error;
  const styles = main ? [main, ...secondary] : secondary;
  const [pickedId, setPickedId] = useState<string>();
  const selectedStyle = styles.find(({ id }) => id === pickedId) ?? main ?? styles[0];
  const code = selectedStyle?.code;
  const recommendationStyle =
    code && Object.hasOwn(PURSUIT_STYLES, code) ? (code as PursuitStyleId) : undefined;
  const profileContext = useContext(MyProfileContext);
  const account = profileContext?.account;
  const accountSignal = profileContext?.signal;
  const userId = account?.id;
  const [rail, setRail] = useState<{ owner: string; photos: string[] }>();
  useEffect(() => {
    let active = true;
    if (userId && accountSignal)
      prepareFirstPages(
        userId,
        accountSignal,
        motion
          ? (photos) => {
              if (active) setRail({ owner: userId, photos });
            }
          : undefined,
      );
    return () => {
      active = false;
    };
  }, [accountSignal, userId]);
  /* 옷장 빈틈 (AI 빈틈 분석): 홈에 올 때마다 다시 받는다. 옷을 등록하고 돌아오면 바뀐다 */
  const [gaps, setGaps] = useState<string[]>([]);
  useEffect(() => {
    const controller = new AbortController();
    void getClosetGaps(userId, controller.signal).then((list) => {
      if (!controller.signal.aborted) setGaps(list);
    });
    return () => controller.abort();
  }, [userId]);
  /* 추천의 "오늘"과 자정 갱신은 서버 프로필 시간대 기준 (PR #109 리뷰) */
  const timeZone = account?.timezone;
  /** 추천에 쓰는 위치 = 날씨를 받은 위치 (Issue #108). 모르면 undefined */
  const [location, setLocation] = useState<WeatherLocation>();
  /*
   * 스타일별 추천 코디. 받은 스타일은 세트가 만료(expires_at)될 때까지 다시 받지 않는다.
   * 만료되면 아래 효과가 지워서 새로 받는다 (홈을 열어 둔 채여도, PR #109 리뷰)
   * 키: 서버는 추구미 id(추구미가 없는 사용자는 'main' = 서버가 메인으로), 데모는 스타일 코드
   */
  const [recommendations, setRecommendations] = useState<
    Record<string, TodayRecommendations | 'error'>
  >({});
  const recommendationKey = isLoadingAesthetics
    ? undefined
    : recommendationsFromServer
      ? (selectedStyle?.id ?? 'main')
      : recommendationStyle;
  const storedRecommendation = recommendationKey ? recommendations[recommendationKey] : undefined;
  const recommendationEntry = recommendationKey
    ? storedRecommendation === undefined
      ? null
      : storedRecommendation === 'error'
        ? 'error'
        : storedRecommendation.codis
    : isLoadingAesthetics
      ? null
      : [];

  useEffect(() => {
    let active = true;
    async function loadWeather() {
      let location: WeatherLocation | undefined;
      if (weatherNeedsLocation) {
        const permission = await getLocationPermission();
        /*
         * 허용됐거나, 골라 둔 지역이 없으면 현재 위치를 받아 본다 (처음이면 브라우저가 권한을 묻는다).
         * 현재 위치가 지원되지 않는 곳이었으면 골라 둔 지역으로
         */
        if (!positionUnsupported && (permission === 'granted' || !region)) {
          try {
            location = await getCurrentPosition();
          } catch {
            location = region ? { region } : undefined;
          }
        } else {
          location = region ? { region } : undefined;
        }
        if (!active) return;
        if (!location) {
          setLocation(undefined);
          setWeatherState({ status: 'need-region' });
          return;
        }
      }
      const byRegion = Boolean(location && 'region' in location);
      try {
        const weather = await getTodayWeather(location);
        if (!active) return;
        setUsingRegion(byRegion);
        setLocation(location);
        setWeatherState({ status: 'ready', weather });
      } catch (e) {
        if (!active) return;
        setUsingRegion(byRegion);
        /*
         * 날씨를 못 주는 현재 위치(해외 등)면 고른 지역으로 다시 받는다 (이 효과가 다시 돈다).
         * 골라 둔 지역이 없으면 지역을 고르게 한다
         */
        const unsupported = e instanceof ApiError && e.code === 'UNSUPPORTED_LOCATION';
        /* 날씨만 실패한 것이면 추천은 같은 위치로 받는다. 지원 안 되는 위치면 추천도 못 받는다 */
        setLocation(unsupported ? undefined : location);
        if (unsupported && !byRegion) {
          setPositionUnsupported(true);
          if (!region) setWeatherState({ status: 'need-region' });
          return;
        }
        setWeatherState({ status: unsupported ? 'need-region' : 'error' });
      }
    }
    void loadWeather();
    return () => {
      active = false;
    };
  }, [region, weatherAttempt, positionUnsupported]);

  /* 홈을 연 채로 위치 권한을 바꾸면(허용·차단) 날씨를 다시 받는다 */
  useEffect(() => {
    if (!weatherNeedsLocation) return;
    let status: PermissionStatus | undefined;
    let active = true;
    const reload = () => {
      setPositionUnsupported(false);
      setWeatherState({ status: 'loading' });
      setWeatherAttempt((n) => n + 1);
    };
    navigator.permissions
      ?.query({ name: 'geolocation' })
      .then((result) => {
        if (!active) return;
        status = result;
        status.addEventListener('change', reload);
      })
      .catch(() => {});
    return () => {
      active = false;
      status?.removeEventListener('change', reload);
    };
  }, []);

  function handleSelectRegion(code: RegionCode) {
    setRegionSheetOpen(false);
    try {
      localStorage.setItem(REGION_STORAGE_KEY, code);
    } catch {
      /* 저장소를 못 쓰면 이번에만 그 지역으로 본다 */
    }
    if (code === region && weatherState.status === 'ready' && usingRegion) return;
    setWeatherState({ status: 'loading' });
    if (code === region) setWeatherAttempt((n) => n + 1);
    else setRegion(code);
  }

  function retryWeather() {
    setWeatherState({ status: 'loading' });
    setWeatherAttempt((n) => n + 1);
  }

  const openRegionSheet = () => setRegionSheetOpen(true);
  const weatherBar =
    weatherState.status === 'need-region'
      ? {
          notice: { title: '지역을 선택해 주세요', caption: '눌러서 날씨 보기' },
          onPress: openRegionSheet,
          pressLabel: '날씨 지역 고르기',
        }
      : weatherState.status === 'error'
        ? usingRegion
          ? /* 지역 기준으로 보다 실패하면 지역 창을 연다 (같은 지역을 다시 누르면 다시 시도) */
            {
              notice: { title: '날씨를 불러오지 못했어요', caption: '눌러서 지역 다시 고르기' },
              onPress: openRegionSheet,
              pressLabel: '날씨 지역 고르기',
            }
          : {
              notice: { title: '날씨를 불러오지 못했어요', caption: '눌러서 다시 시도' },
              onPress: retryWeather,
              pressLabel: '날씨 다시 불러오기',
            }
        : weatherState.status === 'ready' && usingRegion
          ? { onPress: openRegionSheet, pressLabel: '날씨 지역 바꾸기' }
          : {};

  /*
   * 추천 받기 (Issue #108). 로그인 상태는 위치(날씨와 같은 값)와 계정이 있어야 한다.
   * 스타일을 바꾸면 받던 요청은 취소하고, 받은 스타일은 만료 전까지 다시 받지 않는다
   */
  const canRequestRecommendations = !recommendationsFromServer || Boolean(location && userId);
  useEffect(() => {
    if (!recommendationKey) return;
    const entry = recommendations[recommendationKey];
    /* 칩을 다시 눌렀을 때 만료된 세트면 새로 받는다 (PR #109 리뷰) */
    if (entry && (entry === 'error' || entry.expiresAt > Date.now())) return;
    if (!canRequestRecommendations) return;
    const key = recommendationKey;
    const controller = new AbortController();
    getTodayRecommendations({
      aestheticId: key === 'main' ? undefined : key,
      style: recommendationStyle,
      location,
      userId,
      timeZone,
      signal: controller.signal,
    })
      .then((data) => {
        if (controller.signal.aborted) return;
        /*
         * 최소 유지 시간은 서버 만료 시각에만 적용하고, 자정 제한은 그 뒤에 건다.
         * 그래야 23:59:40에 받은 추천도 자정에 바로 새로 받는다 (PR #109 리뷰)
         */
        const expiresAt = Math.min(
          Math.max(data.expiresAt, Date.now() + MIN_RECOMMENDATION_MS),
          data.dayEndsAt,
        );
        setRecommendations((c) => ({ ...c, [key]: { ...data, expiresAt } }));
      })
      .catch(() => {
        if (!controller.signal.aborted) setRecommendations((c) => ({ ...c, [key]: 'error' }));
      });
    return () => controller.abort();
  }, [
    recommendationKey,
    recommendations,
    canRequestRecommendations,
    recommendationStyle,
    location,
    userId,
    timeZone,
  ]);

  /*
   * 받은 추천이 만료되면(만료 시각 또는 사용자 시간대 자정) 지운다 → 보고 있는 스타일은 위 효과가 바로 새로 받고,
   * 다른 스타일은 그 칩을 다시 누를 때 새로 받는다 (홈을 열어 둔 채여도, PR #109 리뷰)
   */
  useEffect(() => {
    const expiries = Object.values(recommendations).flatMap((entry) =>
      entry !== 'error' && Number.isFinite(entry.expiresAt) ? [entry.expiresAt] : [],
    );
    if (expiries.length === 0) return;
    const delay = Math.min(MAX_TIMER_DELAY, Math.max(0, Math.min(...expiries) - Date.now()));
    const timer = setTimeout(() => {
      const now = Date.now();
      setRecommendations((current) => {
        const next = { ...current };
        for (const [key, entry] of Object.entries(current)) {
          if (entry !== 'error' && entry.expiresAt <= now) delete next[key];
        }
        return next;
      });
    }, delay);
    return () => clearTimeout(timer);
  }, [recommendations]);

  function forgetRecommendations(key: string) {
    setRecommendations((current) => {
      const next = { ...current };
      delete next[key];
      return next;
    });
  }

  function retryRecommendations() {
    if (recommendationKey) forgetRecommendations(recommendationKey);
  }

  /*
   * 오늘입기 (Issue #116): 바로 저장하지 않고 기록 추가 화면으로 간다. 코디 사진이 채워져 있고
   * 거기서 "저장"을 눌러야 기록이 생긴다. 날짜는 추천 세트의 날짜(target_date), 데모 모드는 오늘
   */
  function handleWearToday(codi: CodiRecommendation) {
    navigate(`/calendar/${codi.targetDate ?? toDateKey(new Date())}/edit`, {
      state: { wearToday: codi },
    });
  }

  /* 추천 대신 큰 카드에 띄우는 안내 */
  const recommendationNotice =
    recommendationsFromServer && !location && weatherState.status === 'need-region'
      ? {
          title: '지역을 고르면 코디를 추천해 드려요',
          caption: '눌러서 지역 고르기',
          onPress: openRegionSheet,
        }
      : recommendationEntry === 'error'
        ? {
            title: '추천을 불러오지 못했어요',
            caption: '눌러서 다시 시도',
            onPress: retryRecommendations,
          }
        : undefined;

  /*
   * 나만의 스타일로 추가 스타일링: 폴더 고르기 → 스타일믹서 "코디에 사용할 옷" (추천 코디의 옷을 미리 선택)
   * 소셜 따라입기(못 찾음 → 네)와 같은 순서
   */
  const [styleMoreCodi, setStyleMoreCodi] = useState<CodiRecommendation | null>(null);

  function handlePickFolder(folder: OutfitFolder) {
    const preselectedIds = styleMoreCodi?.items.map((item) => item.id) ?? [];
    setStyleMoreCodi(null);
    navigate(`/stylemixer/folders/${folder.id}/pick`, {
      state: { preselectedIds, from: 'home' },
    });
  }

  /*
   * 옷 사진 주소가 만료돼 깨졌으면 그 코디의 옷 사진만 새로 받는다. 추천은 그대로다 (Issue #110).
   * 추천 목록과 따로 둔다: 목록을 바꾸면 다른 스타일의 추천을 받던 요청이 취소되고 다시 나간다
   */
  const [renewedCodis, setRenewedCodis] = useState<Record<string, CodiRecommendation>>({});
  const refreshPhotos = usePhotoRefresh();
  const shownCodis =
    recommendationEntry === 'error'
      ? null
      : (recommendationEntry?.map((codi) => renewedCodis[codi.id] ?? codi) ?? null);

  function handlePhotoError(codi: CodiRecommendation) {
    if (!userId) return;
    refreshPhotos(codi.id, codi.photosExpireAt, async (signal) => {
      const renewed = await renewCodiPhotos(codi, userId, signal);
      if (!signal.aborted) setRenewedCodis((current) => ({ ...current, [codi.id]: renewed }));
    });
  }

  /*
   * 안내가 겹치지 않게 하나만 보여 준다 (추천 카드 안내와 옷장 빈틈).
   * 추천 0개: 큰 카드 안내만 / 1~2개: 옷장 빈틈만, 빈틈을 못 받았으면 카드 아래 한 줄
   */
  const hasNoCodi = !recommendationNotice && shownCodis?.length === 0;
  const showGaps = gaps.length > 0 && !hasNoCodi;

  /* 옷 등록 화면은 fromCloset이면 끝났을 때 들어온 화면(여기서는 홈)으로 돌아온다 */
  const openGarmentAdd = () => navigate('/closet/add', { state: { fromCloset: true } });

  return (
    <main className={motion ? 'motion-home flex flex-col' : 'flex flex-col'}>
      <h1 className="sr-only">홈</h1>
      <WeatherBar
        weather={weatherState.status === 'ready' ? weatherState.weather : null}
        {...weatherBar}
        className="mt-[11px]"
      />

      <p className="mt-[19px] text-body1-ko text-black">오늘은 어떤 스타일로 입을까요?</p>
      {/* 항상 한 줄. 넘치면 옆으로 밀어서 보기 */}
      <div
        role="group"
        aria-label="추천받을 스타일"
        /* 칩 위아래 8px씩 누르는 영역을 넓혀 44px로 (QA 홈 5). 가로 스크롤이 잘라내지 않게 같은 만큼 안쪽 여백 */
        className="mt-[14px] -mb-[8px] flex gap-[20px] overflow-x-auto py-[8px] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {styles.map((style) => (
          <StyleTag
            key={style.id}
            type="pill"
            state={selectedStyle?.id === style.id ? 'selected' : 'default'}
            className="relative before:absolute before:-inset-y-[8px] before:inset-x-0 before:content-['']"
            onClick={() => setPickedId(style.id)}
          >
            {style.display_name}
          </StyleTag>
        ))}
      </div>
      <AestheticsStatus />

      <h2 className="mt-[37px] text-subheading1-ko text-black">오늘의 AI 추천 코디</h2>
      <div className="mt-[8px]">
        <TodayCodiCarousel
          railPhotos={motion && rail && rail.owner === userId ? rail.photos : undefined}
          key={selectedStyle?.id}
          recommendations={shownCodis}
          onPhotoError={handlePhotoError}
          notice={recommendationNotice}
          missingCategories={
            storedRecommendation && storedRecommendation !== 'error'
              ? storedRecommendation.missingCategories
              : undefined
          }
          fewerThanRequested={
            !showGaps && storedRecommendation && storedRecommendation !== 'error'
              ? storedRecommendation.fewerThanRequested
              : undefined
          }
          onAddClothes={openGarmentAdd}
          onWearToday={handleWearToday}
          onStyleMore={setStyleMoreCodi}
        />
      </div>

      {/* 옷장 빈틈: 무엇이 없어서 추천이 막히는지 (최대 2줄). 누르면 옷 등록. 아래 여백 = 하단 바(바닥에서 95)가 공통 여백(90)보다 높아 가리지 않게 */}
      {showGaps && (
        <button
          type="button"
          onClick={openGarmentAdd}
          className={
            motion
              ? 'mt-1 mb-3 w-full rounded-codi bg-gray/10 px-3 py-2 text-left'
              : 'mt-[12px] mb-[16px] w-full rounded-codi bg-gray/10 px-[16px] py-[12px] text-left'
          }
        >
          <span className="block text-caption-ko text-black/60">옷장 빈틈 · 눌러서 옷 등록</span>
          {gaps.slice(0, 2).map((message) => (
            <span key={message} className="mt-[4px] block text-caption-ko text-black">
              {message}
            </span>
          ))}
        </button>
      )}

      {regionSheetOpen && (
        <RegionSheet
          selected={region}
          onSelect={handleSelectRegion}
          onClose={() => setRegionSheetOpen(false)}
        />
      )}

      {styleMoreCodi && (
        <FolderPicker onPick={handlePickFolder} onClose={() => setStyleMoreCodi(null)} />
      )}
    </main>
  );
}
