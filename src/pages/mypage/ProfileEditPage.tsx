import { type ChangeEvent, type FormEvent, useEffect, useRef, useState } from 'react';
import Button from '@/components/common/Button';
import Icon from '@/components/common/Icon';
import TextField from '@/components/common/TextField';
import ProfileAvatar from '@/components/mypage/ProfileAvatar';
import { useProfileSave } from '@/hooks/useProfileSave';
import { useMyProfile } from '@/hooks/useMyProfile';
import {
  createMediaUploadTask,
  uploadMedia,
  checkPhoto,
  PHOTO_TYPES,
  type MediaUploadTask,
} from '@/apis/upload';
import type { ProfilePatch } from '@/apis/profile';
import { saveProfileDetails } from '@/mocks/profile';

export default function ProfileEditPage() {
  const { profile, live } = useMyProfile();
  const { saving, error, submit } = useProfileSave('프로필 수정');
  const [originalName] = useState(profile.nickname);
  const [nickname, setNickname] = useState(originalName);
  const [photo, setPhoto] = useState<{
    preview: string;
    file: File;
    task: MediaUploadTask;
    completedId?: string;
  } | null>();
  const avatarUrl = photo === undefined ? profile.avatarUrl : (photo?.preview ?? null);
  const [submitted, setSubmitted] = useState(false);
  const [readingPhoto, setReadingPhoto] = useState(false);
  const [photoError, setPhotoError] = useState('');
  const picker = useRef<HTMLInputElement>(null);
  const reader = useRef<FileReader | null>(null);
  const name = nickname.trim();
  const invalidName = !name || [...name].length > 50;
  const nicknameInvalid = submitted && invalidName;

  useEffect(
    () => () => {
      const pending = reader.current;
      reader.current = null;
      pending?.abort();
    },
    [],
  );

  function selectPhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file) return;

    const previous = reader.current;
    reader.current = null;
    previous?.abort();
    setPhotoError('');

    try {
      checkPhoto(file);
    } catch (cause) {
      setReadingPhoto(false);
      setPhotoError(cause instanceof Error ? cause.message : '이미지 파일을 선택해 주세요.');
      return;
    }

    const next = new FileReader();
    reader.current = next;
    setReadingPhoto(true);

    function finish(result: string | null) {
      if (reader.current !== next) return;
      reader.current = null;
      setReadingPhoto(false);
      if (result) {
        setPhoto({ preview: result, file: file!, task: createMediaUploadTask() });
      } else {
        setPhotoError('사진을 읽을 수 없습니다. 다른 이미지 파일을 선택해 주세요.');
      }
    }

    next.onload = async () => {
      if (reader.current !== next) return;
      const result = next.result;
      if (typeof result !== 'string') {
        finish(null);
        return;
      }

      const image = new Image();
      image.src = result;
      try {
        await image.decode();
        finish(result);
      } catch {
        finish(null);
      }
    };
    next.onerror = next.onabort = () => finish(null);
    try {
      next.readAsDataURL(file);
    } catch {
      finish(null);
    }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitted(true);
    if (invalidName || reader.current || saving) return;
    void submit(async () => {
      if (!live) {
        saveProfileDetails({ nickname: name, avatarUrl });
        return;
      }
      const patch: ProfilePatch = {};
      if (name !== originalName) patch.display_name = name;
      if (photo) {
        photo.completedId ??= await uploadMedia(
          'avatar',
          photo.file,
          photo.task,
          live.signal,
          live.account.id,
        );
        patch.avatar_upload_id = photo.completedId;
      } else if (photo === null && profile.avatarUrl) patch.avatar_upload_id = null;
      if (Object.keys(patch).length) await live.save(patch);
    });
  }

  return (
    <main className="flex min-h-[calc(100dvh-100px)] min-w-0 flex-col pt-5 pb-[max(32px,env(safe-area-inset-bottom,0px))]">
      <form onSubmit={save} className="flex min-w-0 flex-1 flex-col">
        <div className="flex h-[158px] flex-col items-center justify-center gap-2">
          <ProfileAvatar src={avatarUrl} size={88} />
          <input
            ref={picker}
            type="file"
            accept={PHOTO_TYPES.join(',')}
            disabled={saving}
            hidden
            onChange={selectPhoto}
          />
          <div className="flex gap-4">
            <button
              disabled={saving}
              type="button"
              className="flex h-11 items-center gap-[7px] text-body2-ko text-black"
              aria-describedby={photoError ? 'profile-photo-error' : undefined}
              onClick={() => picker.current?.click()}
            >
              <Icon name="camera-add" />
              사진 변경
            </button>
            {avatarUrl && (
              <button
                type="button"
                disabled={saving || readingPhoto}
                className="h-11 text-body2-ko text-black"
                onClick={() => setPhoto(null)}
              >
                사진 삭제
              </button>
            )}
          </div>
        </div>
        {photoError && (
          <p
            id="profile-photo-error"
            role="alert"
            className="text-center text-caption-ko font-medium text-[#b91c1c]"
          >
            {photoError}
          </p>
        )}
        <label className="sr-only" htmlFor="profile-nickname">
          닉네임
        </label>
        <TextField
          id="profile-nickname"
          className="mt-4"
          disabled={saving}
          value={nickname}
          onChange={(event) => setNickname(event.target.value)}
          aria-invalid={nicknameInvalid || undefined}
          aria-describedby={nicknameInvalid ? 'nickname-error' : 'profile-save-hint'}
        />
        {nicknameInvalid && (
          <p
            id="nickname-error"
            role="alert"
            className="mt-2 text-caption-ko font-medium text-[#b91c1c]"
          >
            닉네임을 1~50자로 입력해 주세요.
          </p>
        )}
        <p id="profile-save-hint" className="mt-4 mb-6 text-caption-ko text-black/65">
          변경한 프로필은 저장 후 반영됩니다.
        </p>
        {error && (
          <p role="alert" className="mt-2 text-caption-ko font-medium text-error">
            {error}
          </p>
        )}
        <Button
          type="submit"
          state="selected"
          aria-pressed={undefined}
          disabled={readingPhoto || saving}
          className="mt-auto"
        >
          저장하기
        </Button>
      </form>
    </main>
  );
}
