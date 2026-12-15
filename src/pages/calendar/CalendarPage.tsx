import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import Day from '@/components/calendar/Day';
import Icon from '@/components/common/Icon';
import { usePhotoRefresh } from '@/hooks/usePhotoRefresh';
import { getMonthRecords } from '@/mocks/calendar';
import type { CalendarRecord } from '@/types/calendar';
import { getMonthCells, toDateKey } from '@/utils/calendarDate';
import { renewRecordPhotos } from '@/utils/recordPhotos';

/* Figma와 다른 점: 일요일 시작 (Figma는 월요일 시작) */
const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

/** 이전·다음 달 버튼 (아이콘 24, 누르는 영역 44) */
function MonthArrow({ direction, onClick }: { direction: 'prev' | 'next'; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={direction === 'prev' ? '이전 달' : '다음 달'}
      onClick={onClick}
      className="-m-[10px] flex size-[44px] shrink-0 items-center justify-center"
    >
      <Icon name="prev" className={direction === 'next' ? 'rotate-180' : undefined} />
    </button>
  );
}

/**
 * 캘린더 월 보기 (Issue #44, Figma 925:16197)
 * 공통 틀이 로고 헤더·NavBar·좌우 여백을 붙여 준다. 처음엔 이번 달.
 * 기록한 날은 착장 사진(여러 건이면 겹쳐서, Day 참고), 오늘은 숫자를 검정 원으로 표시.
 * 날짜를 누르면 일 상세(/calendar/YYYY-MM-DD)
 * 로그인 상태면 서버 기록(GET /ootd), 데모 모드는 예시 기록 (Issue #99)
 */
export default function CalendarPage() {
  const navigate = useNavigate();
  const [today] = useState(() => new Date());
  const [searchParams] = useSearchParams();
  /* ?month=YYYY-MM 으로 들어오면 그 달부터 (일 상세에서 뒤로 왔을 때). 없거나 잘못되면 이번 달 */
  const [month, setMonth] = useState(() => {
    const match = /^(\d{4})-(\d{2})$/.exec(searchParams.get('month') ?? '');
    const index = match ? Number(match[2]) - 1 : -1;
    return match && index >= 0 && index < 12
      ? { year: Number(match[1]), index }
      : { year: today.getFullYear(), index: today.getMonth() };
  });
  /* 달마다 받은 기록. 키는 'YYYY-M' */
  const [recordsByMonth, setRecordsByMonth] = useState<Record<string, CalendarRecord[]>>({});
  const monthKey = `${month.year}-${month.index}`;
  /* 불러오지 못한 달 (Issue #99). 다시 시도하면 지운다 */
  const [failedMonth, setFailedMonth] = useState<string | null>(null);
  const failed = failedMonth === monthKey;
  const refreshPhotos = usePhotoRefresh();

  useEffect(() => {
    if (recordsByMonth[monthKey] || failedMonth === monthKey) return;
    let active = true;
    getMonthRecords(month.year, month.index)
      .then((records) => {
        if (active) setRecordsByMonth((current) => ({ ...current, [monthKey]: records }));
      })
      .catch(() => {
        if (active) setFailedMonth(monthKey);
      });
    return () => {
      active = false;
    };
  }, [month, monthKey, recordsByMonth, failedMonth]);

  /* 사진 주소가 만료돼 깨졌으면 그 달의 사진 주소만 새로 받는다 (Issue #110) */
  function handlePhotoError(src: string) {
    const broken = recordsByMonth[monthKey]?.find(({ imageUrl }) => imageUrl === src);
    refreshPhotos(monthKey, broken?.source?.photo?.expires_at, async (signal) => {
      const fresh = await getMonthRecords(month.year, month.index);
      if (signal.aborted) return;
      setRecordsByMonth((current) =>
        current[monthKey]
          ? { ...current, [monthKey]: renewRecordPhotos(current[monthKey], fresh) }
          : current,
      );
    });
  }

  function moveMonth(offset: number) {
    setMonth((current) => {
      const next = new Date(current.year, current.index + offset, 1);
      return { year: next.getFullYear(), index: next.getMonth() };
    });
  }

  /* 날짜별 기록 목록. 같은 날 여러 건을 모두 모은다 (받을 때 이미 기록한 순서, Issue #66) */
  const records = new Map<string, CalendarRecord[]>();
  for (const record of recordsByMonth[monthKey] ?? []) {
    records.set(record.date, [...(records.get(record.date) ?? []), record]);
  }
  const todayKey = toDateKey(today);
  const cells = getMonthCells(month.year, month.index);

  return (
    <main className="flex flex-col">
      <div className="mt-[27px] flex items-center justify-center gap-[13px]">
        <MonthArrow direction="prev" onClick={() => moveMonth(-1)} />
        <h1 className="text-heading1-ko text-black">
          <span className="sr-only">{month.year}년 </span>
          {month.index + 1}월
        </h1>
        <MonthArrow direction="next" onClick={() => moveMonth(1)} />
      </div>

      <div className="mt-[22px] grid grid-cols-7 justify-items-center" aria-hidden="true">
        {WEEKDAYS.map((weekday) => (
          <span key={weekday} className="text-body2-ko text-black">
            {weekday}
          </span>
        ))}
      </div>

      {/* Figma: 요일 아래 20, 줄 사이 30. 6줄인 달은 NavBar에 붙지 않게 줄 사이를 14로 줄인다 */}
      <div
        className={`mt-[20px] grid grid-cols-7 justify-items-center ${
          cells.length > 35 ? 'gap-y-[14px]' : 'gap-y-[30px]'
        }`}
      >
        {cells.map((day, i) => {
          if (day === null) return <span key={`empty-${i}`} aria-hidden="true" />;
          const dateKey = toDateKey(new Date(month.year, month.index, day));
          const dayRecords = records.get(dateKey) ?? [];
          const isToday = dateKey === todayKey;
          return (
            <Day
              key={dateKey}
              day={day}
              photos={dayRecords.map((record) => record.imageUrl)}
              isToday={isToday}
              label={`${month.index + 1}월 ${day}일${isToday ? ', 오늘' : ''}${
                dayRecords.length ? `, 기록 ${dayRecords.length}건` : ''
              }`}
              onClick={() => navigate(`/calendar/${dateKey}`)}
              onPhotoError={handlePhotoError}
            />
          );
        })}
      </div>

      {/* 불러오기 실패: 달력은 그대로 두고 아래에 안내 + 다시 불러오기 (Issue #99) */}
      {failed && (
        <button
          type="button"
          onClick={() => setFailedMonth(null)}
          className="mx-auto mt-[16px] flex h-11 items-center text-caption-ko text-black underline"
        >
          기록을 불러오지 못했어요. 다시 불러오기
        </button>
      )}
    </main>
  );
}
