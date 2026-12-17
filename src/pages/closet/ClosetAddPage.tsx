import { motion, testing, measurePhoto } from '@/comparison';
import { useContext, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { readAiNoticeStatus } from '@/apis/profile';
import ConfirmDialog from '@/components/common/ConfirmDialog';
import { useGarmentAnalysis, type ServerReview } from '@/hooks/useGarmentAnalysis';
import { MyProfileContext } from '@/hooks/useMyProfile';
import { demoLogin } from '@/services/auth';
import analyzingImage from '@/assets/images/closet/analyzing.png';
import emptyImage from '@/assets/images/closet/empty.png';
import errorImage from '@/assets/images/closet/error.png';
import loadingDot from '@/assets/images/closet/loading-dot.svg';
import activeLoadingDot from '@/assets/images/closet/loading-dot-active.svg';
import Button from '@/components/common/Button';
import ClosetPhotoPicker from '@/components/closet/ClosetPhotoPicker';
import PhotoCropDialog from '@/components/closet/PhotoCropDialog';
import { useHeader } from '@/components/layout/HeaderContext';
import { createMockDetectedItems, type ClosetMockOutcome } from '@/mocks/closetPhotoAnalysis';
import {
  backgroundRuns,
  completedRegistrationKeys,
  useClosetRegistration,
  type RegistrationEntryState,
} from './closetRegistration';

import './closetAnalysis.css';

type AnalysisState = { status: 'preview' | 'analyzing' | 'empty' | 'error' };

const DEMO_ANALYSIS_DELAY_MS = 1500;
const ANALYSIS_MESSAGES = {
  empty: {
    image: emptyImage,
    title: '옷을 인식하지 못했어요',
    description: '잠시 후 다시 분석하거나 다른 사진을 선택해 주세요',
  },
  error: {
    image: errorImage,
    title: '분석을 완료하지 못했어요',
    description: '잠시 후 다시 시도하거나 다른 사진을 선택해 주세요',
  },
};
/** 대기열 사진 미리보기. 주소는 보이는 동안만 만든다 */
function QueuedPhotoPreview({ file, label }: { file: File; label: string }) {
  const image = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const url = URL.createObjectURL(file);
    if (image.current) image.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file]);
  return <img ref={image} alt={label} className="size-full min-h-0 object-contain" />;
}

export default function ClosetAddPage() {
  const { photo } = useClosetRegistration();
  return <RegistrationPhoto key={photo?.previewUrl ?? 'picker'} />;
}

