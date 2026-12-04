import { useEffect, useState } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import {
  completedRegistrationKeys,
  type ClosetRegistrationContext,
  type RegistrationEntryState,
} from './closetRegistration';

export default function ClosetRegistrationLayout() {
  const { key, state } = useLocation();
  const { addKey } = (state as RegistrationEntryState | null) ?? {};
  const [photo, setPhoto] = useState<ClosetRegistrationContext['photo']>(null);
  const [analysis, setAnalysis] = useState<ClosetRegistrationContext['analysis']>(null);
  const previewUrl = photo?.previewUrl;

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  if (completedRegistrationKeys.has(key) || (addKey && completedRegistrationKeys.has(addKey))) {
    return <Navigate to="/closet" replace />;
  }

  return (
    <Outlet
      context={{ photo, setPhoto, analysis, setAnalysis } satisfies ClosetRegistrationContext}
    />
  );
}
