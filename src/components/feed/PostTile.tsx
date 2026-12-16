import { useEffect, useRef, useState, type ReactNode } from 'react';
import KeepIcon from '@/assets/images/feed/keep.svg?react';
import Icon from '@/components/common/Icon';
import type { FeedPost } from '@/types/feed';

export type PostTileAction = 'like' | 'save';

export type PostTileProps = {
  post: FeedPost;
  /** 좋아요·저장 버튼이 떠 있는지 */
  active: boolean;
  /** 마지막으로 누른 버튼 (그 위에 "좋아요" / "폴더에 저장하기" 글자) */
  lastAction: PostTileAction | null;
  /** 한 번 눌렀을 때 (상세로) */
  onOpen: () => void;
  /** 꾹 눌렀을 때 (♥ / 📌 버튼 열기) */
  onLongPress: () => void;
  onLike: () => void;
  onSave: () => void;
  /** 사진을 읽었을 때 실제 세로 ÷ 가로 (서버 게시물은 비율을 몰라서, Issue #87) */
  onImageRatio?: (ratio: number) => void;
  /** 사진을 못 불러왔을 때 (주소가 만료됐으면 피드가 다시 받는다, Issue #110) */
  onImageError?: () => void;
};

const LABEL: Record<PostTileAction, string> = { like: '좋아요', save: '폴더에 저장하기' };

/* 꾹 누름으로 보는 시간, 그동안 손가락이 이만큼 넘게 움직이면 스크롤로 본다 */
const LONG_PRESS_MS = 500;
const MOVE_TOLERANCE_PX = 10;

/** 둥근 버튼 (지름 35). 켜짐 = 검정 바탕 흰 아이콘 */
function ActionButton({
  on,
  label,
  onClick,
  children,
}: {
  on: boolean;
  label: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={on}
      onClick={onClick}
      className={`flex size-[35px] items-center justify-center rounded-full ${
        on ? 'bg-black text-white' : 'bg-white text-black'
      }`}
    >
      {children}
    </button>
  );
}

/**
 * 피드 사진 한 칸 (Figma 645:3784 · 648:4411 · 648:4464)
 * 한 번 누르면 상세, 꾹 누르면 ♥ 좋아요 / 📌 폴더에 저장하기 (화면 어둡게는 FeedPage가 처리)
 * 높이는 올린 사진의 비율(imageRatio)을 따른다
 */
export default function PostTile({
  post,
  active,
  lastAction,
  onOpen,
  onLongPress,
  onLike,
  onSave,
  onImageRatio,
  onImageError,
}: PostTileProps) {
  /* 사진을 못 읽었으면(주소 만료 등) 회색 칸만 */
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  /* 꾹 누름이 일어났으면 바로 뒤따르는 click(상세로)은 무시 */
  const longPressed = useRef(false);

  const cancel = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    start.current = null;
  };

  useEffect(() => cancel, []);

  function fireLongPress() {
    cancel();
    longPressed.current = true;
    onLongPress();
  }

  return (
    <div className={`relative ${active ? 'z-30' : ''}`}>
      <button
        type="button"
        onPointerDown={(e) => {
          longPressed.current = false;
          start.current = { x: e.clientX, y: e.clientY };
          timer.current = setTimeout(fireLongPress, LONG_PRESS_MS);
        }}
        onPointerMove={(e) => {
          if (!start.current) return;
          const moved = Math.hypot(e.clientX - start.current.x, e.clientY - start.current.y);
          if (moved > MOVE_TOLERANCE_PX) cancel();
        }}
        onPointerUp={cancel}
        onPointerLeave={cancel}
        onPointerCancel={cancel}
        /* 휴대폰 꾹 누름 메뉴·컴퓨터 오른쪽 클릭도 꾹 누름으로 */
        onContextMenu={(e) => {
          e.preventDefault();
          if (!longPressed.current) fireLongPress();
        }}
        /* 키보드: Shift+Enter 또는 메뉴 키 = 꾹 누름 */
        onKeyDown={(e) => {
          if ((e.key === 'Enter' && e.shiftKey) || e.key === 'ContextMenu') {
            e.preventDefault();
            fireLongPress();
          }
        }}
        onClick={() => {
          if (longPressed.current) {
            longPressed.current = false;
            return;
          }
          onOpen();
        }}
        aria-label={`${post.authorName}의 게시물 (꾹 누르면 좋아요·저장)`}
        className="block w-full touch-manipulation overflow-hidden rounded-codi bg-gray/20 select-none [-webkit-touch-callout:none]"
        style={{ aspectRatio: `1 / ${post.imageRatio}` }}
      >
        {post.imageUrl && post.imageUrl !== failedUrl && (
          <img
            src={post.imageUrl}
            alt=""
            draggable={false}
            onLoad={(e) => {
              const { naturalWidth, naturalHeight } = e.currentTarget;
              if (naturalWidth > 0) onImageRatio?.(naturalHeight / naturalWidth);
            }}
            onError={() => {
              setFailedUrl(post.imageUrl ?? null);
              onImageError?.();
            }}
            className="pointer-events-none size-full object-cover"
          />
        )}
      </button>

      {active && (
        <div className="absolute right-[8px] bottom-[8px] flex items-end gap-[4px]">
          <div className="relative">
            {lastAction === 'like' && (
              <span className="absolute bottom-full left-1/2 mb-[2px] -translate-x-1/2 text-caption-ko whitespace-nowrap text-black">
                {LABEL.like}
              </span>
            )}
            <ActionButton on={post.liked} label={LABEL.like} onClick={onLike}>
              <Icon name="like" />
            </ActionButton>
          </div>
          <div className="relative mb-[15px]">
            {lastAction === 'save' && (
              <span className="absolute right-0 bottom-full mb-[2px] text-caption-ko whitespace-nowrap text-black">
                {LABEL.save}
              </span>
            )}
            <ActionButton on={post.saved} label={LABEL.save} onClick={onSave}>
              <KeepIcon aria-hidden="true" width={24} height={24} />
            </ActionButton>
          </div>
        </div>
      )}
    </div>
  );
}
