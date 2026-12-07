import { useId, useRef, useState, type ReactNode } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import ClosetItemScreen, { ClosetItemUnavailable } from '@/components/closet/ClosetItemScreen';
import ClothingColorChip from '@/components/closet/ClothingColorChip';
import ClothingImage from '@/components/closet/ClothingImage';
import DeleteClothingDialog from '@/components/closet/DeleteClothingDialog';
import PhotoModeTabs, { type PhotoMode } from '@/components/closet/PhotoModeTabs';
import Button from '@/components/common/Button';
import { CLOTHING_CATEGORIES, getClothingSubcategoryLabel } from '@/constants/clothingCategories';
import { deleteClosetItem, getClosetItemById } from '@/mocks/closetItems';
import type { ClothingItem } from '@/types/clothing';

function ClothingDetailInfoRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid min-w-0 gap-2">
      <dt className="text-body2-ko text-black/60">{label}</dt>
      <dd className="text-body1-ko leading-[1.45] wrap-anywhere whitespace-pre-wrap">{children}</dd>
    </div>
  );
}

function ClothingDetail({ item }: { item: ClothingItem }) {
  const navigate = useNavigate();
  const { state } = useLocation();
  const hasListHistory = state?.fromCloset === true || state?.fromStatistics === true;

  function returnToList() {
    if (hasListHistory) navigate(-1);
    else navigate('/closet', { replace: true });
  }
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
        right: { variant: 'destructive-text', label: '삭제', onClick: () => setIsDeleting(true) },
      }}
    >
      <h1 className="sr-only">의류 상세 정보</h1>
      <div className="mt-7 grid gap-2">
        <PhotoModeTabs id={photoId} value={imageMode} onChange={setImageMode} />
        {(['cutout', 'original'] as const).map((mode) => {
          const isOriginal = mode === 'original';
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
                  src={isOriginal ? undefined : item.imageUrl}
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
          {`${category.label} > ${getClothingSubcategoryLabel(item.classification)}`}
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

export default function ClosetDetailPage() {
  const { itemId } = useParams();
  const item = itemId ? getClosetItemById(itemId) : undefined;
  return item ? <ClothingDetail key={item.id} item={item} /> : <ClosetItemUnavailable />;
}
