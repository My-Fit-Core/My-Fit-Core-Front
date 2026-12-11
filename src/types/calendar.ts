import type { MediaUploadTask } from '@/apis/upload';
import type { PursuitStyleId } from '@/constants/pursuitStyles';
import type { WeatherTagId } from '@/constants/weatherTags';

/** 'YYYY-MM-DD' 형식의 날짜 */
export type DateKey = string;

/** OOTD 기록 한 건. 같은 날에 여러 건을 남길 수 있다 (Issue #66) */
export type CalendarRecord = {
  /** 기록 ID. 같은 날의 기록끼리 구분한다 */
  id: string;
  date: DateKey;
  /** 기록한 시각 (ISO). 같은 날 기록을 이 순서로 보여 준다 */
  createdAt: string;
  /** 착장 사진 */
  imageUrl?: string;
  /** "날씨는 어땠나요?" 칩 하나 (서버 `weather_tag`). 안 골랐으면 null (Issue #97) */
  weather: WeatherTagId | null;
  /** 별점 1~5 정수 (서버 `rating`). 안 눌렀으면 null (Issue #97) */
  rating: number | null;
  /** 추구미 하나 (서버 `aesthetic_id`). 안 골랐으면 null (Issue #97) */
  style: PursuitStyleId | null;
  /** "추가로 기록하고 싶은 내용이 있나요?" */
  memo: string;
  /** 서버 기록의 버전. 고칠 때 함께 보내 다른 곳에서 먼저 고쳤는지 확인한다 (Issue #99, 데모 모드는 없음) */
  version?: number;
};

/** 저장할 때 넘기는 값. id가 없으면 새 기록 */
export type CalendarRecordInput = Omit<CalendarRecord, 'id' | 'createdAt' | 'version'> & {
  id?: string;
  /** 새로 고른 사진 파일 (서버에 올릴 때. 실패해서 다시 저장할 때는 같은 task를 넘긴다) */
  photo?: { file: Blob; task: MediaUploadTask };
};
