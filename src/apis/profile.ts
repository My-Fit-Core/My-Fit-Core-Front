import type { Preference } from '@/apis/aesthetics';

export const socialServices = {
  instagram: '인스타그램',
  blog: '블로그',
  youtube: '유튜브',
} as const;
export type SocialService = keyof typeof socialServices;
export type SocialLinks = Record<SocialService, string | null>;

export type AccountProfile = {
  id: string;
  onboarding_completed: boolean;
  ai_notice_accepted_at: string | null;
  preferences: Preference[];
  display_name: string | null;
  avatar: { url: string; expires_at: string } | null;
  sns_links: SocialLinks;
  /** 사용자 시간대 (IANA, 예: Asia/Seoul). 홈 추천의 "오늘"을 서버와 같은 기준으로 잡는다 (PR #109 리뷰) */
  timezone?: string;
};

export type ProfilePatch = {
  ai_notice_accepted?: true;
  display_name?: string;
  avatar_upload_id?: string | null;
  sns_links?: Partial<SocialLinks>;
};

/** A missing or invalid timestamp must be confirmed with the server. */
export function readAiNoticeStatus(profile: AccountProfile) {
  const acceptedAt = profile.ai_notice_accepted_at;
  if (acceptedAt === null) return null;
  if (typeof acceptedAt === 'string' && Number.isFinite(Date.parse(acceptedAt))) return acceptedAt;
  return undefined;
}
