import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import FeedFilterBar from '@/components/feed/FeedFilterBar';
import FolderPicker from '@/components/feed/FolderPicker';
import PostTile, { type PostTileAction } from '@/components/feed/PostTile';
import RegistrationSheet from '@/components/feed/RegistrationSheet';
import Icon from '@/components/common/Icon';
import { getFeedPosts, setPostLiked, setPostSaved } from '@/mocks/feed';
import { addPostToFolder, canSavePosts, removePostFromFolders } from '@/mocks/outfitFolders';
import type { FeedFilter, FeedPost } from '@/types/feed';
import type { OutfitFolder } from '@/types/stylemixer';

/** 두 줄 벽돌 배치: 지금까지 더 짧은 줄에 다음 사진을 넣는다 */
function splitColumns(posts: FeedPost[]): [FeedPost[], FeedPost[]] {
  const columns: [FeedPost[], FeedPost[]] = [[], []];
  const heights = [0, 0];
  for (const post of posts) {
    const target = heights[0] <= heights[1] ? 0 : 1;
    columns[target].push(post);
    heights[target] += post.imageRatio;
  }
  return columns;
}

/**
 * 소셜 피드 (Issue #46, Figma 645:3784 · 648:4411 · 648:4464)
 * 필터 두 줄 + 오른쪽 위 올리기(+) + 두 줄 벽돌 배치 사진 (칸 높이 = 사용자가 올린 사진 비율)
 * 사진을 한 번 누르면 상세, 꾹 누르면 화면이 어두워지고 ♥/📌 버튼이 뜬다
 */
export default function FeedPage() {
  const navigate = useNavigate();
  const [filter, setFilter] = useState<FeedFilter>({ weathers: [], styles: [] });
  const [posts, setPosts] = useState<FeedPost[] | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [lastAction, setLastAction] = useState<PostTileAction | null>(null);
  /* 폴더 고르는 창을 띄운 게시물 */
  const [pickerPost, setPickerPost] = useState<FeedPost | null>(null);
  /* 등록 방법 창. 피드 위에 띄워야 닫을 때 + 버튼으로 포커스가 돌아온다 (PR #47 리뷰) */
  const [registering, setRegistering] = useState(false);

  useEffect(() => {
    let active = true;
    getFeedPosts(filter).then((data) => {
      if (active) setPosts(data);
    });
    return () => {
      active = false;
    };
  }, [filter]);

  /* 버튼이 열려 있을 때 Esc로 닫기 (폴더 창이 떠 있으면 그 창이 먼저 닫힌다) */
  useEffect(() => {
    if (!activeId || pickerPost) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setActiveId(null);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeId, pickerPost]);

  function replacePost(updated: FeedPost) {
    setPosts((current) => current?.map((p) => (p.id === updated.id ? updated : p)) ?? current);
  }

  function handleLongPress(post: FeedPost) {
    setActiveId(post.id);
    setLastAction(null);
  }

  async function handleLike(post: FeedPost) {
    setLastAction('like');
    replacePost(await setPostLiked(post.id, !post.liked));
  }

  /* 📌: 저장 안 됨 → 폴더 고르는 창 / 이미 저장됨 → 폴더에서 빼기 */
  async function handleSave(post: FeedPost) {
    if (!post.saved) {
      setPickerPost(post);
      return;
    }
    setLastAction('save');
    await removePostFromFolders(post.id);
    replacePost(await setPostSaved(post.id, false));
  }

  async function handlePickFolder(folder: OutfitFolder) {
    if (!pickerPost) return;
    const post = pickerPost;
    setPickerPost(null);
    setLastAction('save');
    await addPostToFolder(folder.id, post);
    replacePost(await setPostSaved(post.id, true));
  }

  const columns = splitColumns(posts ?? []);

  return (
    <main className="flex flex-col">
      <h1 className="sr-only">소셜 피드</h1>
      <div className="mt-[7px] flex items-start justify-between gap-2">
        {/* 필터는 남은 폭 안에서 줄어들고 칩 줄만 가로 스크롤 → 좁은 화면(320)에서도 + 가 밀려나지 않음 */}
        <div className="min-w-0 flex-1">
          <FeedFilterBar
            value={filter}
            onChange={(next) => {
              setActiveId(null);
              setFilter(next);
            }}
          />
        </div>
        <button
          type="button"
          aria-label="게시물 올리기"
          aria-haspopup="dialog"
          onClick={() => {
            setActiveId(null);
            setRegistering(true);
          }}
          className="-m-[10px] flex size-[44px] shrink-0 items-center justify-center"
        >
          <Icon name="add" />
        </button>
      </div>

      {posts === null && <p className="sr-only">게시물을 불러오는 중</p>}
      {posts?.length === 0 && (
        <p className="mt-[80px] text-center text-body1-ko text-black">
          조건에 맞는 게시물이 없어요
        </p>
      )}

      <div className="mt-[6px] flex items-start gap-[13px] px-[13px]">
        {columns.map((column, i) => (
          <div key={i} className="flex min-w-0 flex-1 flex-col gap-[13px]">
            {column.map((post) => (
              <PostTile
                key={post.id}
                post={post}
                active={activeId === post.id}
                lastAction={activeId === post.id ? lastAction : null}
                /* ♥/📌가 떠 있을 때 누르면 닫고 피드에 그대로 머문다 */
                onOpen={() => (activeId ? setActiveId(null) : navigate(`/feed/${post.id}`))}
                onLongPress={() => handleLongPress(post)}
                onLike={() => handleLike(post)}
                onSave={() => handleSave(post)}
              />
            ))}
          </div>
        ))}
      </div>

      {/* 사진을 눌렀을 때 화면 어둡게 (누르면 닫힘). 고른 사진만 위로 */}
      {activeId && (
        <button
          type="button"
          aria-label="닫기"
          onClick={() => setActiveId(null)}
          className="fixed inset-0 z-20 bg-black/30"
        />
      )}

      {pickerPost && (
        <FolderPicker
          onPick={handlePickFolder}
          onClose={() => setPickerPost(null)}
          blockedMessage={canSavePosts ? undefined : '피드가 연결되면 폴더에 저장할 수 있어요'}
        />
      )}

      {registering && (
        <RegistrationSheet
          onSelect={(photoUrl) => navigate('/feed/new', { state: { photoUrl } })}
          onClose={() => setRegistering(false)}
        />
      )}
    </main>
  );
}
