import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ApiError } from '@/apis/client';
import { toServerWeatherTag } from '@/apis/feedPosts';
import ClosetEmptyState from '@/components/closet/ClosetEmptyState';
import ClosetReadStatus from '@/components/closet/ClosetReadStatus';
import RegistrationSheet from '@/components/feed/RegistrationSheet';
import SavedOverlay from '@/components/feed/SavedOverlay';
import Button from '@/components/common/Button';
import TextField from '@/components/common/TextField';
import WeatherChip from '@/components/common/WeatherChip';
import LoadingNotice from '@/components/stylemixer/LoadingNotice';
import { PURSUIT_STYLES, type PursuitStyleId } from '@/constants/pursuitStyles';
import { WEATHER_TAGS, type WeatherTagId } from '@/constants/weatherTags';
import { useAesthetics } from '@/hooks/useAesthetics';
import { useClosetItems } from '@/hooks/useClosetItems';
import {
  createFeedPost,
  createFeedUploadTask,
  discardFeedDraft,
  feedUploadFromServer,
  uploadFeedPost,
  type FeedUploadTask,
} from '@/mocks/feed';

/* 저장 완료 화면이 떠 있는 시간 */
const DONE_DELAY_MS = 3000;

/**
 * 피드의 등록 방법 창에서 고른 사진, 또는 캘린더 기록 저장 후 "네"로 넘어올 때 함께 오는 사진·추구미·날씨
 * (캘린더에서 고른 추구미·날씨는 미리 선택, Issue #117. 그 기록에서 입은 옷도, Issue #164)
 */
type UploadState = {
  photoUrl?: string;
  style?: PursuitStyleId | null;
  weather?: WeatherTagId | null;
  itemIds?: string[];
} | null;

type Step = 'compose' | 'items' | 'done';

/** 명세 garment_ids 최대 10개, caption 최대 2000자 */
const MAX_ITEMS = 10;
const MAX_CAPTION = 2000;

/** 사진 주소를 받지 못함 (캘린더에서 넘어온 서버 사진을 다시 받을 수 없을 때 등) */
class PhotoReadError extends Error {}

/** 고른 사진 주소(화면용 blob: 또는 서버 사진)를 올릴 파일로 */
async function readPhoto(url: string) {
  try {
    const response = await fetch(url);
    if (!response.ok) throw new PhotoReadError();
    return await response.blob();
  } catch {
    throw new PhotoReadError();
  }
}

/** 올리기 실패 안내 (Issue #117) */
function uploadErrorMessage(error: unknown) {
  if (error instanceof PhotoReadError) return '사진을 불러오지 못했어요. 사진을 다시 골라 주세요.';
  if (error instanceof ApiError) {
    if (error.code === 'UNSUPPORTED_PHOTO' || error.code === 'INVALID_PHOTO_SIZE') {
      return error.message;
    }
    if (error.status === 404 || error.status === 409) {
      return '고른 옷 중 옷장에 없는 옷이 있거나 사진을 확인하지 못했어요. 다시 시도해 주세요.';
    }
    if (error.status === 422) return '입력한 내용을 확인해 주세요.';
    if (error.status === 429) return '요청이 많아요. 잠시 후 다시 시도해 주세요.';
  }
  return '게시물을 올리지 못했어요. 다시 시도해 주세요.';
}

/**
 * 게시물 올리기 (Issue #46, Figma 648:4524 · 648:4551 · 648:4660 · 648:4715)
 * 등록 방법 아래 창 → 사진 + 추구미 + 날씨 + 내용 → 옷장에서 아이템 선택 → 완료
 * 캘린더에서 오면 사진·추구미·날씨가 채워진 상태로 시작 (바꿀 수 있음, Issue #117)
 * - 로그인 상태는 서버로 (Issue #117): 비공개 초안 → 사진 올리기·확인 → 공개.
 *   실패하면 같은 작업으로 다시 시도(끝난 단계는 건너뜀), 공개 전에 화면을 나가면 초안을 지운다
 * - 내용 입력칸은 Figma에 없다 (날씨 아래, 선택)
 */
