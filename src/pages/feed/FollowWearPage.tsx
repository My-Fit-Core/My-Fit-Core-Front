import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { createIdempotencyKey } from '@/apis/client';
import ArchiveStackIcon from '@/assets/images/feed/archive-stack.svg?react';
import matchingMascot from '@/assets/images/feed/matching-mascot.png';
import FolderPicker from '@/components/feed/FolderPicker';
import SavedOverlay from '@/components/feed/SavedOverlay';
import Button from '@/components/common/Button';
import { requestFollowWear } from '@/mocks/feed';
import { autoOutfitTitle, canSaveOutfits, createSavedOutfit } from '@/mocks/outfitFolders';
import type { FollowWearResult } from '@/types/feed';
import type { OutfitFolder } from '@/types/stylemixer';
import { findMyGarment } from '@/utils/folderEntry';

/**
 * 내 옷장으로 따라입기 (Issue #46, Figma 646:4245 · 648:4351 · 647:4297 · 648:4379)
 * 로딩 → 찾음(네 → 폴더 고르기 → 바로 저장 → 저장 완료 → 보관함 가기 = 스타일믹서)
 *      / 못 찾음(네 → 폴더 고르기 → 스타일믹서 옷 선택, 아니요 → 상세)
 */
export default function FollowWearPage() {
  const { postId = '' } = useParams();
  const navigate = useNavigate();
  /* 게시물마다 받은 결과 (없으면 매칭 중) */
  const [results, setResults] = useState<Record<string, FollowWearResult>>({});
  /* 게시물 자체가 없는 경우 (매칭 결과 0건 'not-found'와 구분, PR #47 리뷰) */
  const [missing, setMissing] = useState<Record<string, boolean>>({});
  const [picking, setPicking] = useState(false);
  const [saved, setSaved] = useState(false);
  const result = results[postId];

  useEffect(() => {
    if (results[postId] || missing[postId]) return;
    let active = true;
    requestFollowWear(postId)
      .then((data) => {
        if (active) setResults((prev) => ({ ...prev, [postId]: data }));
      })
      .catch(() => {
        if (active) setMissing((prev) => ({ ...prev, [postId]: true }));
      });
    return () => {
      active = false;
    };
  }, [postId, results, missing]);

  const backToPost = () => navigate(`/feed/${postId}`, { replace: true });

  if (missing[postId]) {
    return (
      <main className="mt-[75px] flex flex-col items-center gap-4 text-center">
        <p className="text-body1-ko text-black">게시물을 찾을 수 없어요</p>
        <Link to="/feed" replace className="text-caption-ko text-black underline">
          피드로 돌아가기
        </Link>
      </main>
    );
  }

  if (!result) {
    return (
      <main className="flex flex-col items-center">
        <p
          role="status"
          className="mt-[86px] text-center text-body1-ko leading-[2.2] whitespace-pre-line text-black"
        >
          {'잠시만 기다려주세요..\n나의 옷장과 매칭중입니다'}
        </p>
        <img src={matchingMascot} alt="" className="mt-[53px] size-[214px] object-contain" />
      </main>
    );
  }

  if (result.status === 'not-found') {
    return (
      <main className="flex flex-col items-center text-center">
        <p className="mt-[75px] text-body1-ko whitespace-pre-line text-black">
          {'아쉽게도 아직 비슷한 아이템들이\n옷장에 등록되어있지 않아\n유사 코디조합이 어려워요'}
        </p>
        <p className="mt-[39px] text-body1-ko whitespace-pre-line text-black">
          {'옷장에 새로운 아이템들을\n등록하시겠어요?'}
        </p>
        <div className="mt-[38px] flex gap-[20px]">
          <Button size="short" onClick={() => setPicking(true)}>
            네
          </Button>
          <Button size="short" variant="secondary" onClick={backToPost}>
            아니요
          </Button>
        </div>
        {picking && (
          <FolderPicker
            onPick={(folder) => navigate(`/stylemixer/folders/${folder.id}/pick`)}
            onClose={() => setPicking(false)}
          />
        )}
      </main>
    );
  }

  const found = result;

  /* 폴더를 고르면 찾은 옷으로 만든 코디를 그 폴더에 바로 저장 */
  async function handlePickFolder(folder: OutfitFolder) {
    setPicking(false);
    const garmentIds = found.items.map((item) => item.id);
    await createSavedOutfit(
      {
        title: autoOutfitTitle(findMyGarment(garmentIds[0] ?? '')?.name, garmentIds.length),
        garment_ids: garmentIds,
        folder_ids: [folder.id],
      },
      createIdempotencyKey(),
    );
    setSaved(true);
  }

  return (
    <main className="flex flex-col items-center">
      <p className="mt-[65px] text-center text-body1-ko whitespace-pre-line text-black">
        {
          '옷장에서 비슷한 아이템들을 발견했어요\n\n이 옷들로 하나의 스타일을 완성해\n보관함에 등록할까요?'
        }
      </p>
      <ul className="mt-[36px] grid w-full grid-cols-2 justify-items-center gap-x-[63px] gap-y-[49px]">
        {found.items.map((item, i) => (
          <li
            key={item.id}
            className={`h-[118px] overflow-hidden rounded-codi bg-gray/20 ${
              i === 2 ? 'col-span-2 w-[136px]' : 'w-full'
            }`}
          >
            {item.imageUrl && <img src={item.imageUrl} alt="" className="size-full object-cover" />}
          </li>
        ))}
      </ul>
      <Button size="short" className="mt-[64px]" onClick={() => setPicking(true)} disabled={saved}>
        네
      </Button>

      {picking && (
        <FolderPicker
          onPick={handlePickFolder}
          onClose={() => setPicking(false)}
          blockedMessage={canSaveOutfits ? undefined : '옷장이 연결되면\n코디를 저장할 수 있어요'}
        />
      )}

      {saved && (
        <SavedOverlay message="저장되었습니다!" onDismiss={backToPost}>
          <button
            type="button"
            onClick={() => navigate('/stylemixer')}
            className="flex flex-col items-center gap-[6px] text-caption-ko text-black"
          >
            <ArchiveStackIcon aria-hidden="true" width={24} height={24} />
            보관함 가기
          </button>
        </SavedOverlay>
      )}
    </main>
  );
}
