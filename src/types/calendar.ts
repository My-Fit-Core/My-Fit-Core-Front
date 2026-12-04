/** 'YYYY-MM-DD' 형식의 날짜 */
export type DateKey = string;

/** 하루의 OOTD 기록 (하루 한 장) */
export type CalendarRecord = {
  date: DateKey;
  /** 착장 사진 */
  imageUrl?: string;
  /** "날씨는 어땠나요?" */
  weather: string;
  /** 별점 0~5 */
  rating: number;
  /** "추가로 기록하고 싶은 내용이 있나요?" */
  memo: string;
};
