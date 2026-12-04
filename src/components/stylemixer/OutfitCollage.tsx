export type OutfitCollageProps = {
  /** 코디에 쓴 옷 사진 (고른 순서). 사진이 없는 옷은 null */
  images: (string | null)[];
  className?: string;
};

/**
 * 고른 옷 사진을 한 칸에 모은다 (구분선 없음, 배경은 옷장 카드 사진 칸과 같은 gray/12)
 * 1개 = 한 칸 / 2개 = 위아래 / 3개 = 위 2 + 아래 1 / 4개 이상 = 2×2, 넷째 칸에 "+남은 수"
 */
export default function OutfitCollage({ images, className }: OutfitCollageProps) {
  const shown = images.slice(0, 4);
  const rest = images.length - shown.length;
  const layout = [
    'grid aspect-square w-full overflow-hidden rounded-codi bg-gray/12',
    shown.length > 1 && 'grid-rows-2',
    shown.length > 2 && 'grid-cols-2',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={layout}>
      {shown.map((url, index) => (
        <div
          key={index}
          className={`relative min-h-0 ${shown.length === 3 && index === 2 ? 'col-span-2' : ''}`}
        >
          {url && <img src={url} alt="" className="size-full object-contain p-[8%]" />}
          {rest > 0 && index === shown.length - 1 && (
            <span className="absolute inset-0 flex items-center justify-center bg-black/30 text-subheading1-ko text-white">
              +{rest}
            </span>
          )}
        </div>
      ))}
    </div>
  );
}
