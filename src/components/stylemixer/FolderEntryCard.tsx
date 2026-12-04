import type { FolderEntry } from '@/types/stylemixer';
import { entryLabel, outfitGarments } from '@/utils/folderEntry';
import OutfitCollage from './OutfitCollage';

export type FolderEntryCardProps = {
  entry: FolderEntry;
  /** 누르면 같은 화면에서 크게 보기 */
  onOpen: (entry: FolderEntry) => void;
};

/**
 * 폴더 안 항목 카드 (Figma 649:5685: 모서리 10, 높이가 제각각인 2열)
 * - 저장한 게시물: 첫 사진을 원래 비율 그대로
 * - 내가 만든 코디: 고른 옷 사진 묶음 (Figma에 없음, design-notes에 기록)
 */
export default function FolderEntryCard({ entry, onOpen }: FolderEntryCardProps) {
  const photo = entry.type === 'post' ? entry.post.media[0] : undefined;

  return (
    <button
      type="button"
      aria-label={`${entryLabel(entry)} 크게 보기`}
      onClick={() => onOpen(entry)}
      className="mb-[12px] block w-full break-inside-avoid"
    >
      {entry.type === 'post' ? (
        <span className="block overflow-hidden rounded-codi bg-gray/70">
          {photo ? (
            <img src={photo.url} alt="" className="block w-full" />
          ) : (
            <span className="block aspect-[3/4] w-full" />
          )}
        </span>
      ) : (
        <OutfitCollage
          className="aspect-square"
          garments={outfitGarments(entry.saved_outfit.garment_ids)}
        />
      )}
    </button>
  );
}
