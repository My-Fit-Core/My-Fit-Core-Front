import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { ApiError, createIdempotencyKey } from '@/apis/client';
import ClosetEmptyState from '@/components/closet/ClosetEmptyState';
import ClosetItemCard from '@/components/closet/ClosetItemCard';
import ClosetReadStatus from '@/components/closet/ClosetReadStatus';
import Button from '@/components/common/Button';
import StyleTag from '@/components/common/StyleTag';
import { useHeader } from '@/components/layout/HeaderContext';
import LoadingNotice from '@/components/stylemixer/LoadingNotice';
import { CLOTHING_CATEGORIES, type ClothingCategoryId } from '@/constants/clothingCategories';
import { useClosetItems } from '@/hooks/useClosetItems';
import { autoOutfitTitle, createSavedOutfit, updateSavedOutfit } from '@/mocks/outfitFolders';
import type { SavedOutfit } from '@/types/stylemixer';

/** 명세 SavedOutfitCreate.garment_ids 최대 10개 */
const MAX_SELECT = 10;

type Filter = 'all' | ClothingCategoryId;

/**
 * 홈 "나만의 스타일로 추가 스타일링"이 넘겨주는 미리 선택할 옷과 출발 화면,
 * 또는 크게 보기 "옷 다시 고르기"가 넘겨주는 고칠 코디 (Issue #128)
 */
type PickState = { preselectedIds?: string[]; from?: 'home'; editing?: SavedOutfit } | null;

/** 저장 실패 안내. 데모 모드는 Mock이 만든 문구를 그대로 */
function saveErrorMessage(error: unknown) {
  if (error instanceof ApiError) {
    if (error.code === 'SAVED_OUTFIT_NOT_FOUND') return '이미 삭제된 코디예요.';
    return error.status === 429
      ? '요청이 많아요. 잠시 후 다시 시도해 주세요.'
      : '코디를 저장하지 못했어요. 다시 시도해 주세요.';
  }
  return error instanceof Error ? error.message : '코디를 저장하지 못했어요. 다시 시도해 주세요.';
}

/**
 * 코디에 사용할 옷 (Figma 925:16340·622:11214·622:11325·873:15068)
 * - 헤더는 뒤로 가기만 (= 저장 안 하고 폴더로). Figma 622:11325의 X는 같은 일이라 뺐다
 * - 내 옷장: 공통 훅 useClosetItems (로그인 상태는 서버 옷장, 데모 모드는 옷장 Mock, Issue #112)
 *   목록 끝에 닿으면 다음 옷을 자동으로 불러온다 (버튼 없음)
 * - 카테고리 칩: 전체 + 불러온 옷에 있는 대분류만 (공통 StyleTag pill)
 * - 옷 카드: 옷장 ClosetItemCard select 모드 (누른 순서대로 저장)
 * - 저장하기: 코디를 만들고 이 폴더에 함께 넣은 뒤 폴더 안으로 (NavBar 없음)
 * - 크게 보기 "옷 다시 고르기"로 오면 그 코디의 옷이 미리 선택되어 있고, 저장하면 그 코디를 고친다 (Issue #128)
 * - 홈 "추가 스타일링"(폴더 고르기 → 여기)으로 오면 추천 코디의 옷이 미리 선택되어 있고, 뒤로 가기는 홈으로
 */
