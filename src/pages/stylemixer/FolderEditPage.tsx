import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useHeader } from '@/components/layout/HeaderContext';
import FolderCreateForm from '@/components/stylemixer/FolderCreateForm';
import LoadingNotice from '@/components/stylemixer/LoadingNotice';
import { getOutfitFolder, peekFolderView } from '@/mocks/outfitFolders';
import type { OutfitFolder } from '@/types/stylemixer';

/**
 * 폴더 수정 (Figma에 없음, Issue #128): 폴더 추가 화면에 지금 이름·대표 사진을 채워 보여 준다.
 * 저장하면 폴더 안으로
 */
export default function FolderEditPage() {
  const { folderId = '' } = useParams();
  const navigate = useNavigate();
  const folderPath = `/stylemixer/folders/${folderId}`;
  /* 폴더 안에서 오면 방금 받은 폴더 정보를 바로 쓴다. 주소로 바로 열었으면 새로 받는다 */
  const [folder, setFolder] = useState<OutfitFolder | null>(
    () => peekFolderView(folderId)?.folder ?? null,
  );
  const [error, setError] = useState<string | null>(null);
  useHeader({ backTo: folderPath });

  const loaded = folder !== null;
  useEffect(() => {
    if (loaded) return;
    let active = true;
    getOutfitFolder(folderId)
      .then((found) => active && setFolder(found))
      .catch((e: unknown) => {
        if (active) setError(e instanceof Error ? e.message : '폴더를 불러오지 못했어요');
      });
    return () => {
      active = false;
    };
  }, [folderId, loaded]);

  return (
    <main>
      <h1 className="sr-only">폴더 수정</h1>
      {error && <p className="mt-[37px] text-body2-ko text-black">{error}</p>}
      {!folder && !error && <LoadingNotice message="폴더를 불러오고 있어요" />}
      {folder && (
        <FolderCreateForm folder={folder} onSaved={() => navigate(folderPath, { replace: true })} />
      )}
    </main>
  );
}
