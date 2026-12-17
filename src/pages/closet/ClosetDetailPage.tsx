import { useRef, useState, type ReactNode } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { ApiError, createIdempotencyKey } from '@/apis/client';
import { deleteGarment, isGarmentId } from '@/apis/closet';
import ClosetItemScreen, { ClosetItemUnavailable } from '@/components/closet/ClosetItemScreen';
import GarmentReadStatus from '@/components/closet/GarmentReadStatus';
import ClothingImage from '@/components/closet/ClothingImage';
import DeleteClothingDialog from '@/components/closet/DeleteClothingDialog';
import Button from '@/components/common/Button';
import {
  CLOTHING_CATEGORIES,
  getClothingCategoryLabel,
  getClothingSubcategoryLabel,
} from '@/constants/clothingCategories';
import { useGarmentDetail } from '@/hooks/useGarmentDetail';
import { useGarmentMutationOptions } from '@/hooks/useGarmentMutationOptions';
import { deleteClosetItem, getClosetItemById } from '@/mocks/closetItems';
import { demoLogin } from '@/services/auth';
import type { ClothingDisplayItem } from '@/types/clothing';
import {
  garmentMutationError,
  isUncertainGarmentMutation,
  toGarmentDetailItem,
} from '@/utils/garmentDetails';

function ClothingDetailInfoRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid min-w-0 gap-2">
      <dt className="text-body2-ko text-black/60">{label}</dt>
      <dd className="text-body1-ko leading-[1.45] wrap-anywhere whitespace-pre-wrap">{children}</dd>
    </div>
  );
}

export function ClothingDetail({
  actionsOnly = false,
  item,
  returnToList,
}: {
  actionsOnly?: boolean;
  item: ClothingDisplayItem;
  returnToList: () => void;
}) {
  const navigate = useNavigate();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string>();
  const deleting = useRef(false);
  const deleteAttempt = useRef<{ key: string; uncertain: boolean } | null>(null);
  const getOptions = useGarmentMutationOptions();
  const { category } = item.classification;
  const supportsThickness =
    Object.hasOwn(CLOTHING_CATEGORIES, category) && CLOTHING_CATEGORIES[category].supportsThickness;

  async function handleDelete() {
    if (deleting.current) return;
    if (demoLogin) {
      deleting.current = deleteClosetItem(item.id);
      if (deleting.current) {
        if (actionsOnly) setIsDialogOpen(false);
        returnToList();
      }
      return;
    }

    const options = getOptions();
    if (!options || !isGarmentId(item.id)) return;
    const attempt = (deleteAttempt.current ??= {
      key: createIdempotencyKey(),
      uncertain: false,
    });
    deleting.current = true;
    setIsDeleting(true);
    setDeleteError(undefined);
    let confirmed = false;
    try {
      await deleteGarment(item.id, { ...options, idempotencyKey: attempt.key });
      options.signal.throwIfAborted();
      confirmed = true;
      if (actionsOnly) setIsDialogOpen(false);
      returnToList();
    } catch (error) {
      if (options.signal.aborted) return;
      if (isUncertainGarmentMutation(error)) {
        attempt.uncertain = true;
        setDeleteError('삭제 결과를 확인하지 못했어요. 같은 요청으로 다시 시도할 수 있어요.');
      } else if (error instanceof ApiError && error.status === 404 && attempt.uncertain) {
        setDeleteError(
          '의류를 다시 찾을 수 없어요. 이전 삭제 요청이 처리됐는지 확인하지 못했어요.',
        );
      } else {
        setDeleteError(garmentMutationError(error, '삭제'));
      }
    } finally {
      if (!confirmed && !options.signal.aborted) {
        deleting.current = false;
        setIsDeleting(false);
      }
    }
  }

  const dialog = isDialogOpen && (
    <DeleteClothingDialog
      pending={isDeleting}
      error={deleteError}
      onClose={() => {
        if (!deleting.current) setIsDialogOpen(false);
      }}
      onDelete={handleDelete}
    />
  );
  // Home의 정보 패널에서도 같은 삭제 확인과 오류 처리를 쓴다.
  if (actionsOnly)
    return (
      <>
        <button
          type="button"
          className="min-h-9 px-2 text-caption-ko"
          onClick={() =>
            navigate('/closet/' + encodeURIComponent(item.id) + '/edit', {
              state: { fromDetail: true },
            })
          }
        >
          수정
        </button>
        <button
          type="button"
          className="min-h-9 px-2 text-caption-ko text-black/60"
          onClick={() => setIsDialogOpen(true)}
        >
          삭제
        </button>
        {dialog}
      </>
    );
  return (
    <ClosetItemScreen
      header={{
        type: 'back-only',
        onBack: returnToList,
        right: { variant: 'destructive-text', label: '삭제', onClick: () => setIsDialogOpen(true) },
      }}
    >
      <h1 className="sr-only">의류 상세 정보</h1>
      <ClothingImage
        key={item.imageUrl}
        src={item.imageUrl}
        label="누끼 이미지"
        className="mt-7 aspect-[335/260] max-h-[260px] w-full rounded-[18px]"
      />
      <dl className="mt-7 grid gap-5">
        <ClothingDetailInfoRow label="이름">{item.name}</ClothingDetailInfoRow>
        <ClothingDetailInfoRow label="카테고리">
          {getClothingCategoryLabel(category)}
          {item.classification.subcategory &&
            ` > ${getClothingSubcategoryLabel(item.classification)}`}
        </ClothingDetailInfoRow>
        {supportsThickness && (
          <ClothingDetailInfoRow label="두께">
            {item.thickness ? (
              <span className="inline-flex h-7 items-center rounded-full border border-gray/30 px-2.5 text-black">
                {item.thickness}
              </span>
            ) : (
              '미설정'
            )}
          </ClothingDetailInfoRow>
        )}
        <ClothingDetailInfoRow label="비고">
          {item.memo || '등록된 메모가 없어요'}
        </ClothingDetailInfoRow>
      </dl>
      <div className="mt-auto pt-8">
        <Button
          state="selected"
          aria-pressed={undefined}
          onClick={() =>
            navigate(`/closet/${encodeURIComponent(item.id)}/edit`, {
              state: { fromDetail: true },
            })
          }
        >
          수정하기
        </Button>
      </div>
      {dialog}
    </ClosetItemScreen>
  );
}

function ServerClothingDetail({
  itemId,
  returnToList,
}: {
  itemId: string;
  returnToList: () => void;
}) {
  const read = useGarmentDetail(itemId);
  if (read.hasAccount && read.state.status === 'success') {
    return (
      <ClothingDetail item={toGarmentDetailItem(read.state.data)} returnToList={returnToList} />
    );
  }
  return <GarmentReadStatus read={read} header={{ type: 'back-only', onBack: returnToList }} />;
}

export default function ClosetDetailPage() {
  const { itemId } = useParams();
  const { state } = useLocation();
  const navigate = useNavigate();

  function returnToList() {
    if (state?.fromCloset === true || state?.fromStatistics === true) navigate(-1);
    else navigate('/closet', { replace: true });
  }

  if (demoLogin) {
    const item = itemId ? getClosetItemById(itemId) : undefined;
    return item ? (
      <ClothingDetail key={item.id} item={item} returnToList={returnToList} />
    ) : (
      <ClosetItemUnavailable />
    );
  }
  if (isGarmentId(itemId)) {
    return <ServerClothingDetail key={itemId} itemId={itemId} returnToList={returnToList} />;
  }
  return <ClosetItemUnavailable />;
}
