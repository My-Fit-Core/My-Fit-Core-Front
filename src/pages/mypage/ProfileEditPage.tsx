import { type ChangeEvent, type FormEvent, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Button from '@/components/common/Button';
import Icon from '@/components/common/Icon';
import TextField from '@/components/common/TextField';
import MyPageHeader from '@/components/mypage/MyPageHeader';
import ProfileAvatar from '@/components/mypage/ProfileAvatar';
import { getProfile, saveProfileDetails } from '@/mocks/profile';

export default function ProfileEditPage() {
  const navigate = useNavigate();
  const [nickname, setNickname] = useState(() => getProfile().nickname);
  const [avatarUrl, setAvatarUrl] = useState(() => getProfile().avatarUrl);
  const [submitted, setSubmitted] = useState(false);
  const [readingPhoto, setReadingPhoto] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const reader = useRef<FileReader | null>(null);
  const nicknameInvalid = submitted && !nickname.trim();

  useEffect(() => () => reader.current?.abort(), []);

  function selectPhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file) return;

    reader.current?.abort();
    const next = new FileReader();
    reader.current = next;
    setReadingPhoto(true);
    next.onload = () => {
      if (typeof next.result === 'string') setAvatarUrl(next.result);
    };
    next.onloadend = () => {
      if (reader.current === next) setReadingPhoto(false);
    };
    next.readAsDataURL(file);
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitted(true);
    if (!nickname.trim() || readingPhoto) return;

    saveProfileDetails({ nickname: nickname.trim(), avatarUrl });
    navigate('/mypage/profile', { replace: true });
  }

  return (
    <div className="flex min-h-dvh flex-col bg-white">
      <MyPageHeader
        title="프로필 수정"
        onBack={() => navigate('/mypage/profile', { replace: true })}
      />
      <main className="mx-5 flex flex-1 flex-col pt-5 pb-8">
        <form onSubmit={save} className="flex flex-1 flex-col">
          <div className="flex h-[158px] flex-col items-center justify-center gap-2">
            <ProfileAvatar src={avatarUrl} size={88} />
            <input ref={picker} type="file" accept="image/*" hidden onChange={selectPhoto} />
            <button
              type="button"
              className="flex h-11 items-center gap-[7px] text-body2-ko"
              onClick={() => picker.current?.click()}
            >
              <Icon name="camera-add" />
              사진 변경
            </button>
          </div>
          <label className="sr-only" htmlFor="profile-nickname">
            닉네임
          </label>
          <TextField
            id="profile-nickname"
            className="mt-4"
            value={nickname}
            onChange={(event) => setNickname(event.target.value)}
            aria-invalid={nicknameInvalid || undefined}
            aria-describedby={nicknameInvalid ? 'nickname-error' : 'profile-save-hint'}
          />
          {nicknameInvalid && (
            <p id="nickname-error" role="alert" className="mt-2 text-caption-ko text-red-700">
              닉네임을 입력해 주세요.
            </p>
          )}
          <p id="profile-save-hint" className="mt-4 text-caption-ko text-[#66666e]">
            변경한 프로필은 저장 후 반영됩니다.
          </p>
          <Button
            type="submit"
            state="selected"
            aria-pressed={undefined}
            disabled={readingPhoto}
            className="mt-auto"
          >
            저장하기
          </Button>
        </form>
      </main>
    </div>
  );
}
