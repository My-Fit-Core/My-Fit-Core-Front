import { useState } from 'react';
import type { FolderEntry } from '@/types/stylemixer';
import { entryLabel, outfitImages } from '@/utils/folderEntry';
import OutfitCollage from './OutfitCollage';

export type FolderEntryCardProps = {
  entry: FolderEntry;
  /** 누르면 같은 화면에서 크게 보기 */
  onOpen: (entry: FolderEntry) => void;
};

/**
 * 폴더 안 항목 카드 (Figma 649:5685: 모서리 10, 높이가 제각각인 2열)
 * - 저장한 게시물: 첫 사진을 원래 비율 그대로. 사진이 없거나 깨지면 회색 3:4 상자에 "사진이 없는 게시물"
 * - 내가 만든 코디: 고른 옷 사진 묶음 (Figma에 없음, design-notes에 기록)
 */
export default function FolderEntryCard({ entry, onOpen }: FolderEntryCardProps) {
  const photo = entry.type === 'post' ? entry.post.media[0] : undefined;
  /* 사진 주소가 깨졌으면 사진 없는 게시물과 같게 보여 준다 */
  const [photoFailed, setPhotoFailed] = useState(false);

  return (
    <button
      type="button"
      aria-label={`${entryLabel(entry)} 크게 보기`}
      onClick={() => onOpen(entry)}
      className="mb-[12px] block w-full break-inside-avoid"
    >
      {entry.type === 'post' ? (
        <span className="block overflow-hidden rounded-codi bg-gray/70">
          {photo && !photoFailed ? (
            <img
              src={photo.url}
              alt=""
              onError={() => setPhotoFailed(true)}
              className="block w-full"
            />
          ) : (
            <span className="flex aspect-[3/4] w-full items-center justify-center text-caption-ko text-black/60">
              사진이 없는 게시물
            </span>
          )}
        </span>
      ) : (
        <OutfitCollage images={outfitImages(entry.saved_outfit.garment_ids)} />
      )}
    </button>
  );
}
