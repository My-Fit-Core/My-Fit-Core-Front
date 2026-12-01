import { useNavigate, useSearchParams } from 'react-router-dom';
import ArchiveCard from '@/components/mypage/ArchiveCard';
import ArchiveEmptyState from '@/components/mypage/ArchiveEmptyState';
import MyPageHeader from '@/components/mypage/MyPageHeader';
import { getArchiveItems, type ArchiveKind } from '@/mocks/archive';

type ArchivePageProps = { kind: ArchiveKind };

export default function ArchivePage({ kind }: ArchivePageProps) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const isEmpty = import.meta.env.DEV && searchParams.get('empty') === '1';
  const items = isEmpty ? [] : getArchiveItems(kind);
  const simulateImageError = import.meta.env.DEV && searchParams.get('image-error') === '1';
  const title = kind === 'likes' ? '좋아요한 코디' : '내가 올린 게시물';
  return (
    <div className="flex min-h-dvh min-w-0 flex-col bg-white">
      <MyPageHeader title={title} onBack={() => navigate('/mypage')} />
      <main className="mx-5 flex min-w-0 flex-1 flex-col pt-[23px] pb-[max(32px,env(safe-area-inset-bottom,0px))]">
        {items.length === 0 ? (
          <ArchiveEmptyState kind={kind} />
        ) : (
          <div className="grid grid-cols-2 gap-x-[15px] gap-y-4" aria-label={`${title} 목록`}>
            {items.map((item, index) => (
              <ArchiveCard
                key={item.id}
                item={
                  simulateImageError && index === 0
                    ? { ...item, imageUrl: '/missing-archive-image.png' }
                    : item
                }
                liked={kind === 'likes'}
              />
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
