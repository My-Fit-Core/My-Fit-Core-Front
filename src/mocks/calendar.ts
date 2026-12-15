import sample1 from '@/assets/images/samples/outfit-01.jpg';
import sample2 from '@/assets/images/samples/outfit-02.jpg';
import sample3 from '@/assets/images/samples/outfit-03.jpg';
import sample4 from '@/assets/images/samples/outfit-04.jpg';
import sample5 from '@/assets/images/samples/outfit-05.jpg';
import sample6 from '@/assets/images/samples/outfit-06.jpg';
import { getAesthetics, type Aesthetic } from '@/apis/aesthetics';
import { ApiError, createIdempotencyKey } from '@/apis/client';
import {
  createOotd,
  deleteOotd,
  getOotd,
  listOotd,
  patchOotd,
  type Ootd,
  type OotdPatch,
} from '@/apis/ootd';
import { createMediaUploadTask, uploadMedia } from '@/apis/upload';
import { PURSUIT_STYLES, type PursuitStyleId } from '@/constants/pursuitStyles';
import type { WeatherTagId } from '@/constants/weatherTags';
import { acceptRecommendation, forgetRecommendationSet } from '@/mocks/home';
import { auth } from '@/services/auth';
import type {
  CalendarRecord,
  CalendarRecordInput,
  DateKey,
  RecordCreation,
  RecordPhoto,
  WearRecommendation,
} from '@/types/calendar';
import { toDateKey } from '@/utils/calendarDate';
import { fromServerWeatherTag, toServerWeatherTag } from '@/utils/weatherTag';

/*
 * 캘린더 OOTD 기록
 * - 로그인 설정이 있으면(auth) 실제 서버를 부른다 (Issue #99): 불러오기·추가(#116)·수정·삭제
 * - 데모 모드(Supabase 값 없음)는 아래 Mock (메모리 저장소, 새로고침하면 초기화)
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

/* ---------- 서버 (로그인 설정이 있을 때, Issue #99) ---------- */

/** 추구미 목록 (UUID ↔ 화면 이름). 한 번 받아 두고, 실패하면 다음에 다시 받는다 */
let aestheticsRequest: Promise<Aesthetic[]> | null = null;
function loadAesthetics() {
  aestheticsRequest ??= getAesthetics().catch((error: unknown) => {
    aestheticsRequest = null;
    throw error;
  });
  return aestheticsRequest;
}

const isStyleId = (code: string): code is PursuitStyleId => code in PURSUIT_STYLES;

function toRecord(ootd: Ootd, aesthetics: Aesthetic[]): CalendarRecord {
  const code = aesthetics.find(({ id }) => id === ootd.aesthetic_id)?.code;
  const record: CalendarRecord = {
    id: ootd.id,
    date: ootd.worn_on,
    createdAt: ootd.created_at,
    weather: fromServerWeatherTag(ootd.weather_tag),
    rating: ootd.rating,
    style: code && isStyleId(code) ? code : null,
    memo: ootd.note ?? '',
    source: ootd,
  };
  if (ootd.photo) record.imageUrl = ootd.photo.url;
  return record;
}

/** 기간 안의 기록, 기록한 순서대로 (서버는 최근 기록이 먼저라 다시 정렬) */
async function listServerRecords(from: DateKey, to: DateKey) {
  const [items, aesthetics] = await Promise.all([listOotd(from, to), loadAesthetics()]);
  return items.map((ootd) => toRecord(ootd, aesthetics)).sort(byCreatedAt);
}

/** 서버는 사진 없는 새 기록을 받지 않는다 (오늘입기 기록은 예외). 데모 모드는 사진 없이도 된다 (Issue #116) */
export const newRecordNeedsPhoto = Boolean(auth);

/** 서버가 확실히 거절한 요청 (4xx 중 일시 오류·처리 중이 아닌 것). 그 밖의 실패는 저장됐는지 알 수 없다 */
const isRejected = (error: unknown) =>
  error instanceof ApiError &&
  error.status >= 400 &&
  error.status < 500 &&
  error.status !== 408 &&
  error.status !== 429 &&
  error.code !== 'REQUEST_IN_PROGRESS';

/** 화면의 추구미를 서버 ID로. 안 골랐으면 null */
function toAestheticId(style: PursuitStyleId | null, aesthetics: Aesthetic[]) {
  if (!style) return null;
  const aesthetic = aesthetics.find(({ code }) => code === style);
  if (!aesthetic) throw Error('추구미를 찾지 못했어요. 잠시 후 다시 시도해 주세요.');
  return aesthetic.id;
}

/**
 * 바뀐 값만 보내고, 그 사이 다른 곳(다른 탭·기기)에서 고쳐 버전이 바뀌었으면
 * 최신 기록을 다시 받아 그 버전으로 **한 번 더** 보낸다. 이 화면에서 바꾸지 않은 값은 보내지 않으므로
 * 다른 곳의 수정이 그대로 남고, 같은 값을 양쪽에서 바꿨으면 나중에 저장한 이쪽 값이 남는다 (사용자 결정, PR #111 리뷰).
 * 다시 보낸 요청도 충돌하면(그 사이 또 바뀜) 안내로 넘긴다
 */
