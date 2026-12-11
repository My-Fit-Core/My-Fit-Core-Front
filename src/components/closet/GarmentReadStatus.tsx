import { ApiError } from '@/apis/client';
import ClosetItemScreen from '@/components/closet/ClosetItemScreen';
import ClosetReadStatus from '@/components/closet/ClosetReadStatus';
import type { HeaderOptions } from '@/components/layout/HeaderContext';
import type { useGarmentDetail } from '@/hooks/useGarmentDetail';

export default function GarmentReadStatus({
  read,
  header,
}: {
  read: ReturnType<typeof useGarmentDetail>;
  header: HeaderOptions;
}) {
  const { hasAccount, state, retry } = read;
  const error = state.status === 'error' ? state.error : undefined;
  const status = error instanceof ApiError ? error.status : undefined;

  return (
    <ClosetItemScreen header={header}>
      <div className="mt-7 text-body2-ko">
        {!hasAccount ? (
          <p role="status">로그인하면 의류 정보를 볼 수 있어요.</p>
        ) : status === 404 ? (
          <p role="status">의류를 찾을 수 없어요.</p>
        ) : state.status === 'error' ? (
          <ClosetReadStatus
            error={error}
            message={
              status === 429
                ? '요청이 많아요. 잠시 후 다시 시도해 주세요.'
                : '의류 정보를 불러오지 못했어요.'
            }
            retry={retry}
          />
        ) : (
          <p role="status">의류 정보를 불러오는 중이에요.</p>
        )}
      </div>
    </ClosetItemScreen>
  );
}
