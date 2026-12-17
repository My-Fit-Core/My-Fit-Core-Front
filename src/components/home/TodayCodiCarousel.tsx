import MotionLooks from './MotionLooks';
import { motion } from '@/comparison';
import { useEffect, useRef, useState, type UIEvent } from 'react';
import CachedIcon from '@/assets/images/home/cached.svg?react';
import EmoticonIcon from '@/assets/images/home/emoticon.svg?react';
import Button from '@/components/common/Button';
import OutfitCollage from '@/components/stylemixer/OutfitCollage';
import { CLOTHING_CATEGORIES } from '@/constants/clothingCategories';
import type { CodiRecommendation } from '@/types/home';

export type TodayCodiCarouselProps = {
  railPhotos?: string[];
  /** 추천 코디 (Figma 기준 3개). null = 불러오는 중, 빈 배열 = 추천 0건 (안내 문구) */
  recommendations: CodiRecommendation[] | null;
  /** "오늘입기": 캘린더 OOTD 등록으로 */
  onWearToday: (codi: CodiRecommendation) => void;
  /** "나만의 스타일로 추가 스타일링": 스타일믹서로 */
  onStyleMore: (codi: CodiRecommendation) => void;
  /** 추천 대신 큰 카드에 띄우는 안내 (지역 고르기·다시 시도). 누르면 onPress */
  notice?: { title: string; caption: string; onPress: () => void };
  /** 부족한 대분류 (서버 missing_categories). 0건 안내와 적게 나왔을 때 안내에 쓴다 */
  missingCategories?: string[];
  /** 요청한 3개보다 적게 나왔을 때 카드 아래 한 줄 안내 (QA 홈 2) */
  fewerThanRequested?: boolean;
  /** 추천 0건일 때 [옷 등록하러 가기] */
  onAddClothes?: () => void;
  /** 옷 사진을 못 불러왔을 때 (주소가 만료됐으면 홈이 다시 받는다, Issue #110) */
  onPhotoError?: (codi: CodiRecommendation) => void;
};

/* 아이템 칸 수 (Figma 72×72 세 칸) */
const ITEM_SLOT_COUNT = 3;

/**
 * 오늘의 AI 추천 코디 (Figma HOM-001 641:3301, 선택 시 649:6251)
 * - 큰 카드는 옆으로 스와이프해서 넘긴다. 아래 점으로 몇 번째인지 표시 (Figma에 없음, 추가)
 * - 오른쪽 칸 3개 = 지금 보이는 코디에 쓰인 내 옷장 아이템. 넘길 때마다 바뀐다
 * - 큰 카드를 누르면 진해지고 선택 메뉴(오늘입기 / 추가 스타일링)가 뜬다
 *   선택 표시는 온보딩 코디 카드와 같은 흰 막 + 짙은 회색 테두리 + 안쪽 번짐 (Figma에 없음, #108)
 * - 서버 추천(Issue #108)은 코디 전체 사진이 없어 큰 카드에 누끼 콜라주(OutfitCollage, 스타일믹서와 같음)
 */
