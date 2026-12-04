import type { CalendarRecord, DateKey } from '@/types/calendar';
import { toDateKey } from '@/utils/calendarDate';

/*
 * 캘린더 OOTD 기록 (UI 개발 전용 Mock, 메모리 저장소. 새로고침하면 초기화)
 * 사진은 백엔드가 보관하고 주소(imageUrl)를 준다. API가 생기면 아래 함수 안쪽만 바꾼다.
 */

const MOCK_DELAY_MS = 300;

function delay<T>(value: T): Promise<T> {
  return new Promise((resolve) => setTimeout(() => resolve(value), MOCK_DELAY_MS));
}

/* 이번 달 몇몇 날짜에 예시 기록 (Figma 월 보기처럼 1·3·11·13·25일) */
function seedRecords(): Map<DateKey, CalendarRecord> {
  const now = new Date();
  const examples: [number, string, number, string][] = [
    [1, '선선함', 4, '꾸안꾸룩'],
    [3, '맑음', 5, '데이트룩'],
    [11, '추움', 3, '꾸안꾸룩'],
    [13, '비', 2, '우산 챙김'],
    [25, '추움', 4, '따뜻하게'],
  ];
  return new Map(
    examples.map(([day, weather, rating, memo]) => {
      const date = toDateKey(new Date(now.getFullYear(), now.getMonth(), day));
      return [date, { date, weather, rating, memo }];
    }),
  );
}

const records = seedRecords();

/** 한 달 기록 (예정 API: GET /calendar/records?month=2026-10) */
export function getMonthRecords(year: number, monthIndex: number): Promise<CalendarRecord[]> {
  const prefix = `${year}-${String(monthIndex + 1).padStart(2, '0')}-`;
  return delay([...records.values()].filter((record) => record.date.startsWith(prefix)));
}

/** 하루 기록. 없으면 null (예정 API: GET /calendar/records/2026-10-10) */
export function getRecord(date: DateKey): Promise<CalendarRecord | null> {
  return delay(records.get(date) ?? null);
}

/** 기록 저장·수정 (예정 API: PUT /calendar/records/2026-10-10) */
export function saveRecord(record: CalendarRecord): Promise<CalendarRecord> {
  records.set(record.date, record);
  return delay(record);
}
