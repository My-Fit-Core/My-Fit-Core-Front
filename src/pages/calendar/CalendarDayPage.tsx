import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import EditIcon from '@/assets/images/calendar/edit.svg?react';
import DayNavigator from '@/components/calendar/DayNavigator';
import Icon from '@/components/common/Icon';
import { useHeader } from '@/components/layout/HeaderContext';
import { PURSUIT_STYLES } from '@/constants/pursuitStyles';
import { WEATHER_TAGS } from '@/constants/weatherTags';
import { getDayRecords } from '@/mocks/calendar';
import type { CalendarRecord } from '@/types/calendar';
import { addDays, parseDateKey, toDateKey } from '@/utils/calendarDate';

/**
 * 일 상세 글: 첫 줄 "날씨 · 추구미", 다음 줄 메모 (Issue #97, 사용자 결정)
 * 고르지 않은 항목은 빼고, 둘 다 없으면 메모만
 */
function recordLines(record: CalendarRecord): string[] {
  const head = [
    record.weather && WEATHER_TAGS[record.weather],
    record.style && PURSUIT_STYLES[record.style],
  ]
    .filter(Boolean)
    .join(' · ');
  return [head, record.memo].filter(Boolean);
}

/**
 * 같은 날 기록들 (Issue #66). 사진을 좌우로 밀어 넘기고, 여러 건이면 사진 아래 점으로 몇 번째인지 표시.
 * 날씨·메모와 "수정"은 지금 보고 있는 기록 것. "추가"는 같은 날에 새 기록을 만든다
 * Figma(652:2388)에는 기록 한 건 화면만 있어서, 점·넘기기·"추가"는 Figma와 다르다
 */
function DayRecords({
  date,
  records,
  initialId,
}: {
  date: string;
  records: CalendarRecord[];
  initialId: string | null;
}) {
  const navigate = useNavigate();
  const slider = useRef<HTMLDivElement>(null);
  const [initialIndex] = useState(() =>
    Math.max(
      0,
      records.findIndex((record) => record.id === initialId),
    ),
  );
  const [active, setActive] = useState(initialIndex);
  const record = records[active] ?? records[0];
  const multiple = records.length > 1;

  /* ?id=로 들어오면(저장 후 돌아올 때 등) 그 기록이 보이게 처음 위치를 맞춘다 */
  useLayoutEffect(() => {
    const element = slider.current;
    if (element) element.scrollLeft = element.clientWidth * initialIndex;
  }, [initialIndex]);

  function handleScroll() {
    const element = slider.current;
    if (!element || !element.clientWidth) return;
    const index = Math.round(element.scrollLeft / element.clientWidth);
    setActive(Math.min(records.length - 1, Math.max(0, index)));
  }

  return (
    <div className="flex flex-1 flex-col items-center justify-center py-[40px]">
      <div
        ref={slider}
        onScroll={multiple ? handleScroll : undefined}
        tabIndex={multiple ? 0 : undefined}
        aria-label={multiple ? `착장 사진 ${records.length}장, 좌우로 넘겨 보기` : undefined}
        className="flex h-[257px] w-[209px] snap-x snap-mandatory overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {records.map((item, index) => (
          <div key={item.id} className="h-full w-full shrink-0 snap-center bg-gray/20">
            {item.imageUrl && (
              <img
                src={item.imageUrl}
                alt={multiple ? `이날의 착장 ${index + 1}` : '이날의 착장'}
                className="h-full w-full object-cover"
              />
            )}
          </div>
        ))}
      </div>

      {multiple && (
        <div className="mt-[12px] flex gap-[6px]" aria-hidden="true">
          {records.map((item, index) => (
            <span
              key={item.id}
              className={`size-[6px] rounded-full ${index === active ? 'bg-black' : 'bg-gray'}`}
            />
          ))}
        </div>
      )}
      {multiple && (
        <p className="sr-only" aria-live="polite">
          {records.length}건 중 {active + 1}번째 기록
        </p>
      )}

      <p
        className={`${multiple ? 'mt-[26px]' : 'mt-[44px]'} text-center text-body1-ko whitespace-pre-line text-black`}
      >
        {/* 날씨·추구미는 고른 이름, 고르지 않은 것은 빼고 보여 준다 (Issue #97) */}
        {recordLines(record).join('\n')}
      </p>

      <div className="mt-[44px] flex gap-[40px]">
        <button
          type="button"
          onClick={() => navigate(`/calendar/${date}/edit?id=${record.id}`)}
          className="flex flex-col items-center gap-[5px] text-caption-ko text-black"
        >
          <EditIcon aria-hidden="true" width={24} height={24} />
          수정
        </button>
        <button
          type="button"
          onClick={() => navigate(`/calendar/${date}/edit`)}
          className="flex flex-col items-center gap-[5px] text-caption-ko text-black"
        >
          <Icon name="add" />
          추가
        </button>
      </div>
    </div>
  );
}

