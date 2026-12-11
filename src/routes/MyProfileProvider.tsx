import { useCallback, useRef, useState, type ReactNode } from 'react';
import { apiRequest } from '@/apis/client';
import type { Preference } from '@/apis/aesthetics';
import {
  readAiNoticeStatus,
  type AccountProfile,
  type ProfilePatch,
  type SocialService,
} from '@/apis/profile';
import { MyProfileContext } from '@/hooks/useMyProfile';

export default function MyProfileProvider({
  initial,
  signal,
  children,
}: {
  initial: AccountProfile;
  signal: AbortSignal;
  children: ReactNode;
}) {
  const [account, setAccount] = useState(initial);
  const revision = useRef(0);
  const refreshing = useRef(false);
  const userId = initial.id;
  const refreshAvatar = useCallback(async () => {
    if (refreshing.current || signal.aborted) return;
    refreshing.current = true;
    const started = revision.current;
    try {
      const profile = await apiRequest<AccountProfile>('/me', { userId, signal });
      if (!signal.aborted && profile.id === userId && started === revision.current)
        setAccount((current) => ({ ...current, avatar: profile.avatar }));
    } catch {
      // The avatar keeps its fallback while the editor retains its draft.
    } finally {
      refreshing.current = false;
    }
  }, [signal, userId]);
  async function checkAiNotice(requestSignal: AbortSignal) {
    const request = AbortSignal.any([signal, requestSignal]);
    const profile = await apiRequest<AccountProfile>('/me', { userId, signal: request });
    request.throwIfAborted();
    if (profile?.id !== userId) throw Error('계정이 변경되었습니다.');
    const acceptedAt = readAiNoticeStatus(profile);
    if (acceptedAt === undefined) throw Error('AI 이용 고지 동의 상태를 확인하지 못했어요.');
    // A late GET with null can predate a successful PATCH.
    if (acceptedAt) setAccount((current) => ({ ...current, ai_notice_accepted_at: acceptedAt }));
    return acceptedAt !== null;
  }

  async function save(body: ProfilePatch, requestSignal?: AbortSignal) {
    const request = requestSignal ? AbortSignal.any([signal, requestSignal]) : signal;
    const profile = await apiRequest<AccountProfile>('/me', {
      method: 'PATCH',
      body,
      userId,
      signal: request,
    });
    request.throwIfAborted();
    if (profile?.id !== userId) throw Error('계정이 변경되었습니다.');
    const acceptedAt = body.ai_notice_accepted ? readAiNoticeStatus(profile) : undefined;
    if (body.ai_notice_accepted && !acceptedAt) {
      throw Error('AI 이용 고지 동의 저장을 확인하지 못했어요.');
    }
    if (body.avatar_upload_id !== undefined) revision.current++;
    // PATCH returns a full profile snapshot. Publish only the fields this request wrote.
    setAccount((current) => {
      const next = { ...current };
      if (acceptedAt) next.ai_notice_accepted_at = acceptedAt;
      if (body.display_name !== undefined) next.display_name = profile.display_name;
      if (body.avatar_upload_id !== undefined) next.avatar = profile.avatar;
      if (body.sns_links) {
        next.sns_links = { ...current.sns_links };
        for (const service of Object.keys(body.sns_links) as SocialService[]) {
          next.sns_links[service] = profile.sns_links[service];
        }
      }
      return next;
    });
  }
  function updatePreferences(preferences: Preference[]) {
    signal.throwIfAborted();
    setAccount((current) => ({ ...current, preferences }));
  }
  return (
    <MyProfileContext.Provider
      value={{ account, signal, save, checkAiNotice, refreshAvatar, updatePreferences }}
    >
      {children}
    </MyProfileContext.Provider>
  );
}
