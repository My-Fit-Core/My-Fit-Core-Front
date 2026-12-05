import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import analyzingImage from '@/assets/images/closet/analyzing.png';
import emptyImage from '@/assets/images/closet/empty.png';
import errorImage from '@/assets/images/closet/error.png';
import loadingDot from '@/assets/images/closet/loading-dot.svg';
import activeLoadingDot from '@/assets/images/closet/loading-dot-active.svg';
import Button from '@/components/common/Button';
import ClosetPhotoPicker from '@/components/closet/ClosetPhotoPicker';
import { useHeader } from '@/components/layout/HeaderContext';
import { createMockDetectedItems, type ClosetMockOutcome } from '@/mocks/closetPhotoAnalysis';
import {
  completedRegistrationKeys,
  useClosetRegistration,
  type RegistrationEntryState,
} from './closetRegistration';

import './closetAnalysis.css';

type AnalysisState = { status: 'preview' | 'analyzing' | 'empty' | 'error' };

const ANALYSIS_DELAY_MS = 1500;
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
export default function ClosetAddPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { key, pathname, search, hash, state } = useLocation();
  const entryState = state as RegistrationEntryState | null;
  const fromCloset = entryState?.fromCloset === true;
  const isChoosing = entryState?.chooseAnotherPhoto === true;
  const {
    photo,
    selectPhoto,
    clearPhoto,
    analysis: savedAnalysis,
    setAnalysis: setSavedAnalysis,
  } = useClosetRegistration();
  const photoUrl = photo?.previewUrl;
  const [photoError, setPhotoError] = useState('');
  const [canPreviewPhoto, setCanPreviewPhoto] = useState(false);
  const [analysis, setAnalysis] = useState<AnalysisState>({ status: 'preview' });
  const analysisTimer = useRef<number | null>(null);
  const hasShownMockError = useRef(false);
  const screenHeading = useRef<HTMLHeadingElement>(null);
  const screen = photoUrl ? analysis.status : 'sources';

  useHeader({ type: 'back-only', onBack: handleBack });

  useEffect(() => {
    return () => {
      if (analysisTimer.current !== null) window.clearTimeout(analysisTimer.current);
    };
  }, []);

  useEffect(() => {
    screenHeading.current?.focus({ preventScroll: true });
  }, [screen]);

  function handlePhotoSelected(file: File) {
    selectPhoto(file);
    if (isChoosing) closePhotoPicker();
    setPhotoError('');
    setCanPreviewPhoto(false);
    hasShownMockError.current = false;
    setAnalysis({ status: 'preview' });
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

  function handleAnalyze() {
    if (!photoUrl || !canPreviewPhoto || analysisTimer.current !== null) return;

    if (savedAnalysis) {
      openReview(savedAnalysis.detectedItems);
      return;
    }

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
    }, ANALYSIS_DELAY_MS);
  }

  function handleBack() {
    setPhotoError('');
    if (isChoosing) {
      closePhotoPicker();
      return;
    }
    if (analysisTimer.current !== null) {
      window.clearTimeout(analysisTimer.current);
      analysisTimer.current = null;
    }
    if (!photoUrl) {
      completedRegistrationKeys.add(key);
      if (fromCloset) navigate(-1);
      else navigate('/closet', { replace: true });
      return;
    }
    if (analysis.status === 'preview') {
      clearPhoto();
      return;
    }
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

  const message =
    analysis.status === 'empty' || analysis.status === 'error'
      ? ANALYSIS_MESSAGES[analysis.status]
      : null;
  const headingClassName = 'text-subheading1-ko text-black outline-none!';

  return (
    <main className="flex min-h-[calc(100dvh-100px)] w-full flex-col bg-white pb-[max(32px,env(safe-area-inset-bottom))] text-black">
      {!photoUrl ? (
        <ClosetPhotoPicker inline onSelect={handlePhotoSelected} />
      ) : analysis.status === 'analyzing' ? (
        <section
          className="flex flex-1 flex-col items-center pt-[clamp(48px,calc(100dvh-654px),158px)] text-center"
          role="status"
        >
          <img src={analyzingImage} alt="" width={214} height={214} />
          <h1 ref={screenHeading} tabIndex={-1} className={`mt-9 ${headingClassName}`}>
            AI가 옷을 분리하고 있어요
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
          <p className="mt-[clamp(32px,calc(100dvh-706px),106px)] text-caption-ko text-black/60">
            분석이 끝나면 결과를 확인할 수 있어요
          </p>
        </section>
      ) : (
        <>
          {analysis.status === 'preview' && (
            <section className="mt-[53px]">
              <h1 ref={screenHeading} tabIndex={-1} className={headingClassName}>
                이 사진을 분석할까요?
              </h1>
              <p className="mt-[17px] text-caption-ko text-black/60">
                의류가 겹치지 않게 보이는지 확인해 주세요
              </p>
              <div className="mt-5 grid h-[clamp(200px,calc(100dvh-360px),344px)] place-items-center overflow-hidden rounded-[20px] bg-[#faf7f3]">
                <img
                  key={photoUrl}
                  src={photoUrl}
                  alt="선택한 사진 미리보기"
                  onLoad={() => setCanPreviewPhoto(true)}
                  onError={handlePreviewError}
                  className={`size-full min-h-0 object-contain ${canPreviewPhoto ? '' : 'invisible'}`}
                />
              </div>
            </section>
          )}
          {message && (
            <section className="flex flex-col items-center pt-[clamp(36px,calc(100dvh-711px),101px)] text-center">
              <div className="grid size-[214px] place-items-center">
                <img
                  src={message.image}
                  alt=""
                  width={analysis.status === 'empty' ? 214 : 205}
                  height={analysis.status === 'empty' ? 214 : 205}
                  className={
                    analysis.status === 'empty'
                      ? 'translate-x-[10px]'
                      : '-translate-x-1 translate-y-2'
                  }
                />
              </div>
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
            <Button
              state="selected"
              aria-pressed={undefined}
              disabled={!canPreviewPhoto}
              onClick={handleAnalyze}
            >
              {savedAnalysis
                ? '검수 계속하기'
                : analysis.status === 'preview'
                  ? '이 사진 분석하기'
                  : '다시 분석하기'}
            </Button>
            <Button onClick={handleChooseAnotherPhoto}>다른 사진 선택</Button>
          </div>
        </>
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
