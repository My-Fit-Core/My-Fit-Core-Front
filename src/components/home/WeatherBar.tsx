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
  /** 여백·위치 같은 배치용 클래스만 넘긴다 */
  className?: string;
};

/* Figma Weather Bar(649:6207) 배경 그라데이션 */
const WEATHER_GRADIENT =
  'linear-gradient(90deg, #FFFFFF 2.4%, #CEE3F4 24%, #C5DDF2 39.9%, #9DC7E8 58.2%, #C5DDF2 76%, #ECF4FB 90.9%)';

/**
 * 날씨 바 (Figma 649:6207). 190×60, 테두리 2px gray/10, 모서리 5
 * Figma와 다른 점: 온도 옆에 체감온도를 caption-ko로 추가
 */
export default function WeatherBar({ weather, className }: WeatherBarProps) {
  const classes = [
    'relative flex h-[60px] w-[190px] shrink-0 flex-col justify-between rounded-box border-2 border-gray/10 px-[8px] py-[6px] text-black',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <section
      aria-label="오늘 날씨"
      className={classes}
      style={{ backgroundImage: WEATHER_GRADIENT }}
    >
      {weather && (
        <>
          <div className="flex items-center gap-[4px]">
            <Icon name={WEATHER_ICONS[weather.condition]} />
            <span className="text-subheading2-ko">{weather.temperature}°C</span>
            <span className="text-caption-ko">체감 {weather.feelsLike}°C</span>
          </div>
          <p className="truncate text-caption-ko">{weather.description}</p>
        </>
      )}
    </section>
  );
}
