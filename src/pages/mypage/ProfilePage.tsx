import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useHeader } from '@/components/layout/HeaderContext';
import Button from '@/components/common/Button';
import ProfileAvatar from '@/components/mypage/ProfileAvatar';
import { PURSUIT_STYLES } from '@/constants/pursuitStyles';
import { useMyProfile } from '@/hooks/useMyProfile';
import { getPursuitPreferences } from '@/mocks/pursuitPreferences';
import { getHttpUrl } from '@/utils/socialLinks';

export default function ProfilePage() {
  useHeader({ type: 'title', title: '내 프로필', backTo: '/mypage' });

  const navigate = useNavigate();
  const { profile } = useMyProfile();
  const [preferences] = useState(getPursuitPreferences);
  return (
    <main className="min-w-0 pt-4 pb-[max(32px,env(safe-area-inset-bottom,0px))]">
      <section
        aria-label="프로필 요약"
        className="flex min-h-[196px] flex-col items-center justify-center gap-[11px]"
      >
        <ProfileAvatar src={profile.avatarUrl} size={84} />
        <h2 className="max-w-full text-center text-body1-ko font-bold wrap-anywhere text-black">
          {profile.nickname}
        </h2>
        <span className="rounded-full bg-black px-[10px] py-1 text-body1-ko text-white">
          {PURSUIT_STYLES[preferences.primaryStyle]}
        </span>
        {preferences.secondaryStyles.length > 0 && (
          <p className="text-caption-ko text-black">
            보조 추구미 ·{' '}
            {preferences.secondaryStyles.map((style) => PURSUIT_STYLES[style]).join(' · ')}
          </p>
        )}
      </section>
      <Button
        variant="primary"
        size="long"
        state="selected"
        className="mt-[15px]"
        onClick={() => navigate('/mypage/profile/edit', { state: { fromProfile: true } })}
        aria-pressed={undefined}
      >
        프로필 수정
      </Button>
      <section aria-labelledby="social-links-title" className="mt-[52px]">
        <h2 id="social-links-title" className="text-body1-ko font-bold text-black">
          외부 SNS
        </h2>
        <dl className="mt-[10px] space-y-[10px]">
          {profile.socialLinks.map(({ label, url }, index) => {
            const destination = getHttpUrl(url);
            const text = url.replace(/^https?:\/\//i, '');

            return (
              <div key={`${label}-${index}`} className="min-h-[50px] min-w-0">
                <dt className="text-caption-ko text-black/65">{label}</dt>
                <dd className="m-0 text-body2-ko text-black">
                  {destination ? (
                    <a
                      href={destination.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block truncate underline"
                      aria-label={`${label} · ${text}`}
                    >
                      {text}
                    </a>
                  ) : (
                    <span className="block truncate">{text}</span>
                  )}
                </dd>
              </div>
            );
          })}
        </dl>
        <div className="mt-5">
          <Button
            variant="primary"
            size="long"
            state="selected"
            onClick={() => navigate('/mypage/social-links', { state: { fromProfile: true } })}
            aria-pressed={undefined}
          >
            SNS 링크 관리
          </Button>
        </div>
      </section>
    </main>
  );
}
