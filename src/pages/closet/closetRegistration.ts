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
  selectPhoto: (file: File) => void;
  clearPhoto: () => void;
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
};

/** 브라우저 앞으로 가기가 세션에서 끝난 등록 기록을 다시 열지 못하게 한다. */
export const completedRegistrationKeys = new Set<string>();
