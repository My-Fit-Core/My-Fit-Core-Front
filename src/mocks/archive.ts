import likedOutfit1 from '@/assets/images/mypage/likes-1.jpg';
import likedOutfit2 from '@/assets/images/mypage/likes-2.jpg';
import likedOutfit3 from '@/assets/images/mypage/likes-3.jpg';
import likedOutfit4 from '@/assets/images/mypage/likes-4.jpg';
import likedOutfit5 from '@/assets/images/mypage/likes-5.jpg';
import likedOutfit6 from '@/assets/images/mypage/likes-6.jpg';
import postedOutfit from '@/assets/images/mypage/posts-1.jpg';

export type ArchiveKind = 'likes' | 'posts';

export type ArchiveItem = {
  id: string;
  imageUrl: string | null;
  author?: string;
};

// Figma의 두 목록은 2~6번째 코디 이미지를 공유한다.
const likedItems: ArchiveItem[] = [
  { id: 'like-1', imageUrl: likedOutfit1, author: '@fashion_user1' },
  { id: 'like-2', imageUrl: likedOutfit2, author: '@fashion_user3' },
  { id: 'like-3', imageUrl: likedOutfit3, author: '@very_long_fashion_username_example' },
  { id: 'like-4', imageUrl: likedOutfit4, author: '@fashion_user1' },
  { id: 'like-5', imageUrl: likedOutfit5, author: '@fashion_user3' },
  { id: 'like-6', imageUrl: likedOutfit6, author: '@fashion_user1' },
];

const postedItems: ArchiveItem[] = [
  postedOutfit,
  likedOutfit2,
  likedOutfit3,
  likedOutfit4,
  likedOutfit5,
  likedOutfit6,
].map((imageUrl, index) => ({
  id: `post-${index + 1}`,
  imageUrl,
}));

export function getArchiveItems(kind: ArchiveKind): ArchiveItem[] {
  return [...(kind === 'likes' ? likedItems : postedItems)];
}