export default function TodayCodiCarousel({
  railPhotos,
  recommendations,
  onWearToday,
  onStyleMore,
  notice,
  missingCategories = [],
  fewerThanRequested = false,
  onAddClothes,
  onPhotoError,
}: TodayCodiCarouselProps) {
  const [index, setIndex] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  /* 옷마다 못 불러온 사진 주소 (깨진 그림 대신 회색 칸, Issue #110) */
  const [brokenUrls, setBrokenUrls] = useState<Record<string, string>>({});
  /* 메뉴를 여는 큰 카드 영역과 메뉴. 이 둘 바깥(오른쪽 아이템 칸 포함)을 누르면 메뉴를 닫는다 */
  const cardAreaRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const list = notice ? [] : (recommendations ?? []);
  const current = list[index] ?? (motion ? list[0] : null);
  const setKey = motion
    ? JSON.stringify(list.map((c) => [c.id, ...c.items.map((i) => i.imageUrl)]))
    : '';
  const [failedSet, setFailedSet] = useState<string>();
  const rail =
    motion &&
    !notice &&
    failedSet !== setKey &&
    (recommendations === null ||
      (list.length > 0 &&
        list.length <= 3 &&
        list.every((c) => !c.missingCount && c.items.length && c.items.every((i) => i.imageUrl))));
  const loading = !notice && recommendations === null;
  const missingLabels = missingCategories.flatMap((category) =>
    Object.hasOwn(CLOTHING_CATEGORIES, category)
      ? [CLOTHING_CATEGORIES[category as keyof typeof CLOTHING_CATEGORIES].label]
      : [],
  );

  function handleScroll(event: UIEvent<HTMLDivElement>) {
    const { scrollLeft, clientWidth } = event.currentTarget;
    const next = clientWidth > 0 ? Math.round(scrollLeft / clientWidth) : 0;
    if (next !== index) {
      setIndex(next);
      setMenuOpen(false);
    }
  }

  /* 메뉴·큰 카드 바깥을 누르거나 Esc를 누르면 닫는다 (큰 카드를 누르면 카드 쪽에서 열고 닫는다) */
  useEffect(() => {
    if (!menuOpen) return;
    function handlePointerDown(event: PointerEvent) {
      const target = event.target as Node;
      if (!cardAreaRef.current?.contains(target) && !menuRef.current?.contains(target)) {
        setMenuOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setMenuOpen(false);
    }
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

  return (
    <div>
      <div className="relative flex gap-[17px]">
        {rail ? (
          <div ref={cardAreaRef} className="w-full">
            <MotionLooks
              photos={railPhotos}
              looks={recommendations}
              selected={current ? list.indexOf(current) : 0}
              expanded={menuOpen}
              onPick={(i) => {
                setIndex(i);
                setMenuOpen(false);
              }}
              onOpen={() => setMenuOpen((v) => !v)}
              onFailure={() => setFailedSet(setKey)}
            />
          </div>
        ) : (
          <>
            {/* 큰 카드 (스와이프) */}
            <div ref={cardAreaRef} className="relative h-[368px] min-w-0 flex-1">
              <div
                onScroll={handleScroll}
                className="flex h-full snap-x snap-mandatory overflow-x-auto rounded-codi [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              >
                {notice ? (
                  /* 지역 고르기·다시 시도 안내 (날씨 바 안내와 같은 두 줄) */
                  <button
                    type="button"
                    onClick={notice.onPress}
                    className="flex h-full w-full shrink-0 flex-col items-center justify-center gap-[8px] rounded-codi bg-gray/20 px-[16px] text-center"
                  >
                    <span className="text-body2-ko text-black">{notice.title}</span>
                    <span className="text-caption-ko text-black/60">{notice.caption}</span>
                  </button>
                ) : recommendations === null ? (
                  /* 5~8초 걸려서 빈 카드 대신 움직이는 스켈레톤과 문구 (QA 홈 1) */
                  <div
                    role="status"
                    className="flex h-full w-full shrink-0 flex-col items-center justify-center gap-[8px] rounded-codi bg-gray/20 px-[16px] text-center motion-safe:animate-pulse"
                  >
                    <span className="text-body2-ko text-black">추천 코디를 만들고 있어요</span>
                    <span className="text-caption-ko text-black/60">잠시만 기다려 주세요</span>
                  </div>
                ) : list.length === 0 ? (
                  <div className="flex h-full w-full shrink-0 flex-col items-center justify-center gap-[8px] rounded-codi bg-gray/20 px-[16px] text-center">
                    <p className="text-body2-ko text-black">오늘 추천할 코디가 없어요</p>
                    <p className="text-caption-ko text-black/60">
                      {missingLabels.length > 0
                        ? `필요한 옷: ${missingLabels.join(', ')}`
                        : '옷장에 옷을 더 등록해 보세요'}
                    </p>
                    {onAddClothes && (
                      <Button className="mt-[8px]" onClick={onAddClothes}>
                        옷 등록하러 가기
                      </Button>
                    )}
                  </div>
                ) : (
                  list.map((codi, i) => (
                    <button
                      key={codi.id}
                      type="button"
                      aria-label={`추천 코디 ${i + 1} 선택`}
                      aria-expanded={menuOpen && i === index}
                      onClick={() => setMenuOpen((open) => !open)}
                      className={`relative h-full w-full shrink-0 snap-center overflow-hidden rounded-codi ${
                        /* 콜라주는 자기 배경(gray/12, 스타일믹서와 같음)을 쓴다 */
                        !codi.imageUrl && codi.garments
                          ? ''
                          : menuOpen && i === index
                            ? 'bg-gray/30'
                            : 'bg-gray/20'
                      }`}
                    >
                      {codi.imageUrl ? (
                        <img src={codi.imageUrl} alt="" className="h-full w-full object-cover" />
                      ) : (
                        codi.garments && (
                          /* 서버 추천은 코디 전체 사진이 없어 스타일믹서와 같은 누끼 콜라주로 (Issue #108) */
                          <OutfitCollage
                            garments={codi.garments}
                            missingCount={codi.missingCount}
                            className="h-full"
                            onImageError={() => onPhotoError?.(codi)}
                          />
                        )
                      )}
                      {/*
                  선택됨: 온보딩 코디 카드(AICodiCard)와 같은 효과 (Issue #108, 사용자 결정)
                  흰색 50% + 짙은 회색 테두리 2px + 안쪽 번짐. 카드가 온보딩(91×140)보다 약 2.7배 커서
                  번짐도 같은 비율로 키웠다 (24px 9px → 64px 24px) — 같은 효과로 보이게
                */}
                      {menuOpen && i === index && (codi.imageUrl || codi.garments) && (
                        <span
                          aria-hidden="true"
                          className="absolute inset-0 rounded-codi border-2 border-black/40 bg-white/50 inset-shadow-[0_0_64px_24px_rgb(0_0_0/0.3)]"
                        />
                      )}
                    </button>
                  ))
                )}
              </div>

              {list.length > 1 && (
                <div
                  aria-label={`${list.length}개 중 ${index + 1}번째 코디`}
                  className="pointer-events-none absolute bottom-[12px] left-1/2 flex -translate-x-1/2 gap-[6px]"
                >
                  {list.map((codi, i) => (
                    <span
                      key={codi.id}
                      aria-hidden="true"
                      className={`size-[6px] rounded-full ${i === index ? 'bg-black' : 'bg-white'}`}
                    />
                  ))}
                </div>
              )}
            </div>

            {/* 이 코디에 쓰인 내 옷장 아이템 */}
            <ul
              aria-label="코디에 쓰인 내 옷장 아이템"
              className="flex shrink-0 flex-col gap-[34px] pt-[14px]"
            >
              {Array.from({ length: ITEM_SLOT_COUNT }, (_, i) => {
                const item = current?.items[i];
                return (
                  <li
                    key={item?.id ?? i}
                    className={`size-[72px] overflow-hidden rounded-codi bg-gray/10 ${
                      loading ? 'motion-safe:animate-pulse' : ''
                    }`}
                  >
                    {item?.imageUrl && item.imageUrl !== brokenUrls[item.id] && (
                      <img
                        src={item.imageUrl}
                        alt={item.name ?? '코디에 쓰인 옷'}
                        onError={() => {
                          setBrokenUrls((urls) => ({ ...urls, [item.id]: item.imageUrl ?? '' }));
                          if (current) onPhotoError?.(current);
                        }}
                        className="h-full w-full object-cover"
                      />
                    )}
                  </li>
                );
              })}
            </ul>
          </>
        )}

        {/*
        선택 메뉴 (Figma 649:6251 기준, 카드 오른쪽 아래에서 아이템 칸 위로 겹침)
        Figma와 다른 점: 안쪽 여백·아이콘-글자 간격을 넓히고, 모서리 10(rounded-codi), 두 옵션 사이에 구분선
      */}
        {menuOpen && current && (
          <div
            ref={menuRef}
            className="absolute right-[4px] bottom-[32px] min-w-[199px] rounded-codi border border-gray bg-white/60 backdrop-blur-[6px] px-[16px] py-[10px] shadow-[0_4px_4px_#d9d9d9]"
          >
            {/* 구분선이 아이콘 시작~가장 긴 글자 끝까지만 오도록, 내용 폭(w-max)에 맞춘 묶음 */}
            <div className="flex w-max flex-col">
              <button
                type="button"
                onClick={() => onWearToday(current)}
                className="flex items-center gap-[12px] py-[4px] text-left text-caption-ko whitespace-nowrap text-black"
              >
                <EmoticonIcon aria-hidden="true" width={24} height={24} />
                오늘입기
              </button>
              <div aria-hidden="true" className="my-[6px] h-px bg-gray/30" />
              <button
                type="button"
                onClick={() => onStyleMore(current)}
                className="flex items-center gap-[12px] py-[4px] text-left text-caption-ko whitespace-nowrap text-black"
              >
                <CachedIcon aria-hidden="true" width={24} height={24} />
                나만의 스타일로 추가 스타일링
              </button>
            </div>
          </div>
        )}
      </div>
      {/* 추천이 3개보다 적을 때 이유 (QA 홈 2). 0건은 큰 카드 안내가 대신한다 */}
      {fewerThanRequested && list.length > 0 && (
        <p className="mt-[8px] text-caption-ko text-black/60">
          코디가 {list.length}개뿐이에요
          {missingLabels.length > 0
            ? ` · 더 필요한 옷: ${missingLabels.join(', ')}`
            : ' · 옷을 더 등록해 보세요'}
        </p>
      )}
    </div>
  );
}
