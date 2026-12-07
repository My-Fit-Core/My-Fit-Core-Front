import { useLayoutEffect } from 'react';
import { useNavigate, useNavigationType } from 'react-router-dom';
import ClosetItemCard from '@/components/closet/ClosetItemCard';
import { useHeader } from '@/components/layout/HeaderContext';
import { getClosetStatistics } from '@/mocks/closetStatistics';

export default function StatisticsReportPage() {
  useHeader({ type: 'title', title: '통계 리포트' });
  const navigate = useNavigate();
  const navigationType = useNavigationType();
  const { startDate, endDate, hasClothing, hasWearRecords, tops, bottoms } = getClosetStatistics();

  useLayoutEffect(() => {
    if (navigationType !== 'POP') window.scrollTo(0, 0);
  }, [navigationType]);

  function handleOpen(id: string) {
    navigate(`/closet/${encodeURIComponent(id)}`, { state: { fromStatistics: true } });
  }

  const sections = [
    {
      id: 'most-worn-tops',
      title: '가장 잘 활용하는 상의',
      items: tops.most,
      emptyMessage: '이 기간에 입은 상의가 없어요.',
    },
    {
      id: 'most-worn-bottoms',
      title: '가장 잘 활용하는 하의',
      items: bottoms.most,
      emptyMessage: '이 기간에 입은 하의가 없어요.',
    },
    {
      id: 'least-worn-tops',
      title: '가장 적게 입은 상의',
      items: tops.least,
      emptyMessage: '이 목록에 표시할 상의가 없어요.',
    },
    {
      id: 'least-worn-bottoms',
      title: '가장 적게 입은 하의',
      items: bottoms.least,
      emptyMessage: '이 목록에 표시할 하의가 없어요.',
    },
  ];

  return (
    <main className="flex min-w-0 flex-col gap-6 pt-3 pb-[max(24px,env(safe-area-inset-bottom,0px))] text-black">
      <div className="grid gap-1.5">
        <h2 className="text-subheading1-ko">나의 옷장 활용도</h2>
        <p className="text-body2-ko text-black/60">최근 한 달간의 착용 기록을 분석했어요.</p>
        <p className="text-caption-ko text-black/60">
          <time dateTime={startDate}>{startDate.replaceAll('-', '.')}</time>
          {' ~ '}
          <time dateTime={endDate}>{endDate.replaceAll('-', '.')}</time>
          {' · 예시 데이터'}
        </p>
      </div>
      {!hasClothing && <p className="text-body2-ko text-black/60">등록된 상의와 하의가 없어요.</p>}
      {hasClothing && !hasWearRecords && (
        <p className="text-body2-ko text-black/60">이 기간에 상의·하의 착용 기록이 없어요.</p>
      )}
      {hasClothing &&
        sections.map(({ id, title, items, emptyMessage }) => (
          <section
            key={id}
            aria-labelledby={id}
            className={
              id === 'least-worn-tops' ? 'grid gap-3 border-t border-gray/40 pt-6' : 'grid gap-3'
            }
          >
            <h3 id={id} className="text-body1-ko font-normal">
              {title}
            </h3>
            {items.length === 0 ? (
              <p className="text-body2-ko text-black/60">{emptyMessage}</p>
            ) : (
              <div className="grid grid-cols-3 items-start gap-3">
                {items.map(({ item, wearCount }) => (
                  <ClosetItemCard
                    key={item.id}
                    item={item}
                    mode="statistics"
                    wearCount={wearCount}
                    onOpen={handleOpen}
                  />
                ))}
              </div>
            )}
          </section>
        ))}
    </main>
  );
}
