export type LoadingNoticeProps = {
  /** 상자 안 문구 (예: "폴더를 불러오고 있어요") */
  message: string;
};

/**
 * 서버에서 받는 동안 띄우는 안내 (Figma에 없음, Issue #79)
 * 캘린더 "포스트에도 게시할까요?"(Figma 654:4107) 확인창과 같은 모양에서 버튼만 뺐다:
 * 뒤 화면 흰색 60% + 블러, 가운데 303×67 흰 상자(테두리 gray, 모서리 codi) + body1 문구
 * 받는 동안에도 뒤로 가기·NavBar를 누를 수 있게 누름은 뒤 화면으로 통과시킨다
 */
export default function LoadingNotice({ message }: LoadingNoticeProps) {
  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col items-center justify-center bg-white/60 px-5 backdrop-blur-[6px]">
      <div className="flex h-[67px] w-[303px] max-w-full items-center justify-center rounded-codi border border-gray bg-white">
        <p role="status" className="text-body1-ko text-black">
          {message}
        </p>
      </div>
    </div>
  );
}