function RegistrationPhoto() {
  const navigate = useNavigate();
  const live = useContext(MyProfileContext);
  const [searchParams] = useSearchParams();
  const { key, pathname, search, hash, state } = useLocation();
  const entryState = state as RegistrationEntryState | null;
  const fromCloset = entryState?.fromCloset === true;
  const {
    photo,
    selectPhoto,
    clearPhoto,
    remainingPhotos,
    photos,
    setPhotos,
    analyzeAll,
    startAnalyzeAll,
    analysis: savedAnalysis,
    setAnalysis: setSavedAnalysis,
    serverReview,
    garmentReview,
    setServerReview,
  } = useClosetRegistration();
  const confirmPending = Boolean(garmentReview?.getSnapshot().confirm);
  const isChoosing = entryState?.chooseAnotherPhoto === true && !confirmPending;
  const photoUrl = photo?.previewUrl;

  const [noticeOpen, setNoticeOpen] = useState(false);
  const [noticeError, setNoticeError] = useState('');
  const [noticePending, setNoticePending] = useState(false);
  const noticeRequest = useRef<AbortController | null>(null);
  const [photoError, setPhotoError] = useState('');
  const [canPreviewPhoto, setCanPreviewPhoto] = useState(false);
  /** 자르는 사진: 몇 번째 사진인지와 미리보기 주소 (대기열 사진은 열 때 주소를 만든다) */
  const [crop, setCrop] = useState<{ index: number; url: string } | null>(null);
  const [page, setPage] = useState(0);
  const autoRun = useRef(false);
  const [demoAnalysis, setAnalysis] = useState<AnalysisState>({ status: 'preview' });
  const analysisTimer = useRef<number | null>(null);
  const hasShownMockError = useRef(false);
  const screenHeading = useRef<HTMLHeadingElement>(null);
  const server = useGarmentAnalysis(photo?.task, live?.signal);
  const status = demoLogin ? demoAnalysis.status : server.view.screen;
  const screen = photoUrl ? status : 'sources';
  const failure = !demoLogin && server.view.screen === 'error' ? server.view : null;
  const noticeRequired = server.view.screen === 'preview' ? server.view.noticeRequired : undefined;
  const regions = failure?.job?.overlap_regions;
  const showAction = !failure || !!failure.action;
  const primaryLabel = confirmPending
    ? '저장 결과 확인'
    : serverReview || savedAnalysis
      ? '검수 계속하기'
      : failure?.action === 'retry'
        ? '다시 분석하기'
        : failure?.action === 'resume' || (!demoLogin && photo?.task?.job)
          ? '분석 상태 확인'
          : status === 'preview'
            ? photos.length > 1 && !analyzeAll
              ? `${photos.length}장 모두 분석하기`
              : '이 사진 분석하기'
            : '다시 분석하기';

  useHeader({ type: 'back-only', onBack: handleBack });

  useLayoutEffect(() => () => noticeRequest.current?.abort(), []);

  useEffect(() => {
    return () => {
      if (analysisTimer.current !== null) window.clearTimeout(analysisTimer.current);
    };
  }, []);

  useEffect(() => {
    screenHeading.current?.focus({ preventScroll: true });
  }, [screen]);

  // 분석은 사진을 고른 뒤에만 바꿀 수 있다. 시작한 뒤에 자르면 결과를 잃는다
  const editable =
    Boolean(photo) &&
    !photo?.task?.job &&
    !serverReview &&
    !savedAnalysis &&
    !confirmPending &&
    !analyzeAll;
  const pages = editable ? photos : photos.slice(0, 1);

  // [모두 분석하기] 뒤 다음 사진은 저장하고 넘어오면 바로 이어서 분석한다 (미리 시작한 분석이 끝난 뒤)
  const nextPhoto = entryState?.nextPhoto === true;
  const task = photo?.task;
  const continueAnalysis = useEffectEvent(() => handleAnalyze());
  useEffect(() => {
    if (!analyzeAll || !nextPhoto || !canPreviewPhoto || status !== 'preview') return;
    if (autoRun.current) return;
    let active = true;
    void Promise.resolve(task && backgroundRuns.get(task)).then(() => {
      if (!active) return;
      autoRun.current = true;
      continueAnalysis();
    });
    return () => {
      active = false;
    };
  }, [analyzeAll, nextPhoto, canPreviewPhoto, status, task]);

  function openCrop(index: number) {
    const url = index === 0 ? photo?.previewUrl : URL.createObjectURL(photos[index]);
    if (url) setCrop({ index, url });
  }

  function closeCrop() {
    if (crop && crop.index > 0) URL.revokeObjectURL(crop.url);
    setCrop(null);
  }

  function handlePhotoSelected(file: File, rest: File[]) {
    selectPhoto(file, rest);
    if (isChoosing) closePhotoPicker();
  }

  function openReview(detectedItems: ReturnType<typeof createMockDetectedItems>) {
    navigate(
      {
        pathname: '/closet/review',
        search: searchParams.get('mock') === 'save-error' ? '?mock=save-error' : '',
      },
      { replace: !fromCloset, state: { detectedItems, fromCloset, addKey: key } },
    );
  }

  function openServerReview(result: ServerReview) {
    setServerReview(result);
    navigate('/closet/review', { replace: !fromCloset, state: { fromCloset, addKey: key } });
  }

  async function analyzeWithNotice(accept = false) {
    if (!live || live.signal.aborted || noticeRequest.current) return;
    if (accept && !noticeOpen) return;

    const retry = noticeRequired?.retry ?? failure?.action === 'retry';
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, live.signal]);
    noticeRequest.current = controller;
    setNoticeError('');
    setPhotoError('');
    try {
      if (accept) {
        setNoticePending(true);
        await live.save({ ai_notice_accepted: true }, signal);
      } else {
        const acceptedAt = readAiNoticeStatus(live.account);
        if (noticeRequired || acceptedAt === null) {
          setNoticeOpen(true);
          return;
        }
        if (acceptedAt === undefined) {
          setNoticePending(true);
          const accepted = await live.checkAiNotice(signal);
          signal.throwIfAborted();
          if (!accepted) {
            setNoticeOpen(true);
            return;
          }
        }
      }
      signal.throwIfAborted();
      setNoticeOpen(false);
      if (!photo) return;

      if (testing && !photo.task?.job) measurePhoto(photo.file, live.signal);
      if (remainingPhotos > 0 && !analyzeAll) startAnalyzeAll();
      void server.run(openServerReview, retry, () => setNoticeOpen(true));
    } catch {
      if (signal.aborted) return;
      if (accept) setNoticeError('동의를 저장하지 못했어요. 다시 시도해 주세요.');
      else setPhotoError('AI 이용 고지 동의 상태를 확인하지 못했어요. 다시 시도해 주세요.');
    } finally {
      noticeRequest.current = null;
      if (!signal.aborted) setNoticePending(false);
    }
  }

  function handleAnalyze() {
    if (!photoUrl || !canPreviewPhoto || analysisTimer.current !== null) return;

    if (!demoLogin) {
      if (serverReview) openServerReview(serverReview);
      else void analyzeWithNotice();
      return;
    }
    if (savedAnalysis) {
      openReview(savedAnalysis.detectedItems);
      return;
    }

    if (remainingPhotos > 0 && !analyzeAll) startAnalyzeAll();
    const mock = searchParams.get('mock');
    let outcome: ClosetMockOutcome = 'success';
    if (mock === 'empty') outcome = 'empty';
    if (mock === 'error' && !hasShownMockError.current) outcome = 'error';

    setPhotoError('');
    setAnalysis({ status: 'analyzing' });
    analysisTimer.current = window.setTimeout(() => {
      analysisTimer.current = null;
      if (outcome === 'success') {
        const detectedItems = createMockDetectedItems();
        setSavedAnalysis({ detectedItems, draft: null });
        openReview(detectedItems);
        return;
      }
      if (outcome === 'error') hasShownMockError.current = true;
      setAnalysis({ status: outcome });
    }, DEMO_ANALYSIS_DELAY_MS);
  }

  function handleBack() {
    if (noticeRequest.current) return;
    setPhotoError('');
    if (isChoosing) {
      closePhotoPicker();
      return;
    }
    if (analysisTimer.current !== null) {
      window.clearTimeout(analysisTimer.current);
      analysisTimer.current = null;
    }
    if (confirmPending) {
      if (fromCloset) navigate(-1);
      else navigate('/closet', { replace: true });
      return;
    }
    if (!photoUrl) {
      completedRegistrationKeys.add(key);
      if (fromCloset) navigate(-1);
      else navigate('/closet', { replace: true });
      return;
    }
    if (status === 'preview') {
      clearPhoto();
      return;
    }
    server.stop();
    setAnalysis({ status: 'preview' });
  }

  function handleChooseAnotherPhoto() {
    setPhotoError('');
    navigate({ pathname, search, hash }, { state: { ...entryState, chooseAnotherPhoto: true } });
  }

  function closePhotoPicker() {
    navigate(-1);
  }

  function handlePreviewError() {
    setCanPreviewPhoto(false);
    setPhotoError('사진을 열 수 없어요. 다른 사진을 선택해 주세요');
  }

  const message = failure
    ? { ...ANALYSIS_MESSAGES.error, title: failure.title, description: failure.description }
    : status === 'empty' || status === 'error'
      ? ANALYSIS_MESSAGES[status]
      : null;
  const headingClassName = 'text-subheading1-ko text-black outline-none!';

  return (
    <main className="flex min-h-[calc(100dvh-100px)] w-full flex-col bg-white pb-[max(32px,env(safe-area-inset-bottom))] text-black">
      {!photoUrl ? (
        <ClosetPhotoPicker inline onSelect={handlePhotoSelected} />
      ) : status === 'analyzing' ? (
        <section
          className={
            motion
              ? 'flex flex-1 flex-col items-center pt-6 text-center'
              : 'flex flex-1 flex-col items-center pt-[clamp(48px,calc(100dvh-654px),158px)] text-center'
          }
          role="status"
        >
          {motion ? (
            <div className="motion-scan relative h-[clamp(200px,45dvh,400px)] w-full overflow-hidden rounded-codi border border-gray/30 bg-white">
              <img src={photoUrl} alt="" className="size-full object-contain" />
            </div>
          ) : (
            <img src={analyzingImage} alt="" width={214} height={214} />
          )}
          <h1 ref={screenHeading} tabIndex={-1} className={`mt-9 ${headingClassName}`}>
            {server.view.screen === 'analyzing' ? server.view.label : 'AI가 옷을 분리하고 있어요'}
          </h1>
          <div className="mt-11 flex gap-2.5" aria-hidden="true">
            {['first', 'second', 'third'].map((dot) => (
              <span key={dot} className="relative">
                <img src={loadingDot} alt="" width={9} height={9} />
                <img
                  src={activeLoadingDot}
                  alt=""
                  width={9}
                  height={9}
                  className="closet-analysis-dot absolute inset-0 opacity-0"
                />
              </span>
            ))}
          </div>
          <p
            className={
              motion
                ? 'mt-6 text-caption-ko text-black/60'
                : 'mt-[clamp(32px,calc(100dvh-706px),106px)] text-caption-ko text-black/60'
            }
          >
            분석이 끝나면 결과를 확인할 수 있어요
          </p>
        </section>
      ) : (
        <>
          {status === 'preview' && (
            <section className="mt-[53px]">
              <h1 ref={screenHeading} tabIndex={-1} className={headingClassName}>
                이 사진을 분석할까요?
              </h1>
              <p className="mt-[17px] text-caption-ko text-black/60">
                의류가 겹치지 않게 보이는지 확인해 주세요
                {remainingPhotos > 0 && ` · 다음 사진 ${remainingPhotos}장`}
              </p>
              {/* 여러 장이면 옆으로 넘기며 사진마다 자르거나 뺀다 (분석 전에만) */}
              <div className="relative mt-5 h-[clamp(200px,calc(100dvh-360px),344px)]">
                <div
                  aria-label={pages.length > 1 ? '선택한 사진 목록' : undefined}
                  onScroll={(event) => {
                    const { scrollLeft, clientWidth } = event.currentTarget;
                    if (clientWidth > 0) setPage(Math.round(scrollLeft / clientWidth));
                  }}
                  className="flex size-full snap-x snap-mandatory overflow-x-auto overflow-y-hidden rounded-[20px] bg-[#faf7f3] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                >
                  {pages.map((file, index) => (
                    <div
                      key={`${index}:${file.name}:${file.size}:${file.lastModified}`}
                      className="relative grid size-full shrink-0 snap-center place-items-center overflow-hidden"
                    >
                      {index === 0 ? (
                        <img
                          key={photoUrl}
                          src={photoUrl}
                          alt="선택한 사진 미리보기"
                          onLoad={() => setCanPreviewPhoto(true)}
                          onError={handlePreviewError}
                          className={`size-full min-h-0 object-contain ${canPreviewPhoto ? '' : 'invisible'}`}
                        />
                      ) : (
                        <QueuedPhotoPreview file={file} label={`선택한 사진 ${index + 1}`} />
                      )}
                      {editable && canPreviewPhoto && (
                        <div className="absolute right-2 bottom-2 z-10 flex gap-2">
                          {pages.length > 1 && (
                            <button
                              type="button"
                              aria-label={`${index + 1}번째 사진 빼기`}
                              disabled={noticePending}
                              onClick={() => setPhotos(photos.filter((_, i) => i !== index))}
                              className="min-h-11 rounded-full bg-white/90 px-4 text-body2-ko text-black shadow"
                            >
                              빼기
                            </button>
                          )}
                          <button
                            type="button"
                            aria-label={
                              pages.length > 1 ? `${index + 1}번째 사진 자르기` : '자르기'
                            }
                            disabled={noticePending}
                            onClick={() => openCrop(index)}
                            className="min-h-11 rounded-full bg-white/90 px-4 text-body2-ko text-black shadow"
                          >
                            자르기
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
                {pages.length > 1 && (
                  <p className="pointer-events-none absolute top-2 left-2 rounded-full bg-black/60 px-3 py-1 text-caption-ko text-white">
                    {Math.min(page, pages.length - 1) + 1} / {pages.length}
                  </p>
                )}
              </div>
            </section>
          )}
          {message && (
            <section className="flex flex-col items-center pt-[clamp(36px,calc(100dvh-711px),101px)] text-center">
              {regions?.length ? (
                <div className="relative w-fit max-w-full">
                  <img
                    src={photoUrl}
                    alt="옷이 겹친 원본 사진"
                    className="block max-h-[214px] max-w-full"
                  />
                  {regions.map(({ bbox }, index) => {
                    if (
                      !Array.isArray(bbox) ||
                      bbox.length !== 4 ||
                      !bbox.every((n) => Number.isFinite(n) && n >= 0 && n <= 1)
                    )
                      return null;
                    const [left, top, right, bottom] = bbox;
                    if (right <= left || bottom <= top) return null;
                    return (
                      <span
                        key={index}
                        aria-hidden="true"
                        className="absolute ring-2 ring-error ring-inset"
                        style={{
                          left: left * 100 + '%',
                          top: top * 100 + '%',
                          width: (right - left) * 100 + '%',
                          height: (bottom - top) * 100 + '%',
                        }}
                      />
                    );
                  })}
                </div>
              ) : (
                <div className="grid size-[214px] place-items-center">
                  <img
                    src={message.image}
                    alt=""
                    width={status === 'empty' ? 214 : 205}
                    height={status === 'empty' ? 214 : 205}
                    className={
                      status === 'empty' ? 'translate-x-[10px]' : '-translate-x-1 translate-y-2'
                    }
                  />
                </div>
              )}
              <h1 ref={screenHeading} tabIndex={-1} className={`mt-6 ${headingClassName}`}>
                {message.title}
              </h1>
              <p className="mt-5 text-body2-ko text-black/60">{message.description}</p>
            </section>
          )}
          {photoError && (
            <p role="alert" className="mt-3 text-body2-ko text-[#8b3440]">
              {photoError}
            </p>
          )}
          <div className="mt-auto grid gap-[13px] pt-8">
            {showAction && (
              <Button
                state="selected"
                aria-pressed={undefined}
                disabled={!canPreviewPhoto || noticePending}
                onClick={handleAnalyze}
              >
                {primaryLabel}
              </Button>
            )}
            {confirmPending ? (
              <p role="status" className="text-caption-ko text-black/60">
                이전 사진의 저장 결과를 확인해 주세요.
              </p>
            ) : (
              <Button disabled={noticePending} onClick={handleChooseAnotherPhoto}>
                다른 사진 선택
              </Button>
            )}
          </div>
        </>
      )}
      {noticeOpen && (
        <ConfirmDialog
          title="AI 분석 이용 안내"
          description="의류를 검출하고 분류하기 위해 선택한 사진이 외부 AI 분석 서비스에 전송됩니다. 동의하시면 AI 분석을 진행할 수 있어요."
          error={noticeError}
          confirmLabel={noticePending ? '저장 중…' : '동의하고 분석하기'}
          isSubmitting={noticePending}
          onConfirm={() => void analyzeWithNotice(true)}
          onCancel={() => {
            if (!noticeRequest.current) setNoticeOpen(false);
          }}
        />
      )}
      {crop && photos[crop.index] && (
        <PhotoCropDialog
          file={photos[crop.index]}
          previewUrl={crop.url}
          onCancel={closeCrop}
          onCrop={(file) => {
            const index = crop.index;
            closeCrop();
            // 새 사진으로 바뀌므로 이전 분석 작업은 버린다 (업로드는 분석할 때 시작)
            if (file !== photos[index])
              setPhotos(photos.map((item, i) => (i === index ? file : item)));
          }}
        />
      )}
      {photoUrl && isChoosing && (
        <ClosetPhotoPicker
          onClose={closePhotoPicker}
          onPickerCancel={closePhotoPicker}
          onSelect={handlePhotoSelected}
        />
      )}
    </main>
  );
}
