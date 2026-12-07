import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import StyleTag from '@/components/common/StyleTag';
import FolderPicker from '@/components/feed/FolderPicker';
import TodayCodiCarousel from '@/components/home/TodayCodiCarousel';
import WeatherBar from '@/components/home/WeatherBar';
import { PURSUIT_STYLES, type PursuitStyleId } from '@/constants/pursuitStyles';
import { getTodayRecommendations, getTodayWeather } from '@/mocks/home';
import { getPursuitPreferences } from '@/mocks/pursuitPreferences';
import type { CodiRecommendation, TodayWeather } from '@/types/home';
import type { OutfitFolder } from '@/types/stylemixer';
import { toDateKey } from '@/utils/calendarDate';

/**
 * 홈 (Issue #42, Figma HOM-001 641:3301 / 선택 시 649:6251)
 * 공통 틀(AppLayout + MainLayout)이 로고 헤더·NavBar·좌우 여백을 붙여 준다.
 * Figma와 다른 점은 design-notes "홈" 항목 참고 (스타일 pill: 대표+보조만, 체감온도, 스와이프 점 등)
 */
export default function HomePage() {
  const navigate = useNavigate();
  const [weather, setWeather] = useState<TodayWeather | null>(null);
  /* 대표 추구미 + 보조 추구미(1~2개)만 보여 준다. 처음엔 대표가 선택됨 */
  const [preferences] = useState(getPursuitPreferences);
  const styles: PursuitStyleId[] = [preferences.primaryStyle, ...preferences.secondaryStyles];
  const [selectedStyle, setSelectedStyle] = useState<PursuitStyleId>(preferences.primaryStyle);
  /* 스타일별 추천 코디. 한 번 받은 스타일은 다시 받지 않는다 */
  const [recommendations, setRecommendations] = useState<
    Partial<Record<PursuitStyleId, CodiRecommendation[]>>
  >({});

  useEffect(() => {
    let active = true;
    getTodayWeather().then((data) => {
      if (active) setWeather(data);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (recommendations[selectedStyle]) return;
    let active = true;
    getTodayRecommendations(selectedStyle).then((data) => {
      if (active) setRecommendations((current) => ({ ...current, [selectedStyle]: data }));
    });
    return () => {
      active = false;
    };
  }, [selectedStyle, recommendations]);

  /* 오늘 날짜 캘린더 기록으로 (코디 사진을 미리 채움) */
  function handleWearToday(codi: CodiRecommendation) {
    navigate(`/calendar/${toDateKey(new Date())}/edit`, { state: { wearToday: codi } });
  }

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
      <WeatherBar weather={weather} className="mt-[11px]" />

      <p className="mt-[19px] text-body1-ko text-black">오늘은 어떤 스타일로 입을까요?</p>
      {/* 항상 한 줄. 넘치면 옆으로 밀어서 보기 */}
      <div
        role="group"
        aria-label="추천받을 스타일"
        className="mt-[22px] flex gap-[20px] overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {styles.map((style) => (
          <StyleTag
            key={style}
            type="pill"
            state={selectedStyle === style ? 'selected' : 'default'}
            onClick={() => setSelectedStyle(style)}
          >
            {PURSUIT_STYLES[style]}
          </StyleTag>
        ))}
      </div>

      <h2 className="mt-[37px] text-subheading1-ko text-black">오늘의 AI 추천 코디</h2>
      <div className="mt-[8px]">
        <TodayCodiCarousel
          key={selectedStyle}
          recommendations={recommendations[selectedStyle] ?? null}
          onWearToday={handleWearToday}
          onStyleMore={setStyleMoreCodi}
        />
      </div>

      {styleMoreCodi && (
        <FolderPicker onPick={handlePickFolder} onClose={() => setStyleMoreCodi(null)} />
      )}
    </main>
  );
}
