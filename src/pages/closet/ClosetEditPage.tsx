import { useRef, useState, type FormEvent } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import CategoryBottomSheet from '@/components/closet/CategoryBottomSheet';
import CategoryFilterTrigger from '@/components/closet/CategoryFilterTrigger';
import ClosetItemScreen, { ClosetItemUnavailable } from '@/components/closet/ClosetItemScreen';
import ClothingImage from '@/components/closet/ClothingImage';
import Button from '@/components/common/Button';
import StyleTag from '@/components/common/StyleTag';
import TextField from '@/components/common/TextField';
import { CLOTHING_CATEGORIES, isClothingClassification } from '@/constants/clothingCategories';
import { CLOTHING_THICKNESS_OPTIONS } from '@/constants/clothingThickness';
import { getClosetItemById, updateClosetItem } from '@/mocks/closetItems';
import type { ClothingItem, ClothingThickness } from '@/types/clothing';

const FIELD_LABEL = 'text-body2-ko text-black/60';

function ClothingEditForm({ item }: { item: ClothingItem }) {
  const navigate = useNavigate();
  const { state } = useLocation();
  const fromDetail = state?.fromDetail === true;
  const [name, setName] = useState(item.name);
  const [classification, setClassification] = useState(item.classification);
  const [thickness, setThickness] = useState<ClothingThickness | undefined>(item.thickness);
  const [memo, setMemo] = useState(item.memo ?? '');
  const [isCategoryOpen, setIsCategoryOpen] = useState(false);
  const hasSaved = useRef(false);
  const supportsThickness = CLOTHING_CATEGORIES[classification.category].supportsThickness;
  const canSave = Boolean(name.trim()) && isClothingClassification(classification);
  const detailPath = `/closet/${encodeURIComponent(item.id)}`;

  function returnToDetail() {
    if (fromDetail) navigate(-1);
    else navigate(detailPath, { replace: true });
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSave || hasSaved.current) return;
    if (updateClosetItem(item.id, { name, classification, thickness, memo })) {
      hasSaved.current = true;
      returnToDetail();
    }
  }

  return (
    <ClosetItemScreen header={{ type: 'title', title: '의류 정보 수정', onBack: returnToDetail }}>
      <ClothingImage
        src={item.imageUrl}
        label="누끼 이미지"
        className="mt-7 h-[154px] w-[130px] rounded-2xl [&_img]:h-[81%] [&_img]:w-[82%]"
      />
      <form onSubmit={handleSubmit} className="mt-8 flex flex-1 flex-col">
        <div className="grid gap-3.5">
          <div className="grid gap-2">
            <label className={FIELD_LABEL} htmlFor="clothing-name">
              이름
            </label>
            <TextField
              id="clothing-name"
              value={name}
              required
              placeholder="예: 스파오 셔츠"
              onChange={(event) => setName(event.currentTarget.value)}
            />
          </div>
          <div className="grid gap-3">
            <p className={FIELD_LABEL}>카테고리</p>
            <CategoryFilterTrigger
              value={{ kind: 'subcategory', classification }}
              onOpen={() => setIsCategoryOpen(true)}
            />
          </div>
          {supportsThickness && (
            <fieldset className="min-w-0">
              <legend className={FIELD_LABEL}>두께</legend>
              <div className="mt-2 flex flex-wrap gap-2">
                {CLOTHING_THICKNESS_OPTIONS.map((option) => (
                  <StyleTag
                    key={option}
                    type="pill"
                    state={thickness === option ? 'selected' : 'default'}
                    onClick={() => setThickness(option)}
                  >
                    {option}
                  </StyleTag>
                ))}
              </div>
            </fieldset>
          )}
          <div className="grid gap-2">
            <label className={FIELD_LABEL} htmlFor="clothing-memo">
              비고 (선택)
            </label>
            <textarea
              id="clothing-memo"
              value={memo}
              placeholder="예: 봄·가을에 자주 입는 셔츠"
              onChange={(event) => setMemo(event.currentTarget.value)}
              className="min-h-[100px] w-full min-w-0 resize-y rounded-btn border border-gray/60 bg-white px-3.5 py-4 text-body1-ko leading-6 wrap-anywhere placeholder:text-black/60"
            />
          </div>
        </div>
        <div className="mt-auto pt-8">
          <Button
            type="submit"
            disabled={!canSave}
            state={canSave ? 'selected' : 'default'}
            aria-pressed={undefined}
          >
            저장하기
          </Button>
        </div>
      </form>
      <CategoryBottomSheet
        mode="edit"
        open={isCategoryOpen}
        value={classification}
        onApply={setClassification}
        onClose={() => setIsCategoryOpen(false)}
      />
    </ClosetItemScreen>
  );
}

export default function ClosetEditPage() {
  const { itemId } = useParams();
  const item = itemId ? getClosetItemById(itemId) : undefined;
  return item ? <ClothingEditForm key={item.id} item={item} /> : <ClosetItemUnavailable />;
}
