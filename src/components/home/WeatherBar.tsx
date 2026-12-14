import Icon, { type IconName } from '@/components/common/Icon';
import type { TodayWeather, WeatherCondition } from '@/types/home';

const WEATHER_ICONS: Record<WeatherCondition, IconName> = {
  sunny: 'weather-sunny',
  'slightly-sunny': 'weather-slightly-sunny',
  'partly-cloudy': 'weather-partly-cloudy',
  rainy: 'weather-rainy',
  snowy: 'weather-snowy',
  'snowy-rainy': 'weather-snowy-rainy',
  cold: 'weather-cold',
};

export type WeatherBarProps = {
  /** 날씨 데이터. 없으면(불러오는 중) 빈 바만 보인다 */
  weather: TodayWeather | null;
  /** 날씨 대신 보여 줄 안내 두 줄 (예: 지역 선택 필요, 불러오기 실패) */
  notice?: { title: string; caption: string };
  /** 있으면 바 전체를 누를 수 있다 (지역 고르기·다시 시도) */
  onPress?: () => void;
  /** 누를 때 화면 읽기 프로그램에 알려 줄 동작 (예: "지역 바꾸기") */
  pressLabel?: string;
  /** 여백·위치 같은 배치용 클래스만 넘긴다 */
  className?: string;
};

/* Figma Weather Bar(649:6207) 배경 그라데이션 */
const WEATHER_GRADIENT =
  'linear-gradient(90deg, #FFFFFF 2.4%, #CEE3F4 24%, #C5DDF2 39.9%, #9DC7E8 58.2%, #C5DDF2 76%, #ECF4FB 90.9%)';

/**
 * 날씨 바 (Figma 649:6207). 190×60, 테두리 2px gray/10, 모서리 5
 * Figma와 다른 점: 온도 옆에 체감온도를 caption-ko로 추가.
 * 지역 이름은 보여 주지 않는다: 바를 누르면 지역 창에서 고른 지역이 선택 상태로 보인다 (Issue #114, 사용자 결정).
 * 그래서 Figma 190 폭에 가장 긴 문구("눈비가 와요, 우산을 챙기세요"·"날씨를 불러오지 못했어요")까지 다 들어간다
 * 날씨 대신 안내 두 줄(notice), 누를 수 있는 바(onPress) (Issue #83)
 */
export default function WeatherBar({
  weather,
  notice,
  onPress,
  pressLabel,
  className,
}: WeatherBarProps) {
  const classes = [
    'relative flex h-[60px] w-[190px] shrink-0 flex-col justify-between rounded-box border-2 border-gray/10 px-[8px] py-[6px] text-left text-black',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  const content = notice ? (
    <>
      <p className="truncate text-body2-ko">{notice.title}</p>
      <p className="truncate text-caption-ko text-black/60">{notice.caption}</p>
    </>
  ) : (
    weather && (
      <>
        <div className="flex items-center gap-[4px]">
          <Icon name={WEATHER_ICONS[weather.condition]} />
          <span className="text-subheading2-ko">{weather.temperature}°C</span>
          {weather.feelsLike !== undefined && (
            <span className="text-caption-ko">체감 {weather.feelsLike}°C</span>
          )}
        </div>
        <p className="truncate text-caption-ko">{weather.description}</p>
      </>
    )
  );

  return (
    <section aria-label="오늘 날씨" className="flex">
      {onPress ? (
        <button
          type="button"
          onClick={onPress}
          aria-description={pressLabel}
          className={classes}
          style={{ backgroundImage: WEATHER_GRADIENT }}
        >
          {content}
        </button>
      ) : (
        <div className={classes} style={{ backgroundImage: WEATHER_GRADIENT }}>
          {content}
        </div>
      )}
    </section>
  );
}
