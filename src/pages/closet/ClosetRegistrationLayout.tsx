import { useState } from 'react';
import { Outlet } from 'react-router-dom';

export type ClosetRegistrationContext = [
  originalPhoto: File | null,
  setOriginalPhoto: (photo: File | null) => void,
];

/** 분석 원본을 브라우저 history.state에 기록하지 않고 등록 흐름 안에서만 공유한다. */
export default function ClosetRegistrationLayout() {
  const originalPhoto = useState<File | null>(null);
  return <Outlet context={originalPhoto} />;
}
