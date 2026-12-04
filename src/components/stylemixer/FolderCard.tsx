import { Link } from 'react-router-dom';
import type { OutfitFolder } from '@/types/stylemixer';

export type FolderCardProps = {
  folder: OutfitFolder;
  /** 있으면 폴더로 들어가지 않고 이 폴더를 고른다 (소셜 저장) */
  onSelect?: (folder: OutfitFolder) => void;
};

const CARD = 'flex w-full min-w-0 flex-col items-center';

/**
 * 보관함 폴더 카드 (Figma 649:5258): 정사각형 대표 사진(모서리 10) + 아래 가운데 폴더 이름
 * 대표 사진이 없으면 Figma처럼 회색 칸
 */
export default function FolderCard({ folder, onSelect }: FolderCardProps) {
  const content = (
    <>
      {/* 고르는 화면은 배경이 회색이라 빈 칸을 흰색으로 */}
      <span
        className={`block aspect-square w-full overflow-hidden rounded-codi ${onSelect ? 'bg-white' : 'bg-gray'}`}
      >
        {folder.cover && (
          <img
            src={folder.cover.url}
            alt=""
            className={`size-full ${folder.cover.source === 'upload' ? 'object-cover' : 'bg-white object-contain'}`}
          />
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
