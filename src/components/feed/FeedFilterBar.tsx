import type { ReactNode } from 'react';
import Icon from '@/components/common/Icon';
import WeatherChip from '@/components/common/WeatherChip';
import { PURSUIT_STYLES, type PursuitStyleId } from '@/constants/pursuitStyles';
import { WEATHER_TAGS, type WeatherTagId } from '@/constants/weatherTags';
import type { FeedFilter } from '@/types/feed';

export type FeedFilterBarProps = {
  value: FeedFilter;
  onChange: (value: FeedFilter) => void;
};

/* 추구미 줄 순서 (앞 4개는 Figma 순서, 새로 생긴 3개는 뒤에. 넘치면 옆으로 밀어서 보기) */
const STYLE_ORDER: PursuitStyleId[] = [
  'casual',
  'minimal',
  'feminine',
  'y2k_vintage',
  'street',
  'office_classic',
  'bohemian',
];

function toggle<T>(list: T[], value: T): T[] {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
}

function FilterRow({
  icon,
  resetLabel,
  onReset,
  label,
  children,
}: {
  icon: 'temperature' | 'filter';
  resetLabel: string;
  onReset: () => void;
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="flex items-center">
      {/*
        줄 앞 아이콘 = 이 줄 선택 초기화 (아이콘 24, 누르는 영역은 위아래로 넓힘)
        보이는 높이는 태그에 맞추고, 보이지 않는 영역만 왼쪽으로 10px 넓힌다 (QA 기타 5)
        위아래는 두 줄이 붙어 있어 겹치고, 오른쪽은 첫 태그와 겹쳐서 그대로 둔다
      */}
      <button
        type="button"
        aria-label={resetLabel}
        onClick={onReset}
        className="relative -my-[5px] flex h-[34px] w-[24px] shrink-0 items-center justify-center before:absolute before:inset-y-0 before:right-0 before:-left-[10px] before:content-['']"
      >
        <Icon name={icon} />
      </button>
      <div
        role="group"
        aria-label={label}
        /* 오른쪽 끝을 흐리게 해서 옆으로 더 있다는 걸 보인다. 끝 여백(pr)은 마지막 칩이 흐려지지 않게 */
        className="-ml-[2px] flex min-w-0 flex-1 -space-x-[9px] overflow-x-auto pr-6 [mask-image:linear-gradient(to_right,black_calc(100%-24px),transparent)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {children}
      </div>
    </div>
  );
}

/**
 * 피드 필터 두 줄 (Figma 645:3784). 날씨 줄 / 추구미 줄, 여러 개 선택 가능
 * 줄 앞 아이콘을 누르면 그 줄 선택이 모두 풀린다
 */
export default function FeedFilterBar({ value, onChange }: FeedFilterBarProps) {
  const weatherIds = Object.keys(WEATHER_TAGS) as WeatherTagId[];
  return (
    <div className="flex flex-col">
      <FilterRow
        icon="temperature"
        resetLabel="날씨 필터 초기화"
        label="날씨 필터"
        onReset={() => onChange({ ...value, weathers: [] })}
      >
        {weatherIds.map((id) => (
          <WeatherChip
            key={id}
            state={value.weathers.includes(id) ? 'selected' : 'default'}
            aria-pressed={value.weathers.includes(id)}
            onClick={() => onChange({ ...value, weathers: toggle(value.weathers, id) })}
          >
            {WEATHER_TAGS[id]}
          </WeatherChip>
        ))}
      </FilterRow>
      <div className="-mt-[6px]">
        <FilterRow
          icon="filter"
          resetLabel="추구미 필터 초기화"
          label="추구미 필터"
          onReset={() => onChange({ ...value, styles: [] })}
        >
          {STYLE_ORDER.map((id) => (
            <WeatherChip
              key={id}
              state={value.styles.includes(id) ? 'selected' : 'default'}
              aria-pressed={value.styles.includes(id)}
              onClick={() => onChange({ ...value, styles: toggle(value.styles, id) })}
            >
              {PURSUIT_STYLES[id]}
            </WeatherChip>
          ))}
        </FilterRow>
      </div>
    </div>
  );
}
