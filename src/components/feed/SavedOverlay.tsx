import type { ReactNode } from 'react';

export type SavedOverlayProps = {
  message: string;
  /** 배경(빈 곳)을 눌렀을 때 */
  onDismiss: () => void;
  /** 글자 아래 추가 버튼 (예: 보관함 가기) */
  children?: ReactNode;
};

/**
 * 저장 완료 화면: 글자만 + 짙은 회색 반투명 블러 배경 (캘린더 저장 완료와 같은 모양)
 * Figma 648:4379는 체크 그림이지만 사용자 요청으로 이 모양으로 통일
 */
export default function SavedOverlay({ message, onDismiss, children }: SavedOverlayProps) {
  return (
    <div className="fixed inset-0 z-40 flex flex-col items-center justify-center gap-[32px]">
      <button
        type="button"
        aria-label="닫기"
        onClick={onDismiss}
        className="absolute inset-0 bg-gray/70 backdrop-blur-[6px]"
      />
      <p role="status" className="pointer-events-none relative text-subheading1-ko text-black">
        {message}
      </p>
      {children && <div className="relative">{children}</div>}
    </div>
  );
}
