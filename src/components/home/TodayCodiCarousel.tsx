import { useEffect, useRef, useState, type UIEvent } from 'react';
import CachedIcon from '@/assets/images/home/cached.svg?react';
import EmoticonIcon from '@/assets/images/home/emoticon.svg?react';
import type { CodiRecommendation } from '@/types/home';

export type TodayCodiCarouselProps = {
  /** 추천 코디 (Figma 기준 3개). null = 불러오는 중, 빈 배열 = 추천 0건 (안내 문구) */
  recommendations: CodiRecommendation[] | null;
  /** "오늘입기": 캘린더 OOTD 등록으로 */
  onWearToday: (codi: CodiRecommendation) => void;
  /** "나만의 스타일로 추가 스타일링": 스타일믹서로 */
  onStyleMore: (codi: CodiRecommendation) => void;
};

/* 아이템 칸 수 (Figma 72×72 세 칸) */
const ITEM_SLOT_COUNT = 3;

/**
 * 오늘의 AI 추천 코디 (Figma HOM-001 641:3301, 선택 시 649:6251)
 * - 큰 카드는 옆으로 스와이프해서 넘긴다. 아래 점으로 몇 번째인지 표시 (Figma에 없음, 추가)
 * - 오른쪽 칸 3개 = 지금 보이는 코디에 쓰인 내 옷장 아이템. 넘길 때마다 바뀐다
 * - 큰 카드를 누르면 진해지고 선택 메뉴(오늘입기 / 추가 스타일링)가 뜬다
 *   사진이 있으면 사진 위에 회색 40% 막 + 회색 테두리 2px로 선택을 표시한다 (Figma에 없음)
 */
export default function TodayCodiCarousel({
  recommendations,
  onWearToday,
  onStyleMore,
}: TodayCodiCarouselProps) {
  const [index, setIndex] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  /* 메뉴를 여는 큰 카드 영역과 메뉴. 이 둘 바깥(오른쪽 아이템 칸 포함)을 누르면 메뉴를 닫는다 */
  const cardAreaRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const list = recommendations ?? [];
  const current = list[index] ?? null;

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
    <div className="relative flex gap-[17px]">
      {/* 큰 카드 (스와이프) */}
      <div ref={cardAreaRef} className="relative h-[368px] min-w-0 flex-1">
        <div
          onScroll={handleScroll}
          className="flex h-full snap-x snap-mandatory overflow-x-auto rounded-codi [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {recommendations === null ? (
            <div
              aria-label="추천 코디 불러오는 중"
              className="h-full w-full shrink-0 rounded-codi bg-gray/20"
            />
          ) : list.length === 0 ? (
            <div className="flex h-full w-full shrink-0 flex-col items-center justify-center gap-[8px] rounded-codi bg-gray/20 px-[16px] text-center">
              <p className="text-body2-ko text-black">오늘 추천할 코디가 없어요</p>
              <p className="text-caption-ko text-black/60">옷장에 옷을 더 등록해 보세요</p>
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
                  menuOpen && i === index ? 'bg-gray/30' : 'bg-gray/20'
                }`}
              >
                {codi.imageUrl && (
                  <img src={codi.imageUrl} alt="" className="h-full w-full object-cover" />
                )}
                {/* 선택됨: 사진 위에 회색 반투명 막 + 회색 테두리 (사진이 배경을 덮어도 보이게) */}
                {menuOpen && i === index && codi.imageUrl && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-0 rounded-codi border-2 border-gray bg-gray/40"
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
            <li key={item?.id ?? i} className="size-[72px] overflow-hidden rounded-codi bg-gray/10">
              {item?.imageUrl && (
                <img src={item.imageUrl} alt="" className="h-full w-full object-cover" />
              )}
            </li>
          );
        })}
      </ul>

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
  );
}
