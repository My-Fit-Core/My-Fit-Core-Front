import type { Dispatch, SetStateAction } from 'react';

type SelectedPhoto = { file: File; previewUrl: string };

export type ClosetRegistrationContext = {
  photo: SelectedPhoto | null;
  setPhoto: Dispatch<SetStateAction<SelectedPhoto | null>>;
  analysisId: string | null;
  setAnalysisId: Dispatch<SetStateAction<string | null>>;
};

export type RegistrationEntryState = {
  fromCloset?: boolean;
  addKey?: string;
};

/** 브라우저 앞으로 가기가 세션에서 끝난 등록 기록을 다시 열지 못하게 한다. */
export const completedRegistrationKeys = new Set<string>();
