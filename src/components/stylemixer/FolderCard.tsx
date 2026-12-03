import { Link } from 'react-router-dom';
import type { OutfitFolder } from '@/types/stylemixer';

export type FolderCardProps = {
  folder: OutfitFolder;
};

/**
 * 보관함 폴더 카드 (Figma 649:5258): 정사각형 대표 사진(모서리 10) + 아래 가운데 폴더 이름
 * 대표 사진이 없으면 Figma처럼 회색 칸
 */
export default function FolderCard({ folder }: FolderCardProps) {
  return (
    <Link to={`/stylemixer/folders/${folder.id}`} className="flex min-w-0 flex-col items-center">
      <span className="block aspect-square w-full overflow-hidden rounded-codi bg-gray">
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
    </Link>
  );
}
