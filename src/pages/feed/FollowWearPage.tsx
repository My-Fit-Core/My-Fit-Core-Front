import { useContext, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { ApiError, createIdempotencyKey } from '@/apis/client';
import ArchiveStackIcon from '@/assets/images/feed/archive-stack.svg?react';
import matchingMascot from '@/assets/images/feed/matching-mascot.png';
import FolderPicker from '@/components/feed/FolderPicker';
import SavedOverlay from '@/components/feed/SavedOverlay';
import Button from '@/components/common/Button';
import LoadingNotice from '@/components/stylemixer/LoadingNotice';
import { MyProfileContext } from '@/hooks/useMyProfile';
import { FollowWearError, requestFollowWear } from '@/mocks/feed';
import { autoOutfitTitle, createSavedOutfit } from '@/mocks/outfitFolders';
import { auth } from '@/services/auth';
import type { FollowWearResult } from '@/types/feed';
import type { OutfitFolder, SavedOutfitCreate } from '@/types/stylemixer';
import { findMyGarment } from '@/utils/folderEntry';

type FailKind = FollowWearError['kind'];

/** 코디 저장 실패 안내. 데모 모드는 Mock이 만든 문구를 그대로 */
function saveErrorMessage(error: unknown) {
  if (error instanceof ApiError) {
    if (error.status === 429) return '요청이 많아요. 잠시 후 다시 시도해 주세요.';
    if (error.status === 409 || error.status === 422) {
      return '옷장에서 바뀐 옷이 있어 저장하지 못했어요. 따라입기를 다시 해 주세요.';
    }
    return '코디를 저장하지 못했어요. 다시 시도해 주세요.';
  }
  return error instanceof Error ? error.message : '코디를 저장하지 못했어요. 다시 시도해 주세요.';
}

/**
 * 내 옷장으로 따라입기 (Issue #46·#120, Figma 646:4245 · 648:4351 · 647:4297 · 648:4379)
 * 로딩 → 찾음(네 → 폴더 고르기 → 바로 저장 → 저장 완료 → 보관함 가기 = 스타일믹서, 아니요 → 상세)
 *      / 못 찾음(네 → 폴더 고르기 → 스타일믹서 옷 선택, 아니요 → 상세)
 * 로그인 상태는 POST /mimic-jobs, 데모 모드는 Mock
 */
export default function FollowWearPage() {
  const { postId = '' } = useParams();
  const navigate = useNavigate();
  /* 게시물 상세가 어느 목록에서 열렸는지 (돌아갈 때 그대로 돌려준다, Issue #162) */
  const { state } = useLocation();
  const account = useContext(MyProfileContext);
  const userId = account?.account.id;
  const accountSignal = account?.signal;
  /* 게시물마다 받은 결과 (없으면 매칭 중) */
  const [results, setResults] = useState<Record<string, FollowWearResult>>({});
  /* 게시물마다 실패 종류 (게시물 없음·못 하는 게시물·그 밖의 실패, PR #47 리뷰) */
  const [failures, setFailures] = useState<Record<string, FailKind>>({});
  /* 게시물마다 따라입기 요청 키. 다시 시도하면 새 키 (실패한 작업을 다시 받지 않게) */
  const requestKeys = useRef<Record<string, string>>({});
  const [picking, setPicking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  /* 저장 중복 방지: 연속 탭은 한 번만, 실패 후 같은 폴더면 같은 키·같은 본문 */
  const savingNow = useRef(false);
  const saveAttempt = useRef<{ key: string; body: SavedOutfitCreate } | null>(null);
  const result = results[postId];
  const failure = failures[postId];
  /* 로그인 상태는 계정 정보를 받은 뒤에 요청한다 */
  const ready = !auth || (userId !== undefined && accountSignal !== undefined);

  useEffect(() => {
    if (!ready || results[postId] || failures[postId]) return;
    const controller = new AbortController();
    const abortWithAccount = () => controller.abort();
    accountSignal?.addEventListener('abort', abortWithAccount, { once: true });
    requestKeys.current[postId] ??= createIdempotencyKey();
    requestFollowWear(
      postId,
      userId && accountSignal
        ? {
            userId,
            accountSignal,
            signal: controller.signal,
            idempotencyKey: requestKeys.current[postId],
          }
        : undefined,
    )
      .then((data) => {
        if (!controller.signal.aborted) setResults((prev) => ({ ...prev, [postId]: data }));
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        /* 데모 모드의 없는 게시물(Mock이 거절)은 게시물 없음 */
        const kind: FailKind =
          error instanceof FollowWearError ? error.kind : auth ? 'failed' : 'missing';
        setFailures((prev) => ({ ...prev, [postId]: kind }));
      });
    return () => {
      controller.abort();
      accountSignal?.removeEventListener('abort', abortWithAccount);
    };
  }, [postId, results, failures, ready, userId, accountSignal]);

  const backToPost = () => navigate(`/feed/${postId}`, { replace: true, state });

  function retry() {
    delete requestKeys.current[postId];
    setFailures((prev) => {
      const next = { ...prev };
      delete next[postId];
      return next;
    });
  }

  if (failure === 'missing') {
    return (
      <main className="mt-[75px] flex flex-col items-center gap-4 text-center">
        <p className="text-body1-ko text-black">게시물을 찾을 수 없어요</p>
        <Link to="/feed" replace className="text-caption-ko text-black underline">
          피드로 돌아가기
        </Link>
      </main>
    );
  }

  /* 옛 게시물(옷 연결 없음)·그 밖의 실패 (Figma에 없음, Issue #120) */
  if (failure) {
    return (
      <main className="mt-[75px] flex flex-col items-center gap-4 text-center">
        <p role="alert" className="text-body1-ko whitespace-pre-line text-black">
          {failure === 'unsupported'
            ? '이 게시물은\n따라입기를 할 수 없어요'
            : '따라입기를 하지 못했어요'}
        </p>
        {failure === 'failed' && (
          <Button size="short" onClick={retry}>
            다시 시도
          </Button>
        )}
        <button type="button" onClick={backToPost} className="text-caption-ko text-black underline">
          게시물로 돌아가기
        </button>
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
  const lastOdd = found.items.length % 2 === 1 ? found.items.length - 1 : -1;

  /* 폴더를 고르면 찾은 옷으로 만든 코디를 그 폴더에 바로 저장 */
  async function handlePickFolder(folder: OutfitFolder) {
    setPicking(false);
    if (savingNow.current) return;
    savingNow.current = true;
    setSaving(true);
    setSaveError(null);
    const garmentIds = found.items.map((item) => item.id);
    const sameAttempt = saveAttempt.current?.body.folder_ids?.[0] === folder.id;
    if (!sameAttempt) {
      const first = found.items[0];
      saveAttempt.current = {
        key: createIdempotencyKey(),
        body: {
          title: autoOutfitTitle(
            first?.name ?? findMyGarment(first?.id ?? '')?.name,
            garmentIds.length,
          ),
          garment_ids: garmentIds,
          folder_ids: [folder.id],
          ...(found.jobId ? { source_mimic_job_id: found.jobId } : {}),
        },
      };
    }
    const attempt = saveAttempt.current;
    try {
      if (!attempt) return;
      await createSavedOutfit(attempt.body, attempt.key);
      setSaved(true);
    } catch (error) {
      setSaveError(saveErrorMessage(error));
    } finally {
      savingNow.current = false;
      setSaving(false);
    }
  }

  return (
    <main className="flex flex-col items-center pb-[24px]">
      <p className="mt-[65px] text-center text-body1-ko whitespace-pre-line text-black">
        {
          '옷장에서 비슷한 아이템들을 발견했어요\n\n이 옷들로 하나의 스타일을 완성해\n보관함에 등록할까요?'
        }
      </p>
      {/* 2열. 홀수 개면 마지막 옷은 가운데 (3개 = Figma 배치, Issue #120) */}
      <ul className="mt-[36px] grid w-full grid-cols-2 justify-items-center gap-x-[63px] gap-y-[49px]">
        {found.items.map((item, i) => (
          <li
            key={item.id}
            className={`h-[118px] overflow-hidden rounded-codi bg-gray/20 ${
              i === lastOdd ? 'col-span-2 w-[136px]' : 'w-full'
            }`}
          >
            {item.imageUrl && (
              <img
                src={item.imageUrl}
                alt={item.name ?? ''}
                className="size-full object-contain p-[8px]"
              />
            )}
          </li>
        ))}
      </ul>
      {/* 네 + 아니요 (아니요는 Figma에 없음: 코디가 안 되는 옷만 찾았을 때, Issue #120) */}
      <div className="mt-[64px] flex gap-[20px]">
        <Button size="short" onClick={() => setPicking(true)} disabled={saved || saving}>
          네
        </Button>
        <Button size="short" variant="secondary" onClick={backToPost} disabled={saving}>
          아니요
        </Button>
      </div>
      {saveError && (
        <p role="alert" className="mt-[12px] text-center text-caption-ko text-black">
          {saveError}
        </p>
      )}

      {saving && <LoadingNotice message="코디를 저장하고 있어요" />}

      {picking && <FolderPicker onPick={handlePickFolder} onClose={() => setPicking(false)} />}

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
