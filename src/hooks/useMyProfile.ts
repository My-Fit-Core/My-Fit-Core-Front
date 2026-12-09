import { createContext, useContext } from 'react';
import {
  socialServices,
  type AccountProfile,
  type ProfilePatch,
  type SocialService,
} from '@/apis/profile';
import { getProfile } from '@/mocks/profile';

export const MyProfileContext = createContext<{
  account: AccountProfile;
  signal: AbortSignal;
  save: (patch: ProfilePatch) => Promise<void>;
  refreshAvatar: () => void;
} | null>(null);

export function useMyProfile() {
  const live = useContext(MyProfileContext);
  if (!live) return { live, profile: getProfile() };
  const { account } = live;
  return {
    live,
    profile: {
      nickname: account.display_name ?? '',
      avatarUrl: account.avatar?.url ?? null,
      socialLinks: (Object.keys(socialServices) as SocialService[]).flatMap((service) => {
        const url = account.sns_links?.[service];
        return url ? [{ label: socialServices[service], url }] : [];
      }),
    },
  };
}
