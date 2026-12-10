import { createContext } from 'react';
import type { Preference } from '@/apis/aesthetics';

export type AccountProfile = {
  id: string;
  onboarding_completed: boolean;
  preferences: Preference[];
};

export const AccountProfileContext = createContext<{
  profile: AccountProfile;
  signal: AbortSignal;
} | null>(null);

export const RefreshAccountProfileContext = createContext<() => void>(() => {});
