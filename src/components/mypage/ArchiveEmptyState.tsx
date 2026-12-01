import { useState } from 'react';
import likesEmptyImage from '@/assets/images/mypage/likes-empty.png';
import postsEmptyImage from '@/assets/images/mypage/posts-empty.png';
import type { ArchiveKind } from '@/mocks/archive';

type ArchiveEmptyStateProps = { kind: ArchiveKind };

export default function ArchiveEmptyState({ kind }: ArchiveEmptyStateProps) {
  const [failedImage, setFailedImage] = useState<string | null>(null);
  const image = kind === 'likes' ? likesEmptyImage : postsEmptyImage;
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-5 text-center">
      <div className="aspect-square w-full max-w-[214px] overflow-hidden rounded-[54px]">
        {failedImage === image ? (
          <div className="flex h-full items-center justify-center bg-[#f5f6f7] text-caption-ko text-[#85858a]">
            이미지 준비 중
          </div>
        ) : (
          <img
            src={image}
            alt=""
            width={214}
            height={214}
            className="h-full w-full object-cover"
            onError={() => setFailedImage(image)}
          />
        )}
      </div>
      <p className="mt-3 text-body1-ko text-black">
        {kind === 'likes' ? '아직 좋아요한 코디가 없어요' : '아직 올린 게시물이 없어요'}
      </p>
    </div>
  );
}
