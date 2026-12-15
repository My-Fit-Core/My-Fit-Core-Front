import { useContext, useEffect, useState } from 'react';
import { createGarmentAnalysis } from '@/apis/garmentRegistration';
import { MyProfileContext } from '@/hooks/useMyProfile';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import {
  completedRegistrationKeys,
  RegistrationContext,
  type ClosetRegistrationContext,
  type RegistrationEntryState,
} from './closetRegistration';
import { createGarmentReview, type GarmentReviewSession } from './garmentReview';

export default function ClosetRegistrationLayout() {
  const live = useContext(MyProfileContext);
  return <RegistrationSession key={live?.account.id ?? 'demo'} userId={live?.account.id} />;
}

function RegistrationSession({ userId }: { userId?: string }) {
  const [garmentReview, setGarmentReview] = useState<GarmentReviewSession | null>(null);
  const { key, pathname, state } = useLocation();
  const { addKey, nextPhoto: advance } = (state as RegistrationEntryState | null) ?? {};
  const [advancedKey, setAdvancedKey] = useState<string | null>(null);
  const [photo, setPhoto] = useState<ClosetRegistrationContext['photo']>(null);
  const [queue, setQueue] = useState<File[]>([]);
  const [analysis, setAnalysis] = useState<ClosetRegistrationContext['analysis']>(null);
  const isCloset = pathname.replace(/\/+$/, '').toLowerCase() === '/closet';
  const [wasCloset, setWasCloset] = useState(isCloset);
  const previewUrl = photo?.previewUrl;

  // The closet and registration routes share this layout. Returning to the list ends the session.
  if (isCloset !== wasCloset) {
    setWasCloset(isCloset);
    // A browser Back can reach the closet before the confirm response arrives.
    if (isCloset && !garmentReview?.getSnapshot().confirm) clearPhoto();
  }

  function showPhoto(file: File) {
    const task = userId ? createGarmentAnalysis(file, userId) : undefined;
    setPhoto({ file, previewUrl: URL.createObjectURL(file), task });
    setGarmentReview(null);
    setAnalysis(null);
  }

  function selectPhoto(file: File, rest: File[] = []) {
    if (garmentReview?.getSnapshot().confirm) return;
    showPhoto(file);
    if (rest.length) setQueue((current) => [...rest, ...current]);
  }

  function clearPhoto() {
    setPhoto(null);
    setQueue([]);
    setGarmentReview(null);
    setAnalysis(null);
  }

  // 검수 화면이 먼저 사진이 바뀐 것을 보면 이전 화면으로 되돌아가므로, 분석 화면으로 옮긴 뒤 바꾼다.
  if (advance && advancedKey !== key) {
    setAdvancedKey(key);
    const [next, ...rest] = queue;
    if (next) {
      showPhoto(next);
      setQueue(rest);
    } else clearPhoto();
  }

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  if (
    !isCloset &&
    (completedRegistrationKeys.has(key) || (addKey && completedRegistrationKeys.has(addKey)))
  ) {
    return <Navigate to="/closet" replace />;
  }

  return (
    <RegistrationContext.Provider
      value={{
        photo,
        selectPhoto,
        clearPhoto,
        remainingPhotos: queue.length,
        analysis,
        setAnalysis,
        serverReview: garmentReview?.result ?? null,
        garmentReview,
        setServerReview: (result) => {
          if (result.userId !== userId) return;
          setGarmentReview((current) =>
            current?.result.batchId === result.batchId && current.result.jobId === result.jobId
              ? current
              : createGarmentReview(result),
          );
        },
      }}
    >
      <Outlet />
    </RegistrationContext.Provider>
  );
}
