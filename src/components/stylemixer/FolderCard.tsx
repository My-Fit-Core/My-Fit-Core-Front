import { Link } from 'react-router-dom';
import type { OutfitFolder } from '@/types/stylemixer';
import type { CollageGarment } from '@/utils/collageLayout';
import OutfitCollage from './OutfitCollage';

export type FolderCardProps = {
  folder: OutfitFolder;
  /** 있으면 폴더로 들어가지 않고 이 폴더를 고른다 (소셜 저장) */
  onSelect?: (folder: OutfitFolder) => void;
};

const CARD = 'flex w-full min-w-0 flex-col items-center';

/** 표지 콜라주의 옷 (서버 position 순서 = 고른 순서) */
function coverGarments(folder: OutfitFolder): CollageGarment[] {
  return [...(folder.cover?.items ?? [])]
    .sort((a, b) => a.position - b.position)
    .map((item) => ({
      id: item.garment_id,
      imageUrl: item.image.url,
      classification: { category: item.category },
    }));
}

/**
 * 보관함 폴더 카드 (Figma 649:5258): 정사각형 대표 사진(모서리 10) + 아래 가운데 폴더 이름
 * - 최근 항목이 저장한 코디면 폴더 안과 같은 옷 콜라주 (cover.items, Issue #116)
 * - 직접 올린 사진·저장한 게시물은 사진 한 장, 대표 사진이 없으면 Figma처럼 회색 칸
 */
export default function FolderCard({ folder, onSelect }: FolderCardProps) {
  const collage = coverGarments(folder);
  const content = (
    <>
      {/* 고르는 화면은 배경이 회색이라 빈 칸을 흰색으로 */}
      <span
        className={`block aspect-square w-full overflow-hidden rounded-codi ${onSelect ? 'bg-white' : 'bg-gray'}`}
      >
        {collage.length > 0 ? (
          <span className="block size-full bg-white">
            <OutfitCollage garments={collage} className="size-full" />
          </span>
        ) : (
          folder.cover && (
            <img
              src={folder.cover.url}
              alt=""
              className={`size-full ${folder.cover.source === 'upload' ? 'object-cover' : 'bg-white object-contain'}`}
            />
          )
        )}
      </span>
      <span className="mt-[13px] w-full truncate text-center text-subheading1-ko text-black">
        {folder.name}
      </span>
    </>
  );

  if (onSelect) {
    return (
      <button type="button" onClick={() => onSelect(folder)} className={CARD}>
        {content}
      </button>
    );
  }
  return (
    <Link to={`/stylemixer/folders/${folder.id}`} className={CARD}>
      {content}
    </Link>
  );
}
