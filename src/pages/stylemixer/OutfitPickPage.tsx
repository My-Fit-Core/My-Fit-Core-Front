import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import ClosetItemCard from '@/components/closet/ClosetItemCard';
import Button from '@/components/common/Button';
import StyleTag from '@/components/common/StyleTag';
import { useHeader } from '@/components/layout/HeaderContext';
import { CLOTHING_CATEGORIES, type ClothingCategoryId } from '@/constants/clothingCategories';
import { getClosetItems } from '@/mocks/closetItems';
import { autoOutfitTitle, canSaveOutfits, createSavedOutfit } from '@/mocks/outfitFolders';

/** 명세 SavedOutfitCreate.garment_ids 최대 10개 */
const MAX_SELECT = 10;

type Filter = 'all' | ClothingCategoryId;

/** 홈 "나만의 스타일로 추가 스타일링"이 넘겨주는 미리 선택할 옷과 출발 화면 */
type PickState = { preselectedIds?: string[]; from?: 'home' } | null;

/**
 * 코디에 사용할 옷 (Figma 925:16340·622:11214·622:11325·873:15068)
 * - 헤더는 뒤로 가기만 (= 저장 안 하고 폴더로). Figma 622:11325의 X는 같은 일이라 뺐다
 * - 카테고리 칩: 전체 + 내 옷장에 있는 대분류만 (공통 StyleTag pill)
 * - 옷 카드: 옷장 ClosetItemCard select 모드 (누른 순서대로 저장)
 * - 저장하기: 코디를 만들고 이 폴더에 함께 넣은 뒤 폴더 안으로 (NavBar 없음)
 * - 홈 "추가 스타일링"(폴더 고르기 → 여기)으로 오면 추천 코디의 옷이 미리 선택되어 있고, 뒤로 가기는 홈으로
 */
export default function OutfitPickPage() {
  const { folderId = '' } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const folderPath = `/stylemixer/folders/${folderId}`;

  /* 옷장 Mock을 옷장 화면과 같이 쓴다 (옷장에서 새로 등록한 옷도 보인다) */
  const [garments] = useState(getClosetItems);
  const [filter, setFilter] = useState<Filter>('all');
  /* 홈 "추가 스타일링"에서 오면 추천 코디의 옷이 미리 선택된 채로 시작 (옷장에 있는 옷만, 최대 개수까지) */
  const [selected, setSelected] = useState<string[]>(() => {
    const ids = (location.state as PickState)?.preselectedIds ?? [];
    return [...new Set(ids)]
      .filter((id) => garments.some((item) => item.id === id))
      .slice(0, MAX_SELECT);
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /* 홈에서 왔으면 뒤로 가기는 홈으로, 아니면 폴더 안으로 */
  const fromHome = (location.state as PickState)?.from === 'home';
  useHeader({ type: 'back-only', backTo: fromHome ? '/home' : folderPath });

  /* 저장 중에 뒤로 가기 등으로 화면을 떠났으면, 저장이 끝나도 폴더로 이동하지 않는다 */
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const categories = useMemo(() => {
    const owned = new Set(garments.map((item) => item.classification.category));
    return (Object.keys(CLOTHING_CATEGORIES) as ClothingCategoryId[]).filter((id) => owned.has(id));
  }, [garments]);

  const visible = garments.filter(
    (item) => filter === 'all' || item.classification.category === filter,
  );
  const isFull = selected.length >= MAX_SELECT;

  function toggle(id: string) {
    setSelected((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= MAX_SELECT) return prev;
      return [...prev, id];
    });
  }

  async function handleSave() {
    setSaving(true);
    setError(null);
    try {
      await createSavedOutfit({
        title: autoOutfitTitle(selected),
        garment_ids: selected,
        folder_ids: [folderId],
      });
      if (!mounted.current) return;
      navigate(folderPath, { replace: true });
    } catch (e) {
      if (!mounted.current) return;
      setError(e instanceof Error ? e.message : '코디를 저장하지 못했어요');
      setSaving(false);
    }
  }

  /* 옷장 연결 전 로그인 상태: 예시 옷으로 서버 폴더에 저장할 수 없어서 안내만 (Issue #79, Figma에 없음) */
  if (!canSaveOutfits) {
    return (
      <main>
        <h1 className="text-subheading1-ko text-black">코디에 사용할 옷</h1>
        {/* 헤더 아래 남은 공간의 가운데 (이 화면은 NavBar 없음, Issue #87) */}
        <div className="pointer-events-none fixed inset-x-5 top-[100px] bottom-0 flex items-center justify-center">
          <p className="text-center text-caption-ko text-black/50">
            옷장이 연결되면 코디를 저장할 수 있어요
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="pb-[100px]">
      <h1 className="text-subheading1-ko text-black">코디에 사용할 옷</h1>
      <p className="mt-[2px] text-caption-ko text-black/50" aria-live="polite">
        {selected.length}개 선택됨{isFull && ` (최대 ${MAX_SELECT}개)`}
      </p>

      <div className="-mx-5 mt-[27px] flex gap-[10px] overflow-x-auto px-5">
        <StyleTag
          type="pill"
          state={filter === 'all' ? 'selected' : 'default'}
          onClick={() => setFilter('all')}
        >
          전체
        </StyleTag>
        {categories.map((id) => (
          <StyleTag
            key={id}
            type="pill"
            state={filter === id ? 'selected' : 'default'}
            onClick={() => setFilter(id)}
          >
            {CLOTHING_CATEGORIES[id].label}
          </StyleTag>
        ))}
      </div>

      <ul className="mt-[20px] grid grid-cols-2 gap-x-[12px] gap-y-[14px]">
        {visible.map((item) => (
          <li key={item.id} className="min-w-0">
            <ClosetItemCard
              item={item}
              mode="select"
              selected={selected.includes(item.id)}
              onToggleSelect={toggle}
            />
          </li>
        ))}
      </ul>

      {error && <p className="mt-[12px] text-caption-ko text-black">{error}</p>}

      {/* Figma 873:15068: 화면 아래에서 32 위, 초록 긴 버튼 */}
      <div className="fixed inset-x-5 bottom-[32px] z-10">
        <Button disabled={selected.length === 0 || saving} onClick={handleSave}>
          저장하기
        </Button>
      </div>
    </main>
  );
}