export default function FeedUploadPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const uploadState = location.state as UploadState;
  const [photoUrl, setPhotoUrl] = useState<string | undefined>(uploadState?.photoUrl);
  const [style, setStyle] = useState<PursuitStyleId | null>(uploadState?.style ?? null);
  const [weather, setWeather] = useState<WeatherTagId | null>(uploadState?.weather ?? null);
  const [caption, setCaption] = useState('');
  const [step, setStep] = useState<Step>('compose');
  /* 캘린더 기록에서 입은 옷: 미리 선택하고 목록 맨 앞에 둔다 (선택을 풀어도 자리는 그대로, Issue #164) */
  const [wornIds] = useState(() => uploadState?.itemIds?.slice(0, MAX_ITEMS) ?? []);
  const [itemIds, setItemIds] = useState<string[]>(wornIds);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  /* 올릴 사진 파일을 읽지 못함 → "사진 다시 고르기" (PR #119 리뷰) */
  const [photoUnreadable, setPhotoUnreadable] = useState(false);
  /* 사진을 다시 고르는 중이면 그 전 사진. 창을 닫으면 되돌린다 (입력한 추구미·날씨·내용은 그대로) */
  const [repickFrom, setRepickFrom] = useState<string>();
  /* 옷 사진도 함께 공유 (기본 켜짐: 따라입기가 이 사진을 씀, 사용자 결정, BE #63) */
  const [shareItemImages, setShareItemImages] = useState(true);
  const { items: aesthetics } = useAesthetics();
  const closet = useClosetItems();

  /* 올리기 작업: 사진마다 하나. 실패 후 다시 누르면 같은 작업으로 이어서 (Issue #117) */
  const uploadTask = useRef<{ photoUrl: string; task: FeedUploadTask } | null>(null);
  /* 두 번 빠르게 눌러도 한 번만 (saving 상태는 다음 그리기에야 반영되므로) */
  const savingNow = useRef(false);
  /* 화면을 떠나면 올리던 요청을 멈추고, 공개하지 않은 초안을 지운다 */
  const leave = useRef<AbortController | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    leave.current = controller;
    return () => {
      controller.abort();
      if (uploadTask.current) discardFeedDraft(uploadTask.current.task);
    };
  }, []);
  /* 사진의 세로/가로 비율 (피드 칸 높이에 씀). 못 읽으면 undefined → 기본값 */
  const [imageRatio, setImageRatio] = useState<number | undefined>(undefined);

  /* 고른 사진의 실제 크기를 읽어 비율을 구한다 (PR #47 리뷰: 세로로 긴 사진이 잘리던 문제) */
  useEffect(() => {
    if (!photoUrl) return;
    let active = true;
    const image = new Image();
    image.onload = () => {
      if (active && image.naturalWidth > 0) {
        setImageRatio(image.naturalHeight / image.naturalWidth);
      }
    };
    /* 새로고침하면 고른 사진 주소가 사라진다 → 등록 방법 창부터 다시 */
    image.onerror = () => {
      if (!active) return;
      setImageRatio(undefined);
      setPhotoUrl(undefined);
    };
    image.src = photoUrl;
    return () => {
      active = false;
    };
  }, [photoUrl]);

  /* 아이템 선택: 목록 끝 표시가 화면에 들어오면 다음 옷을 불러온다 (코디 추가 화면과 같게) */
  const endRef = useRef<HTMLDivElement>(null);
  const { status, hasNextPage, isLoadingMore, isRefreshing, loadMore } = closet;
  const listError = closet.error ?? closet.paginationError;
  const wornNotLoaded = wornIds.some((id) => !closet.items.some((item) => item.id === id));
  const canLoadMore =
    step === 'items' &&
    status === 'success' &&
    hasNextPage &&
    !isLoadingMore &&
    !isRefreshing &&
    !listError;
  useEffect(() => {
    const end = endRef.current;
    if (!canLoadMore || !end) return;
    /* 입은 옷이 아직 받은 목록에 없으면 찾을 때까지 이어 받는다 */
    if (wornNotLoaded) {
      void loadMore();
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) void loadMore();
      },
      { rootMargin: '200px' },
    );
    observer.observe(end);
    return () => observer.disconnect();
  }, [canLoadMore, loadMore, wornNotLoaded]);

  /* 올리기 완료 화면: 3초 뒤 피드로 */
  useEffect(() => {
    if (step !== 'done') return;
    const timer = setTimeout(() => navigate('/feed', { replace: true }), DONE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [step, navigate]);

  /*
   * 아래 창을 닫으면: 앱 안에서 들어왔으면 이전 화면으로, 주소로 바로 들어왔으면 피드로
   * (React Router는 처음 연 화면의 key를 'default'로 둔다. 그때 -1은 앱 밖이라서, PR #47 리뷰)
   */
  if (!photoUrl) {
    const closeSheet = () => {
      if (repickFrom) {
        setPhotoUrl(repickFrom);
        setRepickFrom(undefined);
        return;
      }
      if (location.key !== 'default') navigate(-1);
      else navigate('/feed', { replace: true });
    };
    const selectPhoto = (url: string) => {
      setRepickFrom(undefined);
      setPhotoUrl(url);
    };
    return (
      <main>
        <h1 className="sr-only">게시물 올리기</h1>
        <RegistrationSheet onSelect={selectPhoto} onClose={closeSheet} />
      </main>
    );
  }

  /* 사진 다시 고르기: 등록 방법 창으로 돌아가고, 고른 뒤에는 사진·추구미 화면부터 */
  function repickPhoto() {
    setRepickFrom(photoUrl);
    setPhotoUrl(undefined);
    setPhotoUnreadable(false);
    setSaveError(null);
    setStep('compose');
  }

  /* 옷장에서 지워진 옷은 선택에서 뺀다 (목록을 다 받은 뒤) */
  const ownedIds = new Set(closet.items.map((item) => item.id));
  const picked =
    status === 'success' && !hasNextPage ? itemIds.filter((id) => ownedIds.has(id)) : itemIds;

  const listItems = [
    ...closet.items.filter(({ id }) => wornIds.includes(id)),
    ...closet.items.filter(({ id }) => !wornIds.includes(id)),
  ];

  function toggleItem(id: string) {
    setSaveError(null);
    setItemIds((ids) => {
      if (ids.includes(id)) return ids.filter((x) => x !== id);
      return ids.length >= MAX_ITEMS ? ids : [...ids, id];
    });
  }

  /* 옷이 0개면 올리지 않는다 (버튼과 여기 양쪽에서 막음, PR #47 리뷰) */
  async function handleComplete() {
    if (!photoUrl || !style || !weather || picked.length === 0 || savingNow.current) return;
    savingNow.current = true;
    setSaving(true);
    setSaveError(null);
    setPhotoUnreadable(false);
    const signal = leave.current?.signal;
    try {
      if (feedUploadFromServer) {
        const aestheticId = aesthetics?.find(({ code }) => code === style)?.id;
        if (!aestheticId) throw new Error('추구미 목록을 불러오지 못했어요');
        if (uploadTask.current?.photoUrl !== photoUrl) {
          if (uploadTask.current) discardFeedDraft(uploadTask.current.task);
          uploadTask.current = { photoUrl, task: createFeedUploadTask() };
        }
        const photo = await readPhoto(photoUrl);
        await uploadFeedPost(
          {
            caption: caption.trim(),
            aesthetic_id: aestheticId,
            weather_tag: toServerWeatherTag(weather),
            garment_ids: picked,
          },
          photo,
          uploadTask.current.task,
          { shareItemImages, signal },
        );
      } else {
        await createFeedPost({
          imageUrl: photoUrl,
          style,
          weather,
          itemIds: picked,
          imageRatio,
          caption: caption.trim(),
        });
      }
      if (signal?.aborted) return;
      setStep('done');
    } catch (error) {
      if (signal?.aborted) return;
      setSaveError(uploadErrorMessage(error));
      setPhotoUnreadable(error instanceof PhotoReadError);
    } finally {
      savingNow.current = false;
      if (!signal?.aborted) setSaving(false);
    }
  }

  if (step === 'items' || step === 'done') {
    return (
      <main className="flex flex-col pb-[24px]">
        <h1 className="sr-only">옷장에서 아이템 선택하기</h1>
        {(status === 'idle' || status === 'loading') && (
          <LoadingNotice message="옷장을 불러오고 있어요" />
        )}
        {status === 'error' && (
          <div className="mt-[50px]">
            <ClosetReadStatus
              error={closet.error}
              message="옷장을 불러오지 못했어요."
              retry={closet.retry}
            />
          </div>
        )}
        {/* 옷장이 비었으면 올릴 수 없다 → 옷장 화면과 같은 안내 + 옷 등록하기 */}
        {status === 'success' && closet.totalCount === 0 && (
          <ClosetEmptyState
            className="mt-[80px]"
            onRegister={() => navigate('/closet', { state: { registerOpen: true } })}
          />
        )}
        <p className="sr-only" aria-live="polite">
          {picked.length}개 선택됨{picked.length >= MAX_ITEMS && ` (최대 ${MAX_ITEMS}개)`}
        </p>
        <ul className="mt-[50px] grid grid-cols-2 gap-x-[15px] gap-y-[21px] px-[11px]">
          {listItems.map((item, i) => {
            const selected = picked.includes(item.id);
            return (
              <li key={item.id}>
                <button
                  type="button"
                  aria-pressed={selected}
                  aria-label={item.name || `옷장 아이템 ${i + 1}`}
                  onClick={() => toggleItem(item.id)}
                  className={`h-[159px] w-full overflow-hidden rounded-codi ${
                    selected ? 'bg-gray/40 outline-2 outline-black' : 'bg-gray/20'
                  }`}
                >
                  {item.imageUrl && (
                    <img
                      src={item.imageUrl}
                      alt=""
                      loading="lazy"
                      className="size-full object-cover"
                    />
                  )}
                </button>
              </li>
            );
          })}
        </ul>

        {/* 목록 끝: 화면에 들어오면 다음 옷을 불러온다 */}
        <div ref={endRef} aria-hidden="true" />
        {closet.paginationError ? (
          <div className="mt-[12px] px-[11px]">
            <ClosetReadStatus
              error={closet.paginationError}
              message="옷을 더 불러오지 못했어요."
              retry={closet.retry}
            />
          </div>
        ) : (
          status === 'success' &&
          hasNextPage && (
            <p role="status" className="mt-[12px] px-[11px] text-caption-ko text-black/50">
              옷을 더 불러오는 중이에요.
            </p>
          )
        )}

        {saveError && (
          <p role="alert" className="mt-[12px] px-[11px] text-caption-ko text-black">
            {saveError}
          </p>
        )}
        {photoUnreadable && (
          <button
            type="button"
            onClick={repickPhoto}
            className="mt-[4px] self-start px-[11px] text-caption-ko text-black underline"
          >
            사진 다시 고르기
          </button>
        )}

        {saving && <LoadingNotice message="게시물을 올리고 있어요" />}

        {/*
         * 옷 사진 공유 체크 + 완료: 목록 끝에 한 덩어리로 (화면에 고정하지 않음, 사용자 결정, PR #119).
         * 떠 있는 완료 버튼이 체크와 겹쳐 보이던 것을 없앴다
         */}
        <div className="mt-[36px] flex flex-col gap-[12px]">
          {/* 옷 사진도 함께 공유 (Figma에 없음, 기본 켜짐, BE #63) */}
          <label className="flex items-center gap-[8px] px-[11px] text-caption-ko text-black">
            <input
              type="checkbox"
              checked={shareItemImages}
              onChange={(event) => setShareItemImages(event.currentTarget.checked)}
              className="size-[18px] accent-black"
            />
            옷 사진도 함께 공유하기
          </label>
          <Button
            variant="secondary"
            onClick={handleComplete}
            disabled={saving || picked.length === 0}
          >
            완료
          </Button>
        </div>

        {step === 'done' && (
          <SavedOverlay
            message="게시물이 올라갔어요"
            onDismiss={() => navigate('/feed', { replace: true })}
          />
        )}
      </main>
    );
  }

  return (
    <main className="flex flex-col pb-[24px]">
      <h1 className="sr-only">게시물 올리기</h1>
      <div className="mt-[30px] h-[321px] overflow-hidden rounded-codi bg-gray/20">
        <img src={photoUrl} alt="선택된 사진" className="size-full object-cover" />
      </div>

      <p className="mt-[19px] text-caption-ko text-black">상세정보 입력:</p>

      <p id="upload-style-label" className="mt-[14px] text-body1-ko text-black">
        추구미 (택1)
      </p>
      {/*
       * 추구미도 날씨처럼 한 줄 (옆으로 밀어서 보기).
       * 날씨 칩과 같은 크기로 (WeatherChip pill, 캘린더 기록과 같게, Issue #117)
       */}
      <div
        role="radiogroup"
        aria-labelledby="upload-style-label"
        className="mt-[12px] flex gap-[8px] overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {(Object.keys(PURSUIT_STYLES) as PursuitStyleId[]).map((id) => (
          <WeatherChip
            key={id}
            type="pill"
            role="radio"
            aria-checked={style === id}
            state={style === id ? 'selected' : 'default'}
            onClick={() => setStyle(id)}
          >
            {PURSUIT_STYLES[id]}
          </WeatherChip>
        ))}
      </div>

      <p id="upload-weather-label" className="mt-[28px] text-body1-ko text-black">
        날씨:
      </p>
      {/* 날씨는 한 줄 (좁은 화면에서는 옆으로 밀어서 보기) */}
      <div
        role="radiogroup"
        aria-labelledby="upload-weather-label"
        className="mt-[12px] flex justify-between gap-[2px] overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {(Object.keys(WEATHER_TAGS) as WeatherTagId[]).map((id) => (
          <WeatherChip
            key={id}
            type="pill"
            role="radio"
            aria-checked={weather === id}
            state={weather === id ? 'selected' : 'default'}
            onClick={() => setWeather(id)}
          >
            {WEATHER_TAGS[id]}
          </WeatherChip>
        ))}
      </div>

      {/* 내용 (Figma에 없음, 선택, Issue #117) */}
      <label htmlFor="upload-caption" className="mt-[28px] text-body1-ko text-black">
        내용:
      </label>
      <TextField
        id="upload-caption"
        className="mt-[12px]"
        value={caption}
        maxLength={MAX_CAPTION}
        placeholder="오늘 코디를 소개해 주세요 (선택)"
        onChange={(event) => setCaption(event.currentTarget.value)}
      />

      <Button className="mt-[40px]" disabled={!style || !weather} onClick={() => setStep('items')}>
        옷장에서 아이템 선택하기
      </Button>
    </main>
  );
}
