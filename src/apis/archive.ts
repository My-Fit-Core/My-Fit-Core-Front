import { apiRequest } from '@/apis/client';
import type { FeedPostResponse } from '@/apis/feedPosts';

export type ArchiveKind = 'likes' | 'posts';

export type ArchiveItem =
  | { id: string; status: 'unavailable' }
  | {
      id: string;
      status: 'available';
      image: FeedPostResponse['media'][number] | null;
      author: string | null;
      isPrivate: boolean;
    };

type CursorPage<T> = { items: T[]; next_cursor: string | null };
type LikedPost =
  | { post_id: string; status: 'private' }
  | (FeedPostResponse & { post_id: string; status: 'available' });

function availablePost(post: FeedPostResponse, id: string): ArchiveItem {
  return {
    id,
    status: 'available',
    image: post.media[0] ?? null,
    author: post.author.display_name,
    isPrivate: post.visibility === 'private',
  };
}

export async function getArchivePage(
  kind: ArchiveKind,
  cursor: string | undefined,
  signal: AbortSignal,
): Promise<CursorPage<ArchiveItem>> {
  const options = { query: { cursor }, signal };
  if (kind === 'likes') {
    const page = await apiRequest<CursorPage<LikedPost>>('/me/likes', options);
    return {
      ...page,
      items: page.items.map((post) =>
        post.status === 'private'
          ? { id: post.post_id, status: 'unavailable' }
          : availablePost(post, post.post_id),
      ),
    };
  }
  const page = await apiRequest<CursorPage<FeedPostResponse>>('/me/posts', options);
  return { ...page, items: page.items.map((post) => availablePost(post, post.id)) };
}
