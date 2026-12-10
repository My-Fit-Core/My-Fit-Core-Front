import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { ArchiveItem, ArchiveKind } from '@/apis/archive';
import Icon from '@/components/common/Icon';

type ArchiveCardProps = {
  item: ArchiveItem;
  kind: ArchiveKind;
  onExpiredImage: (expiresAt: number, failedAt: number) => void;
};

export default function ArchiveCard({ item, kind, onExpiredImage }: ArchiveCardProps) {
  const [failedImageUrl, setFailedImageUrl] = useState<string | null>(null);

  if (item.status === 'unavailable') {
    return (
      <article className="min-w-0">
        <p className="flex aspect-[3/4] items-center justify-center bg-gray/15 px-2 text-center text-caption-ko text-black">
          비공개 처리되었습니다
        </p>
      </article>
    );
  }

  const { id, image, author, isPrivate } = item;
  return (
    <article className="min-w-0">
      <Link
        to={`/feed/${encodeURIComponent(id)}`}
        state={{ archiveKind: kind }}
        aria-label={`${isPrivate ? '비공개 게시물' : (author ?? '코디')} 상세 보기`}
        className="block focus-visible:outline-2 focus-visible:outline-offset-2"
      >
        <div className="flex aspect-[3/4] w-full items-center justify-center overflow-hidden bg-gray/15">
          {image && image.url !== failedImageUrl ? (
            <img
              src={image.url}
              alt="코디 이미지"
              className="h-full w-full object-cover"
              onError={() => {
                setFailedImageUrl(image.url);
                const expiry = Date.parse(image.expires_at);
                const failedAt = Date.now();
                if (expiry <= failedAt) onExpiredImage(expiry, failedAt);
              }}
            />
          ) : (
            <span className="text-center text-caption-ko text-black">이미지 준비 중</span>
          )}
        </div>
        {kind === 'likes' && (
          <div className="mt-[6px] flex h-10 items-center gap-1">
            <span className="min-w-0 flex-1 truncate text-caption-ko text-black">
              {author ?? '작성자'}
            </span>
            <span
              aria-hidden="true"
              className="flex h-10 w-8 shrink-0 items-center justify-center min-[375px]:w-11"
            >
              <Icon name="like" size={19} />
            </span>
          </div>
        )}
        {isPrivate && <p className="mt-[6px] text-caption-ko text-black">비공개 게시물</p>}
      </Link>
    </article>
  );
}
