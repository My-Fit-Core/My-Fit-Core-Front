import { createContext, useContext } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import type { GarmentAnalysisTask } from '@/apis/garmentRegistration';
import type { ServerReview } from '@/hooks/useGarmentAnalysis';
import type { DetectedItem } from '@/mocks/closetPhotoAnalysis';
import type { ClothingClassification, ClothingThickness } from '@/types/clothing';
import type { GarmentReviewSession } from './garmentReview';

type SelectedPhoto = { file: File; previewUrl: string; task?: GarmentAnalysisTask };

export type ReviewItem = Omit<DetectedItem, 'classification'> & {
  classification: ClothingClassification | null;
  thickness: ClothingThickness;
};

type RegistrationAnalysis = { detectedItems: DetectedItem[]; draft: ReviewItem[] | null };

export type ClosetRegistrationContext = {
  serverReview: ServerReview | null;
  garmentReview: GarmentReviewSession | null;
  setServerReview: (result: ServerReview) => void;
  photo: SelectedPhoto | null;
  /** 첫 장을 지금 사진으로, 나머지는 대기열 앞에 넣는다. 대기열은 유지한다 (다른 사진 선택·자르기) */
  selectPhoto: (file: File, rest?: File[]) => void;
  /** 지금 사진과 대기열을 모두 비운다 */
  clearPhoto: () => void;
  /** 여러 장을 골랐을 때 아직 처리하지 않은 사진 수 */
  remainingPhotos: number;
  /** 지금 사진 + 대기열 사진 (분석 전 사진 확인 화면에서 넘기며 본다) */
  photos: File[];
  /** 분석 전에 사진 목록을 바꾼다 (자르기·빼기). 빈 목록이면 사진 선택으로 돌아간다 */
  setPhotos: (files: File[]) => void;
  /** [N장 모두 분석하기]를 눌렀음. 다음 사진은 저장 뒤 자동으로 분석을 이어 간다 */
  analyzeAll: boolean;
  /** 대기열 사진도 지금 올리고 분석을 시작한다 (동의를 확인한 뒤에 부른다) */
  startAnalyzeAll: () => void;

  analysis: RegistrationAnalysis | null;
  setAnalysis: Dispatch<SetStateAction<RegistrationAnalysis | null>>;
};

export const RegistrationContext = createContext<ClosetRegistrationContext | null>(null);

export function useClosetRegistration() {
  const context = useContext(RegistrationContext);
  if (!context) throw new Error('ClosetRegistrationLayout is required');
  return context;
}

export type RegistrationEntryState = {
  fromCloset?: boolean;
  chooseAnotherPhoto?: boolean;
  addKey?: string;
  /** 저장을 마치고 대기열의 다음 사진으로 넘어가는 이동. 화면이 바뀐 뒤 레이아웃이 사진을 바꾼다 */
  nextPhoto?: boolean;
};

/** 대기열에서 미리 시작한 분석. 끝나면(성공·실패 모두) 풀린다 */
export const backgroundRuns = new WeakMap<GarmentAnalysisTask, Promise<void>>();

/** 브라우저 앞으로 가기가 세션에서 끝난 등록 기록을 다시 열지 못하게 한다. */
export const completedRegistrationKeys = new Set<string>();