/**
 * 캘린더 일 상세 (Issue #44)
 * - 기록 있음 (Figma 652:2388): 착장 사진 + 날씨·메모 + "수정". 같은 날 여러 건이면 좌우로 넘긴다 (Issue #66)
 * - 기록 없음 (Figma 654:3971): 안내 + "추가"
 * 주소에 ?id=기록ID가 있으면 그 기록부터 보여 준다
 * 하루씩 이동은 주소를 바꿔치기한다. 헤더 뒤로 가기는 기록과 상관없이 항상 그 날짜의 월 보기로 간다
 * (새 탭에서 바로 열고 다른 날로 옮긴 뒤 뒤로 가도 앱 밖으로 나가지 않게, PR #45 리뷰)
 */
export default function CalendarDayPage() {
  const { date = '' } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const current = parseDateKey(date);
  /* 날짜별로 받은 기록 목록 (undefined = 아직 불러오는 중, 빈 배열 = 기록 없음) */
  const [records, setRecords] = useState<Record<string, CalendarRecord[]>>({});
  const dayRecords = records[date];
  const initialId = searchParams.get('id');

  useHeader({ backTo: current ? `/calendar?month=${date.slice(0, 7)}` : '/calendar' });

  useEffect(() => {
    if (!current || date in records) return;
    let active = true;
    getDayRecords(date).then((data) => {
      if (active) setRecords((prev) => ({ ...prev, [date]: data }));
    });
    return () => {
      active = false;
    };
  }, [current, date, records]);

  if (!current) {
    return (
      <main className="mt-[53px] flex flex-col items-center gap-4 text-center">
        <p className="text-body1-ko text-black">날짜를 찾을 수 없어요</p>
        <Link to="/calendar" className="text-caption-ko text-black underline">
          캘린더로 돌아가기
        </Link>
      </main>
    );
  }

  function moveDay(offset: number) {
    if (!current) return;
    navigate(`/calendar/${toDateKey(addDays(current, offset))}`, { replace: true });
  }

  return (
    /* 헤더(100)와 NavBar 자리(90)를 뺀 높이를 채우고, 날짜 아래 내용은 남은 공간 가운데에 */
    <main className="flex min-h-[calc(100dvh-190px)] flex-col items-center">
      <div className="mt-[53px]">
        <DayNavigator
          day={current.getDate()}
          onPrev={() => moveDay(-1)}
          onNext={() => moveDay(1)}
        />
      </div>

      {dayRecords === undefined && <p className="sr-only">기록을 불러오는 중</p>}

      {dayRecords && dayRecords.length > 0 && (
        <DayRecords key={date} date={date} records={dayRecords} initialId={initialId} />
      )}

      {dayRecords?.length === 0 && (
        <div className="flex flex-1 flex-col items-center justify-center gap-[120px] py-[40px]">
          <p className="text-center text-subheading1-ko text-black">아직 등록된 착장이 없습니다!</p>
          <div className="flex flex-col items-center gap-[15px]">
            <p className="text-center text-body1-ko text-black">오늘의 스타일을 기록해 보세요</p>
            <button
              type="button"
              onClick={() => navigate(`/calendar/${date}/edit`)}
              className="flex flex-col items-center text-caption-ko text-black"
            >
              <Icon name="add" />
              추가
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
