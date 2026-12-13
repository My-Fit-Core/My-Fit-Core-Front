import { useContext, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ApiError, createIdempotencyKey } from '@/apis/client';
import StyleTag from '@/components/common/StyleTag';
import FolderPicker from '@/components/feed/FolderPicker';
import RegionSheet from '@/components/home/RegionSheet';
import TodayCodiCarousel from '@/components/home/TodayCodiCarousel';
import WeatherBar from '@/components/home/WeatherBar';
import LoadingNotice from '@/components/stylemixer/LoadingNotice';
import { PURSUIT_STYLES, type PursuitStyleId } from '@/constants/pursuitStyles';
import AestheticsStatus from '@/components/mypage/AestheticsStatus';
import { useAesthetics } from '@/hooks/useAesthetics';
import { MyProfileContext } from '@/hooks/useMyProfile';
import {
  REGIONS,
  getTodayRecommendations,
  getTodayWeather,
  recommendationsFromServer,
  wearRecommendationToday,
  weatherNeedsLocation,
} from '@/mocks/home';
import type { CodiRecommendation, RegionCode, TodayWeather, WeatherLocation } from '@/types/home';
import type { OutfitFolder } from '@/types/stylemixer';
import { toDateKey } from '@/utils/calendarDate';

/** 직접 고른 날씨 지역을 기억하는 브라우저 저장소 이름 (Issue #83) */
const REGION_STORAGE_KEY = 'mapiko.weatherRegion';

/** "오늘입기" 실패 안내를 보여 주는 시간 (피드와 같음) */
const NOTICE_MS = 2500;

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
  const userId = useContext(MyProfileContext)?.account.id;
  /** 추천에 쓰는 위치 = 날씨를 받은 위치 (Issue #108). 모르면 undefined */
  const [location, setLocation] = useState<WeatherLocation>();
  /*
   * 스타일별 추천 코디. 한 번 받은 스타일은 다시 받지 않는다.
   * 키: 서버는 추구미 id(추구미가 없는 사용자는 'main' = 서버가 메인으로), 데모는 스타일 코드
   */
  const [recommendations, setRecommendations] = useState<
    Record<string, CodiRecommendation[] | 'error'>
  >({});
  const recommendationKey = isLoadingAesthetics
    ? undefined
    : recommendationsFromServer
      ? (selectedStyle?.id ?? 'main')
      : recommendationStyle;
  const recommendationEntry = recommendationKey
    ? (recommendations[recommendationKey] ?? null)
    : isLoadingAesthetics
      ? null
      : [];
  /* "오늘입기" 저장 중 / 잠깐 보이는 안내 */
  const [wearing, setWearing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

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
   * 스타일을 바꾸면 받던 요청은 취소하고, 받은 스타일은 다시 받지 않는다
   */
  const canRequestRecommendations = !recommendationsFromServer || Boolean(location && userId);
  useEffect(() => {
    if (!recommendationKey || recommendations[recommendationKey]) return;
    if (!canRequestRecommendations) return;
    const key = recommendationKey;
    const controller = new AbortController();
    getTodayRecommendations({
      aestheticId: key === 'main' ? undefined : key,
      style: recommendationStyle,
      location,
      userId,
      signal: controller.signal,
    })
      .then((data) => {
        if (!controller.signal.aborted) setRecommendations((c) => ({ ...c, [key]: data }));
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
  ]);

  function retryRecommendations() {
    if (!recommendationKey) return;
    const key = recommendationKey;
    setRecommendations((current) => {
      const next = { ...current };
      delete next[key];
      return next;
    });
  }

  /* 실패 안내는 잠깐 보였다가 사라진다 */
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), NOTICE_MS);
    return () => clearTimeout(timer);
  }, [notice]);

  /*
   * 오늘입기 (Issue #108): 로그인 상태면 이 코디를 오늘 기록으로 바로 저장하고 캘린더 오늘 날짜로.
   * 오늘 기록이 이미 있으면(409) 안내만. 데모 모드는 기록 화면으로 가서 코디 사진을 미리 채운다
   */
  async function handleWearToday(codi: CodiRecommendation) {
    const today = toDateKey(new Date());
    const { setId } = codi;
    if (!setId || !userId) {
      navigate(`/calendar/${today}/edit`, { state: { wearToday: codi } });
      return;
    }
    if (wearing) return;
    setWearing(true);
    try {
      await wearRecommendationToday(
        { ...codi, setId },
        { userId, idempotencyKey: createIdempotencyKey() },
      );
      navigate(`/calendar/${today}`);
    } catch (e) {
      setNotice(
        e instanceof ApiError && e.status === 409
          ? '오늘 기록이 이미 있어요'
          : '오늘 기록에 저장하지 못했어요',
      );
    } finally {
      setWearing(false);
    }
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

  return (
    <main className="flex flex-col">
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
        className="mt-[22px] flex gap-[20px] overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {styles.map((style) => (
          <StyleTag
            key={style.id}
            type="pill"
            state={selectedStyle?.id === style.id ? 'selected' : 'default'}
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
          key={selectedStyle?.id}
          recommendations={recommendationEntry === 'error' ? null : recommendationEntry}
          notice={recommendationNotice}
          onWearToday={(codi) => void handleWearToday(codi)}
          onStyleMore={setStyleMoreCodi}
        />
      </div>

      {wearing ? (
        <LoadingNotice message="오늘 기록에 저장하고 있어요" />
      ) : (
        notice && <LoadingNotice message={notice} />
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
