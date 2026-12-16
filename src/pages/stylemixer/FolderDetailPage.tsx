import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import ConfirmDialog from '@/components/common/ConfirmDialog';
import { useHeader } from '@/components/layout/HeaderContext';
import { usePhotoRefresh } from '@/hooks/usePhotoRefresh';
import EntryPreview from '@/components/stylemixer/EntryPreview';
import FolderEntryCard from '@/components/stylemixer/FolderEntryCard';
import LoadingNotice from '@/components/stylemixer/LoadingNotice';
import { unsavePost } from '@/mocks/feed';
import {
  deleteOutfitFolder,
  deleteSavedOutfit,
  getFolderEntries,
  getOutfitFolder,
  peekFolderView,
  removePostFromFolders,
} from '@/mocks/outfitFolders';
import type { FolderEntry, OutfitFolder } from '@/types/stylemixer';

type LoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | {
      status: 'ready';
      folder: OutfitFolder;
      entries: FolderEntry[];
      /** 다음 묶음을 받을 표시. null이면 다 받았다 */
      nextCursor: string | null;
    };

/**
 * 폴더 안 (Figma 649:5598 빈 폴더, 649:5685 항목 있음 + "코디 추가")
 * 항목은 최신순 2열, 카드 높이는 내용에 따라 다르다
 * + 메뉴: 코디 추가 · 폴더 수정 · 폴더 삭제(한 번 더 확인). 항목 수정·삭제는 크게 보기에서 (Issue #128)
 * 서버는 항목을 나눠서 주므로, 목록 끝이 화면에 보이면 다음 묶음을 이어 받는다 (Issue #79)
 */