async function patchWithMerge(id: string, body: OotdPatch) {
  try {
    return await patchOotd(id, body);
  } catch (error) {
    if (!(error instanceof ApiError) || error.code !== 'VERSION_CONFLICT') throw error;
    const latest = await getOotd(id);
    return patchOotd(id, { ...body, expected_version: latest.version });
  }
}

/**
 * 편집 기준은 화면이 폼에 채운 기록의 서버 응답(input.source)이다. 여러 화면이 함께 쓰는 곳에 두면
 * 늦게 온 다른 응답(목록·이미 닫은 수정 화면)이 기준만 새 버전으로 바꿔, 폼의 옛 값이 다른 곳의 수정을
 * 덮어쓰기 때문 (PR #111 리뷰).
 * 바뀐 값만 보낸다: 화면에 없는 추구미(새로 생긴 7종 밖)는 "안 고름"으로 보여서, 그대로 보내면 지워진다
 */
async function updateServerRecord(
  input: CalendarRecordInput,
  original: Ootd,
  /** true면 이 화면에서 채운 값만 보낸다 (빈 값으로 기존 내용을 지우지 않게, 오늘입기) */
  filledOnly = false,
) {
  const aesthetics = await loadAesthetics();
  const originalCode = aesthetics.find(({ id }) => id === original.aesthetic_id)?.code;
  const originalStyle = originalCode && isStyleId(originalCode) ? originalCode : null;
  const changed = <T>(value: T | null, before: T | null) =>
    value !== before && (value !== null || !filledOnly);

  const body: OotdPatch = { expected_version: original.version };
  const weatherTag = toServerWeatherTag(input.weather);
  if (changed(weatherTag, original.weather_tag)) body.weather_tag = weatherTag;
  if (changed(input.rating, original.rating)) body.rating = input.rating;
  const note = input.memo || null;
  if (changed(note, original.note)) body.note = note;
  if (changed(input.style, originalStyle))
    body.aesthetic_id = toAestheticId(input.style, aesthetics);
  if (input.photo) body.photo_upload_id = await uploadRecordPhoto(input.photo);

  /* 바뀐 값이 없으면 보내지 않는다 (명세: 최소 2개 값) */
  if (Object.keys(body).length === 1) return toRecord(original, aesthetics);
  let ootd: Ootd;
  try {
    ootd = await patchWithMerge(original.id, body);
  } catch (error) {
    /* 업로드 하나는 기록에 한 번만 붙는다. 붙었는지 모르면 다음에는 새로 올린다 (Issue #116) */
    if (input.photo && !isRejected(error)) input.photo.task = createMediaUploadTask();
    throw error;
  }
  return withLocalPhoto(toRecord(ootd, aesthetics), input);
}

const uploadRecordPhoto = ({ file, task }: RecordPhoto) => uploadMedia('ootd_photo', file, task);

/**
 * 방금 올린 사진은 서버 주소 대신 화면에 있는 사진 주소로 돌려준다.
 * 서버 주소는 5분짜리라, "포스트에도 게시할까요?"에서 오래 있다가 "네"를 누르면 못 읽을 수 있다 (Issue #116)
 */
const withLocalPhoto = (record: CalendarRecord, { photo, imageUrl }: CalendarRecordInput) =>
  photo && imageUrl ? { ...record, imageUrl } : record;

/**
 * 사진만 있는 새 기록 (POST /ootd, garment_ids: [], Issue #116).
 * 만들어졌는지 모르는 채 실패하면, 다시 저장할 때 처음 요청을 그대로 다시 보내 같은 기록을 받고
 * 그 사이 바꾼 값만 이어서 고친다
 */
async function createServerRecord(input: CalendarRecordInput, creation: RecordCreation) {
  if (!creation.sent) {
    if (!input.photo) throw Error('사진을 등록해 주세요');
    const aestheticId = toAestheticId(input.style, await loadAesthetics());
    creation.sent = {
      photo: input.photo.file,
      body: {
        worn_on: input.date,
        garment_ids: [],
        photo_upload_id: await uploadRecordPhoto(input.photo),
        note: input.memo || null,
        rating: input.rating,
        weather_tag: toServerWeatherTag(input.weather),
        aesthetic_id: aestheticId,
      },
    };
  }
  const { body, photo } = creation.sent;
  let created: Ootd;
  try {
    created = await createOotd(body, creation.key);
  } catch (error) {
    if (isRejected(error)) {
      /* 확실히 거절됨: 다음에는 그때 입력으로 새로 보낸다 */
      creation.key = createIdempotencyKey();
      creation.sent = undefined;
    }
    throw error;
  }
  const samePhoto = input.photo?.file === photo;
  const record = await updateServerRecord(
    { ...input, photo: samePhoto ? undefined : input.photo },
    created,
  );
  return withLocalPhoto(record, input);
}

