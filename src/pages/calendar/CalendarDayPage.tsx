import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import EditIcon from '@/assets/images/calendar/edit.svg?react';
import DayNavigator from '@/components/calendar/DayNavigator';
import Icon from '@/components/common/Icon';
import { useHeader } from '@/components/layout/HeaderContext';
import { getRecord } from '@/mocks/calendar';
import type { CalendarRecord } from '@/types/calendar';
import { addDays, parseDateKey, toDateKey } from '@/utils/calendarDate';

/**
 * 캘린더 일 상세 (Issue #44)
 * - 기록 있음 (Figma 652:2388): 착장 사진 + 날씨·메모 + "수정"
 * - 기록 없음 (Figma 654:3971): 안내 + "추가"
 * 하루씩 이동은 주소를 바꿔치기한다. 헤더 뒤로 가기는 기록과 상관없이 항상 그 날짜의 월 보기로 간다
 * (새 탭에서 바로 열고 다른 날로 옮긴 뒤 뒤로 가도 앱 밖으로 나가지 않게, PR #45 리뷰)
 */
export default function CalendarDayPage() {
  const { date = '' } = useParams();
  const navigate = useNavigate();
  const current = parseDateKey(date);
  /* 날짜별로 받은 기록 (undefined = 아직 불러오는 중, null = 기록 없음) */
  const [records, setRecords] = useState<Record<string, CalendarRecord | null>>({});
  const record = records[date];

  useHeader({ backTo: current ? `/calendar?month=${date.slice(0, 7)}` : '/calendar' });

  useEffect(() => {
    if (!current || date in records) return;
    let active = true;
    getRecord(date).then((data) => {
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

  const goEdit = () => navigate(`/calendar/${date}/edit`);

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

      {record === undefined && <p className="sr-only">기록을 불러오는 중</p>}

      {record && (
        <div className="flex flex-1 flex-col items-center justify-center gap-[44px] py-[40px]">
          <div className="h-[257px] w-[209px] overflow-hidden bg-gray/20">
            {record.imageUrl && (
              <img src={record.imageUrl} alt="이날의 착장" className="h-full w-full object-cover" />
            )}
          </div>
          <p className="text-center text-body1-ko whitespace-pre-line text-black">
            {[record.weather, record.memo].filter(Boolean).join('\n')}
          </p>
          <button
            type="button"
            onClick={goEdit}
            className="flex flex-col items-center gap-[5px] text-caption-ko text-black"
          >
            <EditIcon aria-hidden="true" width={24} height={24} />
            수정
          </button>
        </div>
      )}

      {record === null && (
        <div className="flex flex-1 flex-col items-center justify-center gap-[120px] py-[40px]">
          <p className="text-center text-subheading1-ko text-black">아직 등록된 착장이 없습니다!</p>
          <div className="flex flex-col items-center gap-[15px]">
            <p className="text-center text-body1-ko text-black">오늘의 스타일을 기록해 보세요</p>
            <button
              type="button"
              onClick={goEdit}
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
