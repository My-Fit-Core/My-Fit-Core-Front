import type { PursuitStyleId } from '@/constants/pursuitStyles';
import type { WeatherTagId } from '@/constants/weatherTags';

/** 게시물에 쓰인 옷 (내 옷장 아이템과 같은 모양) */
export type FeedItem = {
  id: string;
  imageUrl?: string;
  /** 내 옷장 옷 이름 (따라입기 코디 제목용, 있을 때만) */
  name?: string;
};

/** 피드 게시물 */
export type FeedPost = {
  id: string;
  imageUrl?: string;
  /** 서버 사진 주소의 만료 시각 (데모 예시는 없음, Issue #110) */
  imageExpiresAt?: string;
  /** 사진 세로 ÷ 가로 (벽돌 배치 높이 계산용) */
  imageRatio: number;
  authorName: string;
  /** 게시 시각 (ISO 날짜·시각, 명세 created_at과 같음. 예: '2026-10-06T14:32:00+09:00') */
  createdAt: string;
  /** 서버 게시물은 추구미 목록에 없는 스타일·날씨 미선택이면 없음 */
  style?: PursuitStyleId;
  weather?: WeatherTagId;
  likeCount: number;
  /** 내가 좋아요 했는지 */
  liked: boolean;
  /** 내가 폴더에 저장했는지 */
  saved: boolean;
  items: FeedItem[];
};

/** 피드 한 묶음. nextCursor가 null이면 끝 */
export type FeedPage = { items: FeedPost[]; nextCursor: string | null };

/** 피드 필터 (같은 줄은 하나라도 맞으면, 두 줄은 둘 다 맞아야 보인다. 비어 있으면 전체) */
export type FeedFilter = {
  weathers: WeatherTagId[];
  styles: PursuitStyleId[];
};

/** 내 옷장으로 따라입기 결과 */
export type FollowWearResult =
  | {
      status: 'found';
      /** 찾은 내 옷 (게시물 옷 순서) */
      items: FeedItem[];
      /** 서버 따라입기 작업 id (저장 때 source_mimic_job_id). 데모 모드는 없음 */
      jobId?: string;
    }
  | { status: 'not-found' };

/** 게시물 올리기 */
export type NewFeedPost = {
  imageUrl: string;
  style: PursuitStyleId;
  weather: WeatherTagId;
  itemIds: string[];
  /** 사진 세로/가로 비율 (명세에 아직 없는 값, 백엔드에 요청 필요) */
  imageRatio?: number;
  /** 내용 (선택, 2000자까지, Issue #117) */
  caption: string;
};