export default function FolderDetailPage() {
  const { folderId = '' } = useParams();
  const navigate = useNavigate();
  /* 전에 받은 폴더가 있으면 바로 보여 주고, 아래에서 새로 받아 바꾼다 (Issue #79) */
  const [state, setState] = useState<LoadState>(() => {
    const cached = peekFolderView(folderId);
    return cached
      ? {
          status: 'ready',
          folder: cached.folder,
          entries: cached.page.items,
          nextCursor: cached.page.next_cursor,
        }
      : { status: 'loading' };
  });
  /* 들어올 때 보내는 조회가 진행 중인지 (끝나면 새 사진 주소가 온다) */
  const loadingFirst = useRef(true);
  const refreshPhotos = usePhotoRefresh();
  /** 크게 보고 있는 항목 (다른 화면으로 가지 않고 위에 띄움) */
  /* id로 기억해서, 다시 받아 항목이 바뀌면(예: 비공개로 바뀜) 크게 보기도 새 항목을 보여 준다 (PR #82 리뷰) */
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  /* 이 화면에서 지운 항목. 지우기 전에 보낸 조회가 늦게 와도 다시 보이지 않게 그릴 때 뺀다 (Issue #128) */
  const [removedIds, setRemovedIds] = useState<string[]>([]);
  /* 폴더 삭제 확인 창 */
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string>();
  const deletingNow = useRef(false);

  useHeader({
    backTo: '/stylemixer',
    /* 없는 폴더에는 할 수 있는 일이 없다 */
    add:
      state.status === 'error'
        ? undefined
        : {
            label: '폴더 메뉴',
            menu: [
              {
                label: '코디 추가',
                onClick: () => navigate(`/stylemixer/folders/${folderId}/pick`),
              },
              {
                label: '폴더 수정',
                onClick: () => navigate(`/stylemixer/folders/${folderId}/edit`),
              },
              { label: '폴더 삭제', onClick: () => setConfirmingDelete(true) },
            ],
          },
  });

  useEffect(() => {
    let active = true;
    loadingFirst.current = true;
    Promise.all([getOutfitFolder(folderId), getFolderEntries(folderId)])
      .then(([folder, page]) => {
        if (!active) return;
        setState((prev) => {
          const fresh = {
            status: 'ready' as const,
            folder,
            entries: page.items,
            nextCursor: page.next_cursor,
          };
          /*
           * 기다리는 사이 다음 묶음까지 내려 봤으면: 첫 묶음은 새 응답으로 바꾸고(비공개 전환 등 반영),
           * 새 첫 묶음의 마지막 항목 뒤에 이어 받은 항목은 그대로 둔다 (목록이 줄지 않게, PR #82 리뷰)
           */
          if (prev.status !== 'ready' || prev.entries.length <= page.items.length) return fresh;
          const last = page.items.at(-1);
          const lastIndex = last ? prev.entries.findIndex((e) => e.id === last.id) : -1;
          if (lastIndex < 0) return fresh;
          const later = prev.entries
            .slice(lastIndex + 1)
            .filter((e) => !page.items.some((item) => item.id === e.id));
          return { ...fresh, entries: [...page.items, ...later], nextCursor: prev.nextCursor };
        });
      })
      .catch((e: unknown) => {
        /* 전에 받은 폴더를 보여 주는 중이면 그대로 둔다 */
        if (active && !peekFolderView(folderId)) {
          setState({
            status: 'error',
            message: e instanceof Error ? e.message : '폴더를 불러오지 못했어요',
          });
        }
      })
      .finally(() => {
        if (active) loadingFirst.current = false;
      });
    return () => {
      active = false;
    };
  }, [folderId]);

  /*
   * 게시물 사진 주소가 만료돼 깨졌으면 지금까지 받은 항목을 새 응답으로 바꾼다 (Issue #110).
   * 순서와 개수는 그대로 두어 보던 위치가 유지된다. 코디의 옷 사진은 useOutfitParts가 따로 받는다
   */
  function handleImageError(broken: FolderEntry) {
    if (state.status !== 'ready' || loadingFirst.current) return;
    if (broken.type !== 'post' || broken.post.status !== 'available') return;
    const count = state.entries.length;
    const missing = new Set(state.entries.map(({ id }) => id));
    refreshPhotos(folderId, broken.post.media[0]?.expires_at, async (signal) => {
      let cursor: string | undefined;
      /* 그 사이 앞에 새 항목이 들어와 밀렸을 수 있어 조금 더 본다 */
      for (let seen = 0; missing.size > 0 && seen < count + 20;) {
        const page = await getFolderEntries(folderId, cursor);
        if (signal.aborted) return;
        const fresh = new Map(page.items.map((item) => [item.id, item]));
        setState((current) =>
          current.status === 'ready' && current.folder.id === folderId
            ? { ...current, entries: current.entries.map((e) => fresh.get(e.id) ?? e) }
            : current,
        );
        page.items.forEach(({ id }) => missing.delete(id));
        if (!page.next_cursor || page.items.length === 0) return;
        seen += page.items.length;
        cursor = page.next_cursor;
      }
    });
  }

  const nextCursor = state.status === 'ready' ? state.nextCursor : null;

  /* 이 폴더 화면이 살아 있는 동안만 이어 받은 결과를 넣는다 (다른 폴더로 가거나 화면을 떠나면 버림) */
  const currentFolder = useRef(folderId);
  useEffect(() => {
    currentFolder.current = folderId;
    return () => {
      currentFolder.current = '';
    };
  }, [folderId]);

  /* 목록 끝이 보이면 다음 묶음. 받는 중이거나 실패했으면 기다린다 (실패하면 "다시 불러오기") */
  useEffect(() => {
    const end = endRef.current;
    if (!end || !nextCursor || loadingMore || moreError) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return;
      observer.disconnect();
      setLoadingMore(true);
      const active = () => currentFolder.current === folderId;
      getFolderEntries(folderId, nextCursor)
        .then((page) => {
          if (!active()) return;
          /*
           * 받는 사이 첫 묶음을 새로 받아 이어 받을 위치가 바뀌었으면 이 응답은 버린다.
           * 붙이면 그 사이 항목이 빠질 수 있다. 바뀐 위치부터 다시 이어 받는다 (PR #82 2차 리뷰)
           */
          setState((current) =>
            current.status === 'ready' && current.nextCursor === nextCursor
              ? {
                  ...current,
                  /* 이어 받는 사이 같은 항목이 다시 와도 한 번만 */
                  entries: [
                    ...current.entries,
                    ...page.items.filter((item) => !current.entries.some((e) => e.id === item.id)),
                  ],
                  nextCursor: page.next_cursor,
                }
              : current,
          );
        })
        .catch(() => {
          if (active()) setMoreError(true);
        })
        .finally(() => {
          if (active()) setLoadingMore(false);
        });
    });
    observer.observe(end);
    return () => observer.disconnect();
  }, [folderId, nextCursor, loadingMore, moreError]);

  async function handleDeleteFolder() {
    if (deletingNow.current) return;
    deletingNow.current = true;
    setDeleting(true);
    setDeleteError(undefined);
    try {
      await deleteOutfitFolder(folderId);
      /* 지우는 동안 다른 화면으로 갔으면 그대로 둔다 */
      if (currentFolder.current === folderId) navigate('/stylemixer', { replace: true });
    } catch {
      setDeleteError('폴더를 삭제하지 못했어요. 다시 시도해 주세요.');
    } finally {
      deletingNow.current = false;
      setDeleting(false);
    }
  }

  /** 코디 삭제 또는 게시물 저장 취소 (피드에서 📌를 끄는 것과 같다). 끝나면 크게 보기를 닫는다 */
  async function handleRemoveEntry(entry: FolderEntry) {
    if (entry.type === 'saved_outfit') await deleteSavedOutfit(entry.saved_outfit.id);
    else {
      await unsavePost(entry.post.post_id);
      await removePostFromFolders(entry.post.post_id);
    }
    setRemovedIds((prev) => [...prev, entry.id]);
    setPreviewId(null);
  }

  const deleteDialog = confirmingDelete && (
    <ConfirmDialog
      title="폴더를 삭제할까요?"
      description="폴더 안의 코디도 더 이상 볼 수 없어요."
      confirmLabel="삭제"
      danger
      error={deleteError}
      isSubmitting={deleting}
      onConfirm={handleDeleteFolder}
      onCancel={() => {
        setConfirmingDelete(false);
        setDeleteError(undefined);
      }}
    />
  );

  if (state.status === 'loading') {
    return (
      <main>
        <LoadingNotice message="폴더를 불러오고 있어요" />
        {deleteDialog}
      </main>
    );
  }
  if (state.status === 'error') {
    return (
      <main>
        <p className="mt-[37px] text-body2-ko text-black">{state.message}</p>
      </main>
    );
  }

  const { folder } = state;
  const entries = state.entries.filter((entry) => !removedIds.includes(entry.id));
  const preview = previewId ? (entries.find((e) => e.id === previewId) ?? null) : null;
  return (
    <main>
      <h1 className="mt-[37px] truncate text-body1-ko text-black">{folder.name}</h1>

      {entries.length === 0 && !nextCursor ? (
        /* 헤더와 NavBar 사이 가운데 (Issue #87) */
        <div className="pointer-events-none fixed inset-x-5 top-[100px] bottom-[90px] flex items-center justify-center">
          <p className="text-center text-caption-ko text-black/50">
            + 를 눌러 코디를 추가해 보세요
          </p>
        </div>
      ) : (
        <div className="mt-[14px] columns-2 gap-[12px]">
          {entries.map((entry) => (
            <FolderEntryCard
              key={entry.id}
              entry={entry}
              onOpen={(opened) => setPreviewId(opened.id)}
              onImageError={handleImageError}
            />
          ))}
        </div>
      )}

      {/* 다음 묶음을 받을 위치 표시 (보이지 않음) */}
      <div ref={endRef} aria-hidden="true" className="h-px" />
      {loadingMore && <p className="sr-only">항목을 더 불러오는 중</p>}
      {moreError && (
        <button
          type="button"
          onClick={() => setMoreError(false)}
          className="mx-auto mb-[24px] flex h-11 items-center text-caption-ko text-black underline"
        >
          항목을 더 불러오지 못했어요. 다시 불러오기
        </button>
      )}

      {preview && (
        <EntryPreview
          key={preview.id}
          entry={preview}
          onClose={() => setPreviewId(null)}
          onRepick={(outfit) =>
            navigate(`/stylemixer/folders/${folderId}/pick`, { state: { editing: outfit } })
          }
          onRemove={handleRemoveEntry}
          onImageError={handleImageError}
        />
      )}
      {deleteDialog}
    </main>
  );
}
