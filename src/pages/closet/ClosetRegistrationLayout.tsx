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
  const { addKey } = (state as RegistrationEntryState | null) ?? {};
  const [photo, setPhoto] = useState<ClosetRegistrationContext['photo']>(null);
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

  function selectPhoto(file: File) {
    if (garmentReview?.getSnapshot().confirm) return;
    const task = userId ? createGarmentAnalysis(file, userId) : undefined;
    setPhoto({ file, previewUrl: URL.createObjectURL(file), task });
    setGarmentReview(null);
    setAnalysis(null);
  }

  function clearPhoto() {
    setPhoto(null);
    setGarmentReview(null);
    setAnalysis(null);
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