export default function OutfitPickPage() {
  const { folderId = '' } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const folderPath = `/stylemixer/folders/${folderId}`;
  const pickState = location.state as PickState;
  const editing = pickState?.editing;

  const {
    items,
    status,
    totalCount,
    hasNextPage,
    isLoadingMore,
    isRefreshing,
    error,
    paginationError,
    loadMore,
    retry,
  } = useClosetItems();
  const [filter, setFilter] = useState<Filter>('all');
  /* 홈 "추가 스타일링"에서 오면 추천 코디의 옷이 미리 선택된 채로 시작 (최대 개수까지) */
  const [selected, setSelected] = useState<string[]>(() =>
    [...new Set(editing?.garment_ids ?? pickState?.preselectedIds ?? [])].slice(0, MAX_SELECT),
  );
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  /* 홈에서 왔으면 뒤로 가기는 홈으로, 아니면 폴더 안으로 */
  const fromHome = pickState?.from === 'home';
  useHeader({ type: 'back-only', backTo: fromHome ? '/home' : folderPath });

  /* 저장 중에 뒤로 가기 등으로 화면을 떠났으면, 저장이 끝나도 폴더로 이동하지 않는다 */
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  /*
   * 중복 저장 방지 키: 처음 누를 때 만들고, 실패 후 같은 옷으로 다시 누르면 같은 키와 **같은 본문**을 보낸다
   * (같은 키로 다른 본문을 보내면 409, PR #113 리뷰). 고른 옷이 바뀌면 다른 코디라 새 키 (Issue #112)
   */
  const saveRequest = useRef<{
    key: string;
    garments: string;
    body: Parameters<typeof createSavedOutfit>[0];
  } | null>(null);
  /* 두 번 빠르게 눌러도 한 번만 보낸다 (saving 상태는 다음 그리기에야 반영되므로) */
  const savingNow = useRef(false);

  const listError = error ?? paginationError;
  const listComplete = status === 'success' && !hasNextPage;
  const itemIds = useMemo(() => new Set(items.map((item) => item.id)), [items]);
  /*
   * 미리 선택한 옷이 아직 안 불러온 묶음에 있을 수 있어 목록을 다 받을 때까지는 그대로 둔다.
   * 다 받은 뒤에도 옷장에 없는 옷(삭제됨)은 선택에서 뺀다
   */
  const picked = listComplete ? selected.filter((id) => itemIds.has(id)) : selected;
  const isFull = picked.length >= MAX_SELECT;
  /*
   * 아직 옷장에서 확인하지 못한 선택(홈에서 미리 고른 옷)이 있으면 저장을 잠근다.
   * 삭제된 옷이 섞이면 저장 전체가 실패하고, 첫 옷 이름(제목)도 아직 모르기 때문 (PR #113 리뷰)
   */
  const verifying = !listComplete && picked.some((id) => !itemIds.has(id));

  /* 목록 끝 표시가 화면에 들어오면 다음 옷을 불러온다 */
  const endRef = useRef<HTMLDivElement>(null);
  const canLoadMore =
    status === 'success' && hasNextPage && !isLoadingMore && !isRefreshing && !listError;
  /* 미리 고른 옷을 확인하는 중이면 목록 끝까지 내리지 않아도 이어서 불러온다 */
  useEffect(() => {
    if (verifying && canLoadMore) void loadMore();
  }, [verifying, canLoadMore, loadMore]);

  useEffect(() => {
    const end = endRef.current;
    if (!canLoadMore || !end) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) void loadMore();
      },
      { rootMargin: '200px' },
    );
    observer.observe(end);
    return () => observer.disconnect();
  }, [canLoadMore, loadMore]);

  const categories = useMemo(() => {
    const owned = new Set(items.map((item) => item.classification.category));
    return (Object.keys(CLOTHING_CATEGORIES) as ClothingCategoryId[]).filter((id) => owned.has(id));
  }, [items]);

  const visible = items.filter(
    (item) => filter === 'all' || item.classification.category === filter,
  );

  function toggle(id: string) {
    setSaveError(null);
    setSelected((prev) => {
      const current = listComplete ? prev.filter((x) => itemIds.has(x)) : prev;
      if (current.includes(id)) return current.filter((x) => x !== id);
      if (current.length >= MAX_SELECT) return current;
      return [...current, id];
    });
  }

  /** 새 코디 만들기 */
  async function createOutfit() {
    const garments = picked.join(',');
    if (saveRequest.current?.garments !== garments) {
      saveRequest.current = {
        key: createIdempotencyKey(),
        garments,
        body: { title: titleOfPicked(), garment_ids: picked, folder_ids: [folderId] },
      };
    }
    const { key, body } = saveRequest.current;
    await createSavedOutfit(body, key);
  }

  function titleOfPicked() {
    const first = items.find((item) => item.id === picked[0]);
    return autoOutfitTitle(first?.name, picked.length);
  }

  /** 코디 고치기. 옷이 그대로면 보내지 않는다 (Issue #128) */
  async function updateOutfit(outfit: SavedOutfit) {
    if (picked.join(',') === outfit.garment_ids.join(',')) return;
    await updateSavedOutfit(outfit, { title: titleOfPicked(), garment_ids: picked });
  }

  async function handleSave() {
    if (savingNow.current || picked.length === 0 || verifying) return;
    savingNow.current = true;
    setSaving(true);
    setSaveError(null);

    try {
      await (editing ? updateOutfit(editing) : createOutfit());
      if (!mounted.current) return;
      navigate(folderPath, { replace: true });
    } catch (e) {
      if (!mounted.current) return;
      setSaveError(saveErrorMessage(e));
      setSaving(false);
    } finally {
      savingNow.current = false;
    }
  }

  const title = <h1 className="text-subheading1-ko text-black">코디에 사용할 옷</h1>;

  /* 받는 동안: 폴더 화면과 같은 안내 상자 (운영 서버가 느려서, Issue #79·#112) */
  if (status === 'idle' || status === 'loading') {
    return (
      <main>
        {title}
        <LoadingNotice message="옷장을 불러오고 있어요" />
      </main>
    );
  }

  if (status === 'error') {
    return (
      <main>
        {title}
        <div className="mt-[27px]">
          <ClosetReadStatus error={error} message="옷장을 불러오지 못했어요." retry={retry} />
        </div>
      </main>
    );
  }

  /* 옷장이 비었으면 코디를 만들 수 없다 → 옷장 화면과 같은 안내 + 옷 등록하기 (Issue #112) */
  if (totalCount === 0) {
    return (
      <main>
        {title}
        <ClosetEmptyState
          className="mt-[97px]"
          onRegister={() => navigate('/closet', { state: { registerOpen: true } })}
        />
      </main>
    );
  }

  return (
    <main className="pb-[100px]">
      {title}
      <p className="mt-[2px] text-caption-ko text-black/50" aria-live="polite">
        {picked.length}개 선택됨{isFull && ` (최대 ${MAX_SELECT}개)`}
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
              lazyImage
              selected={picked.includes(item.id)}
              onToggleSelect={toggle}
            />
          </li>
        ))}
      </ul>

      {/* 목록 끝: 화면에 들어오면 다음 옷을 불러온다 */}
      <div ref={endRef} aria-hidden="true" />
      {paginationError ? (
        <div className="mt-[12px]">
          <ClosetReadStatus
            error={paginationError}
            message="옷을 더 불러오지 못했어요."
            retry={retry}
          />
        </div>
      ) : (
        hasNextPage && (
          <p role="status" className="mt-[12px] text-caption-ko text-black/50">
            {verifying ? '고른 옷을 옷장에서 확인하고 있어요.' : '옷을 더 불러오는 중이에요.'}
          </p>
        )
      )}

      {saveError && (
        <p role="alert" className="mt-[12px] text-caption-ko text-black">
          {saveError}
        </p>
      )}

      {saving && <LoadingNotice message="코디를 저장하고 있어요" />}

      {/* Figma 873:15068: 화면 아래에서 32 위, 초록 긴 버튼 */}
      <div className="fixed inset-x-5 bottom-[32px] z-10">
        <Button disabled={picked.length === 0 || saving || verifying} onClick={handleSave}>
          저장하기
        </Button>
      </div>
    </main>
  );
}
