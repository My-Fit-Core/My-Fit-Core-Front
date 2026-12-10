import accountCheckArtwork from '@/assets/images/account-check-artwork.png';

export default function AccountCheckScreen() {
  return (
    <main className="entry-safe-area account-check-page grid min-h-dvh place-items-center bg-white">
      <div className="account-check-content flex w-full max-w-[260px] flex-col items-center">
        <img src={accountCheckArtwork} alt="" width={260} height={260} className="h-auto w-full" />
        <p role="status" className="flex min-h-5 items-center text-body1-ko">
          로그인 중이에요!
        </p>
        <div aria-hidden="true" className="account-check-dots mt-[27px]" />
      </div>
    </main>
  );
}
