import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useHeader } from '@/components/layout/HeaderContext';
import FolderCard from '@/components/stylemixer/FolderCard';
import { getOutfitFolders } from '@/mocks/outfitFolders';
import type { OutfitFolder } from '@/types/stylemixer';

/**
 * 스타일믹서 첫 화면 = 코디 보관함 폴더 목록 (Figma 649:5258, + 누름 649:5428)
 * 헤더는 로고형 + 폴더 추가 (NavBar 첫 화면이라 뒤로 가기 없음)
 */
export default function StyleMixerPage() {
  const navigate = useNavigate();
  const [folders, setFolders] = useState<OutfitFolder[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useHeader({
    add: { label: '폴더 추가', menu: true, onClick: () => navigate('/stylemixer/folders/new') },
  });

  useEffect(() => {
    let active = true;
    getOutfitFolders()
      .then((list) => active && setFolders(list.items))
      .catch(() => active && setError('폴더를 불러오지 못했어요'));
    return () => {
      active = false;
    };
  }, []);

  return (
    <main>
      <h1 className="sr-only">내가 저장한 코디</h1>

      {error && <p className="mt-[30px] text-body2-ko text-black">{error}</p>}

      {folders && (
        <ul className="mt-[30px] grid grid-cols-2 gap-x-[15px] gap-y-[46px]">
          {folders.map((folder) => (
            <li key={folder.id} className="min-w-0">
              <FolderCard folder={folder} />
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
