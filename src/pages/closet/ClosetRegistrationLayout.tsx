import { useContext, useEffect, useState } from 'react';
import { createGarmentAnalysis } from '@/apis/garmentRegistration';
import { MyProfileContext } from '@/hooks/useMyProfile';
import type { ServerReview } from '@/hooks/useGarmentAnalysis';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import {
  completedRegistrationKeys,
  RegistrationContext,
  type ClosetRegistrationContext,
  type RegistrationEntryState,
} from './closetRegistration';

export default function ClosetRegistrationLayout() {
  const live = useContext(MyProfileContext);
  return <RegistrationSession key={live?.account.id ?? 'demo'} userId={live?.account.id} />;
}

function RegistrationSession({ userId }: { userId?: string }) {
  const [serverReview, setServerReview] = useState<ServerReview | null>(null);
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
    if (isCloset) clearPhoto();
  }

  function selectPhoto(file: File) {
    const task = userId ? createGarmentAnalysis(file, userId) : undefined;
    setPhoto({ file, previewUrl: URL.createObjectURL(file), task });
    setServerReview(null);
    setAnalysis(null);
  }

  function clearPhoto() {
    setPhoto(null);
    setServerReview(null);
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
        serverReview,
        setServerReview,
      }}
    >
      <Outlet />
    </RegistrationContext.Provider>
  );
}
