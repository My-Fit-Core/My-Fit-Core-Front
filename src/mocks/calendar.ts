import sample1 from '@/assets/images/samples/outfit-01.jpg';
import sample2 from '@/assets/images/samples/outfit-02.jpg';
import sample3 from '@/assets/images/samples/outfit-03.jpg';
import sample4 from '@/assets/images/samples/outfit-04.jpg';
import sample5 from '@/assets/images/samples/outfit-05.jpg';
import sample6 from '@/assets/images/samples/outfit-06.jpg';
import { PURSUIT_STYLES, type PursuitStyleId } from '@/constants/pursuitStyles';
import type { WeatherTagId } from '@/constants/weatherTags';
import type { CalendarRecord, CalendarRecordInput, DateKey } from '@/types/calendar';
import { toDateKey } from '@/utils/calendarDate';

/*
 * 캘린더 OOTD 기록 (UI 개발 전용 Mock, 메모리 저장소. 새로고침하면 초기화)
 * 사진은 백엔드가 보관하고 주소(imageUrl)를 준다. API가 생기면 아래 함수 안쪽만 바꾼다.
 * 같은 날에 기록을 여러 건 남길 수 있어서, 날짜가 아니라 기록 ID로 보관한다 (Issue #66)
 */

const MOCK_DELAY_MS = 300;

function delay<T>(value: T): Promise<T> {
  return new Promise((resolve) => setTimeout(() => resolve(value), MOCK_DELAY_MS));
}

let nextId = 1;
const createId = () => `record-${nextId++}`;

/** 기록한 순서(createdAt)대로 */
const byCreatedAt = (a: CalendarRecord, b: CalendarRecord) =>
  a.createdAt.localeCompare(b.createdAt);

/*
 * 이번 달 예시 기록. 하루 기록 수가 1·2·3·4·6건인 날을 하나씩 둔다
 * (월 보기 칸 배치와 4건 넘는 날의 점 표시 확인용)
 * 날씨는 칩 7개 중 하나, 별점은 1~5 정수. 1일은 날씨·별점을 고르지 않은 기록 (Issue #97)
 */
type Example = [
  day: number,
  weather: WeatherTagId | null,
  rating: number | null,
  memo: string,
  imageUrl?: string,
];
const EXAMPLES: Example[] = [
  [1, null, null, '꾸안꾸룩'],
  [3, 'sunny', 5, '데이트룩', sample1],
  [11, 'cold', 3, '출근룩', sample2],
  [11, 'cold', 4, '저녁 약속', sample3],
  [13, 'rain', 2, '우산 챙김', sample4],
  [13, 'rain', 3, '갈아입음'],
  [13, 'cloudy', 4, '산책', sample5],
  [20, 'sunny', 4, '아침 운동', sample6],
  [20, 'sunny', 3, '출근룩', sample1],
  [20, 'cloudy', 5, '저녁 모임', sample2],
  [20, 'cloudy', 4, '잠옷', sample3],
  [25, 'cold', 4, '따뜻하게', sample4],
  [25, 'cold', 3, '카페', sample5],
  [25, 'cold', 4, '쇼핑', sample6],
  [25, 'snow', 5, '눈 구경', sample1],
  [25, 'snow', 4, '저녁', sample2],
  [25, 'snow', 3, '집', sample3],
];

const SEED_STYLES = Object.keys(PURSUIT_STYLES) as PursuitStyleId[];

function seedRecords(): Map<string, CalendarRecord> {
  const now = new Date();
  return new Map(
    EXAMPLES.map(([day, weather, rating, memo, imageUrl], index) => {
      /* 추구미는 사진이 있는 기록에만 예시로 돌아가며 넣는다 (Issue #97) */
      const style = imageUrl ? SEED_STYLES[index % SEED_STYLES.length] : null;
      const date = toDateKey(new Date(now.getFullYear(), now.getMonth(), day));
      /* 배열 순서대로, 지금보다 앞선 시각에 기록한 것으로 친다 (새로 저장한 기록이 맨 뒤에 오게) */
      const createdAt = new Date(now.getTime() - (EXAMPLES.length - index) * 60_000).toISOString();
      const record: CalendarRecord = {
        id: createId(),
        date,
        createdAt,
        weather,
        rating,
        style,
        memo,
      };
      if (imageUrl) record.imageUrl = imageUrl;
      return [record.id, record];
    }),
  );
}

const records = seedRecords();

/** 한 달 기록, 기록한 순서대로 (예정 API: GET /calendar/records?month=2026-10) */
export function getMonthRecords(year: number, monthIndex: number): Promise<CalendarRecord[]> {
  const prefix = `${year}-${String(monthIndex + 1).padStart(2, '0')}-`;
  return delay(
    [...records.values()].filter((record) => record.date.startsWith(prefix)).sort(byCreatedAt),
  );
}

/** 하루 기록 목록, 기록한 순서대로. 없으면 빈 배열 (예정 API: GET /calendar/records?date=2026-10-10) */
export function getDayRecords(date: DateKey): Promise<CalendarRecord[]> {
  return delay([...records.values()].filter((record) => record.date === date).sort(byCreatedAt));
}

/** 기록 한 건. 없으면 null (예정 API: GET /calendar/records/{id}) */
export function getRecord(id: string): Promise<CalendarRecord | null> {
  return delay(records.get(id) ?? null);
}

/**
 * 기록 저장. id가 없으면 새 기록, 있으면 그 기록만 고친다 (같은 날 다른 기록은 그대로)
 * (예정 API: 새 기록 POST /calendar/records, 수정 PATCH /calendar/records/{id})
 */
export function saveRecord(input: CalendarRecordInput): Promise<CalendarRecord> {
  const existing = input.id ? records.get(input.id) : undefined;
  const record: CalendarRecord = {
    ...input,
    id: existing?.id ?? createId(),
    createdAt: existing?.createdAt ?? new Date().toISOString(),
  };
  records.set(record.id, record);
  return delay(record);
}
