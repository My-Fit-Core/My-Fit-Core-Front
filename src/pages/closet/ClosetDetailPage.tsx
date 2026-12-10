import { useCallback, useId, useRef, useState, type ReactNode } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { ApiError } from '@/apis/client';
import {
  getGarment,
  getImageExpiry,
  getSignedImageUrl,
  toClothingDisplayItem,
  type ClosetReadOptions,
} from '@/apis/closet';
import ClosetItemScreen, { ClosetItemUnavailable } from '@/components/closet/ClosetItemScreen';
import ClosetReadStatus from '@/components/closet/ClosetReadStatus';
import ClothingColorChip from '@/components/closet/ClothingColorChip';
import ClothingImage from '@/components/closet/ClothingImage';
import DeleteClothingDialog from '@/components/closet/DeleteClothingDialog';
import PhotoModeTabs, { type PhotoMode } from '@/components/closet/PhotoModeTabs';
import Button from '@/components/common/Button';
import { CLOTHING_CATEGORIES, getClothingSubcategoryLabel } from '@/constants/clothingCategories';
import { useClosetRead } from '@/hooks/useClosetRead';
import { deleteClosetItem, getClosetItemById } from '@/mocks/closetItems';
import type { ClothingDisplayItem } from '@/types/clothing';

const GARMENT_ID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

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
  readOnly = false,
  originalImageUrl,
}: {
  item: ClothingDisplayItem;
  returnToList: () => void;
  readOnly?: boolean;
  originalImageUrl?: string | null;
}) {
  const navigate = useNavigate();
  const photoId = useId();
  const [imageMode, setImageMode] = useState<PhotoMode>('cutout');
  const [isDeleting, setIsDeleting] = useState(false);
  const confirmedDeletion = useRef(false);
  const category = CLOTHING_CATEGORIES[item.classification.category];

  return (
    <ClosetItemScreen
      header={{
        type: 'back-only',
        onBack: returnToList,
        right: readOnly
          ? undefined
          : { variant: 'destructive-text', label: '삭제', onClick: () => setIsDeleting(true) },
      }}
    >
      <h1 className="sr-only">의류 상세 정보</h1>
      <div className="mt-7 grid gap-2">
        <PhotoModeTabs id={photoId} value={imageMode} onChange={setImageMode} />
        {(['cutout', 'original'] as const).map((mode) => {
          const isOriginal = mode === 'original';
          const src = isOriginal ? originalImageUrl : item.imageUrl;
          return (
            <div
              key={mode}
              id={`${photoId}-${mode}-panel`}
              role="tabpanel"
              aria-labelledby={`${photoId}-${mode}`}
              hidden={mode !== imageMode}
              tabIndex={0}
              className="-order-1"
            >
              {mode === imageMode && (
                <ClothingImage
                  key={src}
                  src={src}
                  photo={isOriginal ? item.originalPhoto : undefined}
                  label={isOriginal ? '원본 사진' : '누끼 이미지'}
                  className="aspect-[335/260] max-h-[260px] w-full rounded-[18px]"
                />
              )}
            </div>
          );
        })}
      </div>
      <dl className="mt-4 grid gap-5">
        <ClothingDetailInfoRow label="이름">{item.name}</ClothingDetailInfoRow>
        <ClothingDetailInfoRow label="카테고리">
          {category.label}
          {item.classification.subcategory &&
            ` > ${getClothingSubcategoryLabel(item.classification)}`}
        </ClothingDetailInfoRow>
        <ClothingDetailInfoRow label="색상">
          <ClothingColorChip colorHex={item.colorHex} />
        </ClothingDetailInfoRow>
        {category.supportsThickness && (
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
      {!readOnly && (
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
      )}
      {isDeleting && (
        <DeleteClothingDialog
          onClose={() => setIsDeleting(false)}
          onDelete={() => {
            if (confirmedDeletion.current) return;
            confirmedDeletion.current = true;
            deleteClosetItem(item.id);
            returnToList();
          }}
        />
      )}
    </ClosetItemScreen>
  );
}

function getGarmentExpiry(garment: Awaited<ReturnType<typeof getGarment>>) {
  return getImageExpiry([garment.image, garment.original_image]);
}

function ServerClothingDetail({
  itemId,
  returnToList,
}: {
  itemId: string;
  returnToList: () => void;
}) {
  const request = useCallback(
    (options: ClosetReadOptions) => getGarment(itemId, options),
    [itemId],
  );
  const { state, hasAccount, retry } = useClosetRead(request, getGarmentExpiry);
  if (hasAccount && state.status === 'success') {
    const { id, attributes, image, original_image } = state.data;
    const item = toClothingDisplayItem({ id, ...attributes, image });
    return (
      <ClothingDetail
        item={{ ...item, memo: attributes.note ?? undefined }}
        originalImageUrl={getSignedImageUrl(original_image)}
        returnToList={returnToList}
        readOnly
      />
    );
  }

  return (
    <ClosetItemScreen header={{ type: 'back-only', onBack: returnToList }}>
      <div className="mt-7 text-body2-ko">
        {!hasAccount ? (
          <p role="status">로그인하면 의류 상세를 볼 수 있어요.</p>
        ) : state.status === 'error' ? (
          state.error instanceof ApiError && state.error.status === 404 ? (
            <p role="status">의류를 찾을 수 없어요.</p>
          ) : (
            <ClosetReadStatus
              error={state.error}
              message="의류 정보를 불러오지 못했어요."
              retry={retry}
            />
          )
        ) : (
          <p role="status">의류 정보를 불러오는 중이에요.</p>
        )}
      </div>
    </ClosetItemScreen>
  );
}

export default function ClosetDetailPage() {
  const { itemId } = useParams();
  const { state } = useLocation();
  const navigate = useNavigate();
  const item = itemId ? getClosetItemById(itemId) : undefined;

  function returnToList() {
    if (state?.fromCloset === true || state?.fromStatistics === true) navigate(-1);
    else navigate('/closet', { replace: true });
  }

  if (item) return <ClothingDetail key={item.id} item={item} returnToList={returnToList} />;
  if (itemId && GARMENT_ID.test(itemId)) {
    return <ServerClothingDetail key={itemId} itemId={itemId} returnToList={returnToList} />;
  }
  return <ClosetItemUnavailable />;
}