/**
 * 오늘입기 기록 (Issue #116): 사진 올리기 → 추천 저장(accept) → 화면에서 채운 값 붙이기(PATCH).
 * 같은 날 같은 코디면 서버가 기존 기록을 돌려준다. 그때는 채운 값만 고치고, 있던 사진을 콜라주로 덮지 않는다.
 * 사진 올리기·추구미 목록을 먼저 끝내서, 거기서 실패했을 때 내용이 빈 기록이 남지 않게 한다
 */
async function saveWornRecommendation(input: CalendarRecordInput, wear: WearRecommendation) {
  await loadAesthetics();
  if (input.photo) await uploadRecordPhoto(input.photo);
  let ootd: Ootd;
  try {
    ootd = await acceptRecommendation(wear, input.date, createIdempotencyKey());
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 409 || !isRejected(error)) throw error;
    forgetRecommendationSet(wear.setId);
    throw Error('쓸 수 없는 추천이에요. 홈에서 다시 골라 주세요');
  }
  const photo = input.photo?.isCollage && ootd.photo ? undefined : input.photo;
  return updateServerRecord({ ...input, photo }, ootd, true);
}

function saveServerRecord(input: CalendarRecordInput) {
  if (input.source) return updateServerRecord(input, input.source);
  if (input.wear) return saveWornRecommendation(input, input.wear);
  if (input.creation) return createServerRecord(input, input.creation);
  return Promise.reject(Error('저장하지 못했어요. 다시 시도해 주세요.'));
}

/** 저장·삭제 실패를 화면 문구로 */
export function recordErrorMessage(error: unknown, action: '저장' | '삭제') {
  if (error instanceof ApiError) {
    if (error.code === 'VERSION_CONFLICT')
      return '다른 곳에서 먼저 바뀐 기록이에요. 돌아가서 다시 열어 주세요.';
    if (error.status === 404) return '이미 지워진 기록이에요.';
    if (['NETWORK_ERROR', 'UNSUPPORTED_PHOTO', 'INVALID_PHOTO_SIZE'].includes(error.code))
      return error.message;
  }
  if (error instanceof Error && error.message && !(error instanceof ApiError)) return error.message;
  return `${action}하지 못했어요. 다시 시도해 주세요.`;
}

/* ---------- 화면에서 부르는 함수 ---------- */

/** 한 달 기록, 기록한 순서대로 (서버: GET /ootd?from=1일&to=말일) */
export function getMonthRecords(year: number, monthIndex: number): Promise<CalendarRecord[]> {
  const prefix = `${year}-${String(monthIndex + 1).padStart(2, '0')}-`;
  if (auth) {
    const lastDay = new Date(year, monthIndex + 1, 0).getDate();
    return listServerRecords(`${prefix}01`, `${prefix}${String(lastDay).padStart(2, '0')}`);
  }
  return delay(
    [...records.values()].filter((record) => record.date.startsWith(prefix)).sort(byCreatedAt),
  );
}

/** 하루 기록 목록, 기록한 순서대로. 없으면 빈 배열 (서버: GET /ootd?from=그날&to=그날) */
export function getDayRecords(date: DateKey): Promise<CalendarRecord[]> {
  if (auth) return listServerRecords(date, date);
  return delay([...records.values()].filter((record) => record.date === date).sort(byCreatedAt));
}

/**
 * 기록 한 건 (수정 화면). 없으면 null (서버: GET /ootd/{id})
 * 돌려준 기록의 source가 편집 기준이다. 저장할 때 그대로 넘긴다 (PR #111 리뷰)
 */
export async function getRecord(id: string): Promise<CalendarRecord | null> {
  if (auth) {
    try {
      const [ootd, aesthetics] = await Promise.all([getOotd(id), loadAesthetics()]);
      return toRecord(ootd, aesthetics);
    } catch (error) {
      /* 없는 기록·잘못된 ID는 "찾을 수 없음"으로 */
      if (error instanceof ApiError && (error.status === 404 || error.status === 422)) return null;
      throw error;
    }
  }
  return delay(records.get(id) ?? null);
}

/**
 * 기록 저장. id가 없으면 새 기록, 있으면 그 기록만 고친다 (같은 날 다른 기록은 그대로)
 * 서버: 수정은 PATCH /ootd/{id}, 새 기록은 사진만(POST /ootd) 또는 홈 "오늘입기"(accept) (Issue #116)
 */
export function saveRecord(input: CalendarRecordInput): Promise<CalendarRecord> {
  if (auth) return saveServerRecord(input);
  /* 데모는 사진 파일을 올리지 않고 화면 주소(imageUrl)만 쓴다 */
  const values = { ...input };
  delete values.photo;
  const existing = values.id ? records.get(values.id) : undefined;
  const record: CalendarRecord = {
    ...values,
    id: existing?.id ?? createId(),
    createdAt: existing?.createdAt ?? new Date().toISOString(),
  };
  records.set(record.id, record);
  return delay(record);
}

/** 기록 삭제 (서버: DELETE /ootd/{id}). 실패해서 다시 지울 때는 같은 키를 넘긴다 */
export async function deleteRecord(id: string, idempotencyKey: string): Promise<void> {
  if (auth) {
    await deleteOotd(id, idempotencyKey);
    return;
  }
  records.delete(id);
  await delay(undefined);
}
