import { useLayoutEffect } from 'react';
import { useNavigate, useNavigationType } from 'react-router-dom';
import {
  getImageExpiry,
  getWearReport,
  toClothingDisplayItem,
  type WearReport,
} from '@/apis/closet';
import ClosetItemCard from '@/components/closet/ClosetItemCard';
import Button from '@/components/common/Button';
import ClosetReadStatus from '@/components/closet/ClosetReadStatus';
import { useHeader } from '@/components/layout/HeaderContext';
import { useClosetRead } from '@/hooks/useClosetRead';
import { getDemoWearReport } from '@/mocks/closetStatistics';
import { demoLogin } from '@/services/auth';

function getReportExpiry({ top, bottom }: WearReport) {
  const cards = [...top.most_worn, ...bottom.most_worn, ...top.least_worn, ...bottom.least_worn];
  return getImageExpiry(cards.map((card) => card.image));
}

export default function StatisticsReportPage() {
  useHeader({ type: 'title', title: '통계 리포트' });
  const navigate = useNavigate();
  const navigationType = useNavigationType();
  const { state, retry, hasAccount } = useClosetRead(getWearReport, getReportExpiry);

  useLayoutEffect(() => {
    if (navigationType !== 'POP') window.scrollTo(0, 0);
  }, [navigationType]);

  function openGarment(id: string) {
    navigate(`/closet/${encodeURIComponent(id)}`, { state: { fromStatistics: true } });
  }

  return (
    <main className="flex min-w-0 flex-col gap-6 pt-3 pb-[max(24px,env(safe-area-inset-bottom,0px))] text-black">
      {demoLogin ? (
        <ReportContent report={getDemoWearReport()} onOpen={openGarment} isDemo />
      ) : !hasAccount ? (
        <p role="status" className="text-body2-ko">
          로그인하면 착용 통계를 볼 수 있어요.
        </p>
      ) : state.status === 'loading' ? (
        <p role="status" className="text-body2-ko">
          착용 통계를 불러오는 중이에요.
        </p>
      ) : state.status === 'error' ? (
        <ClosetReadStatus
          error={state.error}
          message="착용 통계를 불러오지 못했어요."
          retry={retry}
        />
      ) : (
        <ReportContent
          report={state.data}
          onOpen={openGarment}
          onRecord={() => navigate('/calendar')}
        />
      )}
    </main>
  );
}

function ReportContent({
  report,
  onOpen,
  onRecord,
  isDemo,
}: {
  report: WearReport;
  onOpen: (id: string) => void;
  onRecord?: () => void;
  isDemo?: boolean;
}) {
  const {
    period: { start_date: startDate, end_date: endDate },
    top,
    bottom,
  } = report;
  const hasClothing = top.registered_count > 0 || bottom.registered_count > 0;
  const hasWearRecords = [...top.most_worn, ...bottom.most_worn].some(
    ({ wear_count }) => wear_count > 0,
  );

  const sections = [
    {
      id: 'most-worn-tops',
      title: '가장 잘 활용하는 상의',
      items: top.most_worn,
      emptyMessage: '등록된 상의가 없어요.',
    },
    {
      id: 'most-worn-bottoms',
      title: '가장 잘 활용하는 하의',
      items: bottom.most_worn,
      emptyMessage: '등록된 하의가 없어요.',
    },
    {
      id: 'least-worn-tops',
      title: '가장 적게 입은 상의',
      items: top.least_worn,
      emptyMessage: '등록된 상의가 없어요.',
    },
    {
      id: 'least-worn-bottoms',
      title: '가장 적게 입은 하의',
      items: bottom.least_worn,
      emptyMessage: '등록된 하의가 없어요.',
    },
  ];

  return (
    <>
      <div className="grid gap-1.5">
        <h2 className="text-subheading1-ko">나의 옷장 활용도</h2>
        <p className="text-body2-ko text-black/60">최근 한 달간의 착용 기록을 분석했어요.</p>
        <p className="text-caption-ko text-black/60">
          <time dateTime={startDate}>{startDate.replaceAll('-', '.')}</time>
          {' ~ '}
          <time dateTime={endDate}>{endDate.replaceAll('-', '.')}</time>
          {isDemo && ' · 예시 데이터'}
        </p>
      </div>
      {!hasClothing && <p className="text-body2-ko text-black/60">등록된 상의와 하의가 없어요.</p>}
      {hasClothing && !hasWearRecords && (
        <div className="grid gap-3">
          <p className="text-body2-ko text-black/60">이 기간에 상의·하의 착용 기록이 없어요.</p>
          {onRecord && <Button onClick={onRecord}>착장 기록하러 가기</Button>}
        </div>
      )}
      {/* 기록이 0건이면 모든 옷이 0회라 순위가 의미 없어 목록을 숨긴다 */}
      {hasWearRecords &&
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
                {items.map(({ garment_id, wear_count, ...card }) => (
                  <ClosetItemCard
                    key={garment_id}
                    item={toClothingDisplayItem({ id: garment_id, ...card })}
                    mode="statistics"
                    wearCount={wear_count}
                    onOpen={onOpen}
                  />
                ))}
              </div>
            )}
          </section>
        ))}
    </>
  );
}
