import { useEffect, useRef, useState, useContext } from 'react';
import { MyProfileContext } from '@/hooks/useMyProfile';
import Icon from '@/components/common/Icon';

type ProfileAvatarProps = { src: string | null; size: 60 | 84 | 88 };

export default function ProfileAvatar({ src, size }: ProfileAvatarProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const live = useContext(MyProfileContext);
  const avatar = live?.account.avatar;
  const refresh = live?.refreshAvatar;
  const retried = useRef(false);
  const expires = avatar && src === avatar.url ? Date.parse(avatar.expires_at) : undefined;
  useEffect(() => {
    if (expires === undefined || !Number.isFinite(expires) || !refresh) return;
    const delay = expires - Date.now();
    if (delay <= 0 && retried.current) return;
    const timer = setTimeout(
      () => {
        retried.current = true;
        refresh();
      },
      Math.max(0, delay),
    );
    return () => clearTimeout(timer);
  }, [expires, refresh]);
  const showImage = Boolean(src && src !== failedSrc);
  return (
    <span
      aria-label={showImage ? '프로필 사진' : '기본 프로필 이미지'}
      role="img"
      className="flex shrink-0 items-center justify-center overflow-hidden rounded-full border border-pink bg-pink/20"
      style={{ width: size, height: size }}
    >
      {showImage ? (
        <img
          src={src ?? undefined}
          alt=""
          className="h-full w-full object-cover"
          onLoad={() => {
            if (expires === undefined || expires > Date.now()) retried.current = false;
          }}
          onError={() => {
            setFailedSrc(src);
            if (avatar && src === avatar.url && !retried.current) {
              retried.current = true;
              refresh?.();
            }
          }}
        />
      ) : (
        <Icon name="profile" />
      )}
    </span>
  );
}
