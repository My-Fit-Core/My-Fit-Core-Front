import { auth } from '@/services/auth';
import { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useHeader } from '@/components/layout/HeaderContext';
import Icon from '@/components/common/Icon';
import AccountConfirmationDialog, {
  type AccountIntent,
} from '@/components/mypage/AccountConfirmationDialog';
import MyPageMenuRow from '@/components/mypage/MyPageMenuRow';
import ProfileAvatar from '@/components/mypage/ProfileAvatar';
import AestheticsStatus from '@/components/mypage/AestheticsStatus';
import { useAesthetics } from '@/hooks/useAesthetics';
import { useMyProfile } from '@/hooks/useMyProfile';

export default function MyPage() {
  useHeader({ type: 'title', title: '마이페이지', backTo: '/home' });

  const navigate = useNavigate();
  const { profile } = useMyProfile();
  const { main, secondary } = useAesthetics();
  const [accountIntent, setAccountIntent] = useState<AccountIntent | null>(null);
  const submittingRef = useRef(false);

  async function handleAccountConfirm() {
    if (submittingRef.current) return;
    submittingRef.current = true;
    if (auth && accountIntent === 'logout') {
      try {
        const { error } = await auth.signOut({ scope: 'local' });
        if (error) throw error;
      } catch {
        submittingRef.current = false;
        window.alert('로그아웃에 실패했습니다. 다시 시도하세요.');
        return;
      }
    }
    if (auth && accountIntent === 'withdrawal') {
      submittingRef.current = false;
      setAccountIntent(null);
      window.alert('계정 탈퇴는 준비 중입니다.');
      return;
    }
    setAccountIntent(null);
    navigate('/login');
  }
  return (
    <>
      <main className="min-w-0 flex-1 pb-[max(24px,env(safe-area-inset-bottom,0px))] pt-2">
        <Link
          to="/mypage/profile"
          className="flex min-h-[126px] items-center gap-[14px] rounded-[18px] bg-pink/20 p-4"
        >
          <ProfileAvatar src={profile.avatarUrl} size={60} />
          <span className="flex min-w-0 flex-1 flex-col gap-[5px]">
            <strong className="text-subheading1-ko font-bold wrap-anywhere text-black">
              {profile.nickname}
            </strong>
            {main && (
              <span className="truncate text-caption-ko text-black">
                대표 추구미 · {main.display_name}
              </span>
            )}
            <span className="flex items-center gap-1 text-body2-ko text-black">
              내 프로필 보기
              <Icon name="prev" size={12} className="shrink-0 rotate-180" />
            </span>
          </span>
        </Link>
        <section aria-labelledby="my-styles-title" className="mt-4">
          <div className="flex min-h-11 items-center justify-between gap-2">
            <h2 id="my-styles-title" className="text-body1-ko font-bold text-black">
              나의 추구미
            </h2>
            <Link
              to="/mypage/styles"
              className="inline-flex shrink-0 items-center gap-1 text-body2-ko text-black"
            >
              관리하기
              <Icon name="prev" size={12} className="shrink-0 rotate-180" />
            </Link>
          </div>
          <AestheticsStatus />
          <div className="flex flex-wrap gap-2 py-1">
            {main && (
              <span className="rounded-full bg-black px-[10px] py-1 text-body1-ko text-white">
                {main.display_name}
              </span>
            )}
            {secondary.map((style) => (
              <span
                key={style.id}
                className="rounded-full border border-gray/30 px-[10px] py-1 text-body1-ko text-black"
              >
                {style.display_name}
              </span>
            ))}
          </div>
          <p className="mt-2 text-caption-ko text-black">대표 1개 · 보조 최대 2개</p>
        </section>
        <div className="my-4 h-px bg-gray/40" />
        <section aria-labelledby="archive-title">
          <h2 id="archive-title" className="text-body1-ko font-bold text-black">
            아카이브
          </h2>
          <div className="mt-[6px]">
            <MyPageMenuRow icon="like" label="좋아요한 코디" to="/mypage/likes" />
            <MyPageMenuRow icon="archive" label="내가 올린 게시물" to="/mypage/posts" />
            <MyPageMenuRow icon="closet" label="통계 리포트" to="/mypage/statistics" />
          </div>
        </section>
        <div className="my-4 h-px bg-gray/40" />
        <section aria-labelledby="settings-title">
          <h2 id="settings-title" className="text-body1-ko font-bold text-black">
            설정
          </h2>
          <div className="mt-[6px]">
            <MyPageMenuRow
              icon="logout"
              label="로그아웃"
              description="현재 계정에서 로그아웃"
              onClick={() => setAccountIntent('logout')}
            />
            <MyPageMenuRow
              icon="delete"
              label="회원탈퇴"
              description="탈퇴 전 안내를 확인하세요"
              onClick={() => setAccountIntent('withdrawal')}
            />
          </div>
        </section>
      </main>
      <AccountConfirmationDialog
        intent={accountIntent ?? 'logout'}
        open={accountIntent !== null}
        onCancel={() => setAccountIntent(null)}
        onConfirm={handleAccountConfirm}
      />
    </>
  );
}
