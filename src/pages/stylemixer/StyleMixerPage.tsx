import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useHeader } from '@/components/layout/HeaderContext';
import FolderCard from '@/components/stylemixer/FolderCard';
import LoadingNotice from '@/components/stylemixer/LoadingNotice';
import { getOutfitFolders, peekOutfitFolders } from '@/mocks/outfitFolders';
import type { OutfitFolder } from '@/types/stylemixer';

/**
 * 스타일믹서 첫 화면 = 코디 보관함 폴더 목록 (Figma 649:5258, + 누름 649:5428)
 * 헤더는 로고형 + 폴더 추가 (NavBar 첫 화면이라 뒤로 가기 없음)
 */
export default function StyleMixerPage() {
  const navigate = useNavigate();
  /* 전에 받은 목록이 있으면 바로 보여 주고, 아래에서 새로 받아 바꾼다 (Issue #79) */
  const [folders, setFolders] = useState<OutfitFolder[] | null>(
    () => peekOutfitFolders()?.items ?? null,
  );
  const [error, setError] = useState<string | null>(null);

  useHeader({
    add: {
      label: '폴더 추가',
      menu: [{ label: '폴더 추가', onClick: () => navigate('/stylemixer/folders/new') }],
    },
  });

  useEffect(() => {
    let active = true;
    getOutfitFolders()
      .then((list) => active && setFolders(list.items))
      /* 전에 받은 목록을 보여 주는 중이면 그대로 두고, 처음일 때만 오류 문구 */
      .catch(() => active && !peekOutfitFolders() && setError('폴더를 불러오지 못했어요'));
    return () => {
      active = false;
    };
  }, []);

  return (
    <main>
      <h1 className="sr-only">내가 저장한 코디</h1>

      {/* 서버가 느려서(5~7초) 받는 동안 빈 화면 대신 안내 */}
      {!folders && !error && <LoadingNotice message="폴더를 불러오고 있어요" />}
      {error && <p className="mt-[30px] text-body2-ko text-black">{error}</p>}

      {/* 처음 가입한 사용자는 폴더가 없다. 헤더와 NavBar 사이 가운데 (Figma에 없음, Issue #87) */}
      {folders?.length === 0 && (
        <div className="pointer-events-none fixed inset-x-5 top-[100px] bottom-[90px] flex items-center justify-center">
          <p className="text-center text-caption-ko text-black/50">
            + 를 눌러 폴더를 만들어 보세요
          </p>
        </div>
      )}

      {folders && folders.length > 0 && (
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
