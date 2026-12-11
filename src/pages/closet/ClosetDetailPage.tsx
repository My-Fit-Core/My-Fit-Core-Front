import { useRef, useState, type ReactNode } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { isGarmentId } from '@/apis/closet';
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
import { deleteClosetItem, getClosetItemById } from '@/mocks/closetItems';
import { demoLogin } from '@/services/auth';
import type { ClothingDisplayItem } from '@/types/clothing';
import { toGarmentDetailItem } from '@/utils/garmentDetails';

function ClothingDetailInfoRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid min-w-0 gap-2">
      <dt className="text-body2-ko text-black/60">{label}</dt>
      <dd className="text-body1-ko leading-[1.45] wrap-anywhere whitespace-pre-wrap">{children}</dd>
    </div>
  );
}

function ClothingDetail({
  item,
  returnToList,
  onDelete,
}: {
  item: ClothingDisplayItem;
  returnToList: () => void;
  onDelete?: (id: string) => boolean;
}) {
  const navigate = useNavigate();
  const [isDeleting, setIsDeleting] = useState(false);
  const confirmedDeletion = useRef(false);
  const { category } = item.classification;
  const supportsThickness =
    Object.hasOwn(CLOTHING_CATEGORIES, category) && CLOTHING_CATEGORIES[category].supportsThickness;

  return (
    <ClosetItemScreen
      header={{
        type: 'back-only',
        onBack: returnToList,
        right: onDelete
          ? { variant: 'destructive-text', label: '삭제', onClick: () => setIsDeleting(true) }
          : undefined,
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
      {isDeleting && onDelete && (
        <DeleteClothingDialog
          onClose={() => setIsDeleting(false)}
          onDelete={() => {
            if (confirmedDeletion.current) return;
            if (onDelete(item.id)) {
              confirmedDeletion.current = true;
              returnToList();
            }
          }}
        />
      )}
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
      <ClothingDetail
        key={item.id}
        item={item}
        onDelete={deleteClosetItem}
        returnToList={returnToList}
      />
    ) : (
      <ClosetItemUnavailable />
    );
  }
  if (isGarmentId(itemId)) {
    return <ServerClothingDetail key={itemId} itemId={itemId} returnToList={returnToList} />;
  }
  return <ClosetItemUnavailable />;
}
