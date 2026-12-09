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
  display_name: string | null;
  avatar: { url: string; expires_at: string } | null;
  sns_links: SocialLinks;
};

export type ProfilePatch = {
  display_name?: string;
  avatar_upload_id?: string | null;
  sns_links?: Partial<SocialLinks>;
};
