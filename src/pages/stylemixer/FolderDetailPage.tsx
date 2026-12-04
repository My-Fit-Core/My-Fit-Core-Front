import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useHeader } from '@/components/layout/HeaderContext';
import AddMenu from '@/components/stylemixer/AddMenu';
import EntryPreview from '@/components/stylemixer/EntryPreview';
import FolderEntryCard from '@/components/stylemixer/FolderEntryCard';
import { getFolderEntries, getOutfitFolder } from '@/mocks/outfitFolders';
import type { FolderEntry, OutfitFolder } from '@/types/stylemixer';

type LoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; folder: OutfitFolder; entries: FolderEntry[] };

/**
 * 폴더 안 (Figma 649:5598 빈 폴더, 649:5685 항목 있음 + "코디 추가")
 * 항목은 최신순 2열, 카드 높이는 내용에 따라 다르다
 */
export default function FolderDetailPage() {
  const { folderId = '' } = useParams();
  const navigate = useNavigate();
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  /** 크게 보고 있는 항목 (다른 화면으로 가지 않고 위에 띄움) */
  const [preview, setPreview] = useState<FolderEntry | null>(null);

  useHeader({ backTo: '/stylemixer' });

  useEffect(() => {
    let active = true;
    Promise.all([getOutfitFolder(folderId), getFolderEntries(folderId)])
      .then(([folder, page]) => {
        if (active) setState({ status: 'ready', folder, entries: page.items });
      })
      .catch((e: unknown) => {
        if (active) {
          setState({
            status: 'error',
            message: e instanceof Error ? e.message : '폴더를 불러오지 못했어요',
          });
        }
      });
    return () => {
      active = false;
    };
  }, [folderId]);

  if (state.status === 'loading') return <main />;
  if (state.status === 'error') {
    return (
      <main>
        <p className="mt-[37px] text-body2-ko text-black">{state.message}</p>
      </main>
    );
  }

  const { folder, entries } = state;
  return (
    <main>
      <div className="mt-[37px] flex items-center justify-between gap-[12px]">
        <h1 className="min-w-0 truncate text-subheading1-ko text-black">{folder.name}</h1>
        <AddMenu
          actionLabel="코디 추가"
          onSelect={() => navigate(`/stylemixer/folders/${folder.id}/pick`)}
        />
      </div>

      {entries.length === 0 ? (
        <p className="mt-[120px] text-center text-caption-ko text-black/50">
          + 를 눌러 코디를 추가해 보세요
        </p>
      ) : (
        <div className="mt-[14px] columns-2 gap-[12px]">
          {entries.map((entry) => (
            <FolderEntryCard key={entry.id} entry={entry} onOpen={setPreview} />
          ))}
        </div>
      )}

      {preview && <EntryPreview entry={preview} onClose={() => setPreview(null)} />}
    </main>
  );
}
