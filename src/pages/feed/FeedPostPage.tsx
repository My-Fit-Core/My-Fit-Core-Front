import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import FollowWearIcon from '@/assets/images/feed/follow-wear.svg?react';
import Icon from '@/components/common/Icon';
import { PURSUIT_STYLES } from '@/constants/pursuitStyles';
import { WEATHER_TAGS } from '@/constants/weatherTags';
import { getFeedPost, setPostLiked } from '@/mocks/feed';
import type { FeedPost } from '@/types/feed';

/** '2026-10-06' → '2026년 10월 6일' */
/** 게시 시각(ISO)을 휴대폰 시간대 기준 "2026년 10월 6일"로 */
function formatDate(createdAt: string): string {
  const date = new Date(createdAt);
  return `${date.getFullYear()}년 ${date.getMonth() + 1}월 ${date.getDate()}일`;
}

/**
 * 게시물 상세 (Issue #46, Figma 646:4199)
 * 사진 · 좋아요 · 내 옷장으로 따라입기 · 작성자 · 날짜 · 추구미/날씨 · 사용된 아이템
 */
export default function FeedPostPage() {
  const { postId = '' } = useParams();
  const navigate = useNavigate();
  /* undefined = 불러오는 중, null = 없음 */
  const [posts, setPosts] = useState<Record<string, FeedPost | null>>({});
  const post = posts[postId];

  useEffect(() => {
    if (postId in posts) return;
    let active = true;
    getFeedPost(postId).then((data) => {
      if (active) setPosts((prev) => ({ ...prev, [postId]: data }));
    });
    return () => {
      active = false;
    };
  }, [postId, posts]);

  if (post === undefined) return <p className="sr-only">게시물을 불러오는 중</p>;

  if (post === null) {
    return (
      <main className="mt-[53px] flex flex-col items-center gap-4 text-center">
        <p className="text-body1-ko text-black">게시물을 찾을 수 없어요</p>
        <Link to="/feed" className="text-caption-ko text-black underline">
          피드로 돌아가기
        </Link>
      </main>
    );
  }

  async function toggleLike(current: FeedPost) {
    const updated = await setPostLiked(current.id, !current.liked);
    setPosts((prev) => ({ ...prev, [current.id]: updated }));
  }

  return (
    <main className="flex flex-col pb-[40px]">
      <div className="mt-[12px] h-[361px] overflow-hidden rounded-codi bg-gray/20">
        {post.imageUrl && (
          <img src={post.imageUrl} alt="게시물 사진" className="size-full object-cover" />
        )}
      </div>

      <div className="mt-[12px] flex items-center gap-[24px]">
        <button
          type="button"
          onClick={() => toggleLike(post)}
          aria-pressed={post.liked}
          aria-label={`좋아요 ${post.likeCount}개`}
          className="-my-[10px] flex h-[44px] items-center gap-[6px]"
        >
          <span
            className={`flex size-[24px] items-center justify-center rounded-full ${
              post.liked ? 'bg-black text-white' : 'text-black'
            }`}
          >
            <Icon name="like" size={post.liked ? 18 : 24} />
          </span>
          <span className="text-body2-ko text-gray">{post.likeCount}</span>
        </button>
        <button
          type="button"
          onClick={() => navigate(`/feed/${post.id}/follow`)}
          className="-my-[10px] flex h-[44px] items-center gap-[2px] text-caption-ko text-black"
        >
          <FollowWearIcon aria-hidden="true" width={24} height={24} />내 옷장으로 따라입기
        </button>
      </div>

      <div className="mt-[18px] flex items-baseline gap-[20px]">
        <p className="text-subheading2-ko text-black">{post.authorName}</p>
        <p className="text-caption-ko text-gray">{formatDate(post.createdAt)}</p>
      </div>
      {/* 추구미 이름에 /가 들어가서 날씨와 줄을 나눈다 */}
      <p className="mt-[10px] text-body1-ko text-black">{PURSUIT_STYLES[post.style]}</p>
      <p className="mt-[4px] text-body1-ko text-black">{WEATHER_TAGS[post.weather]}</p>

      <p className="mt-[16px] text-caption-ko text-black">사용된 사용자 아이템:</p>
      <ul className="mt-[7px] grid grid-cols-2 gap-x-[63px] gap-y-[21px]">
        {post.items.map((item) => (
          <li key={item.id} className="h-[118px] overflow-hidden rounded-codi bg-gray/20">
            {item.imageUrl && <img src={item.imageUrl} alt="" className="size-full object-cover" />}
          </li>
        ))}
      </ul>
    </main>
  );
}
