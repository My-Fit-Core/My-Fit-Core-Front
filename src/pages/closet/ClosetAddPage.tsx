import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import analyzingImage from '@/assets/images/closet/analyzing.png';
import emptyImage from '@/assets/images/closet/empty.png';
import errorImage from '@/assets/images/closet/error.png';
import galleryImage from '@/assets/images/closet/gallery.svg';
import loadingDot from '@/assets/images/closet/loading-dot.svg';
import activeLoadingDot from '@/assets/images/closet/loading-dot-active.svg';
import Button from '@/components/common/Button';
import Icon from '@/components/common/Icon';
import { useHeader } from '@/components/layout/HeaderContext';
import {
  createMockDetectedItems,
  type ClosetMockOutcome,
  type DetectedItem,
} from '@/mocks/closetPhotoAnalysis';

type AnalysisState =
  | { status: 'preview' | 'analyzing' | 'empty' | 'error' }
  | { status: 'success'; detectedItems: DetectedItem[] };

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
const PHOTO_SOURCES = [
  { name: '촬영하기', source: 'camera' },
  { name: '불러오기', source: 'gallery' },
] as const;

export default function ClosetAddPage() {
  const navigate = useNavigate();
  const { state } = useLocation();
  const [searchParams] = useSearchParams();
  const [photoUrl, setPhotoUrl] = useState('');
  const [photoError, setPhotoError] = useState('');
  const [canPreviewPhoto, setCanPreviewPhoto] = useState(true);
  const [isChoosing, setIsChoosing] = useState(false);
  const [pickerSource, setPickerSource] = useState<(typeof PHOTO_SOURCES)[number]['source'] | null>(
    null,
  );
  const [analysis, setAnalysis] = useState<AnalysisState>({ status: 'preview' });
  const analysisTimer = useRef<number | null>(null);
  const hasShownMockError = useRef(false);
  const cameraInput = useRef<HTMLInputElement>(null);
  const galleryInput = useRef<HTMLInputElement>(null);
  const screenHeading = useRef<HTMLHeadingElement>(null);
  const showSources = !photoUrl || isChoosing;
  const screen = pickerSource ? 'guide' : showSources ? 'sources' : analysis.status;

  useHeader({ type: 'back-only', onBack: handleBack });

  useEffect(() => {
    return () => {
      if (photoUrl) URL.revokeObjectURL(photoUrl);
    };
  }, [photoUrl]);

  useEffect(() => {
    return () => {
      if (analysisTimer.current !== null) window.clearTimeout(analysisTimer.current);
    };
  }, []);

  useEffect(() => {
    const inputs = [cameraInput.current, galleryInput.current];
    const handlePickerCancel = () => setIsChoosing(false);

    for (const input of inputs) input?.addEventListener('cancel', handlePickerCancel);
    return () => {
      for (const input of inputs) input?.removeEventListener('cancel', handlePickerCancel);
    };
  }, []);

  useEffect(() => {
    screenHeading.current?.focus({ preventScroll: true });
  }, [screen]);

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    // Allow the same file to be chosen again. Cancellation leaves the current photo intact.
    event.currentTarget.value = '';
    setIsChoosing(false);
    if (!file) return;

    if (file.type && !file.type.startsWith('image/')) {
      setPhotoError('이미지 파일을 선택해 주세요');
      return;
    }

    setPhotoUrl(URL.createObjectURL(file));
    setPhotoError('');
    setCanPreviewPhoto(false);
    hasShownMockError.current = false;
    setAnalysis({ status: 'preview' });
  }

  function handleAnalysisSuccess(detectedItems: DetectedItem[]) {
    // Review can use navigate('/closet/review', { state: { detectedItems } }) here once available.
    setAnalysis({ status: 'success', detectedItems });
  }

  function handleAnalyze() {
    if (!photoUrl || !canPreviewPhoto || analysisTimer.current !== null) return;

    const mock = searchParams.get('mock');
    let outcome: ClosetMockOutcome = 'success';
    if (mock === 'empty') outcome = 'empty';
    if (mock === 'error' && !hasShownMockError.current) outcome = 'error';

    setPhotoError('');
    setAnalysis({ status: 'analyzing' });
    analysisTimer.current = window.setTimeout(() => {
      analysisTimer.current = null;
      if (outcome === 'success') {
        handleAnalysisSuccess(createMockDetectedItems());
        return;
      }
      if (outcome === 'error') hasShownMockError.current = true;
      setAnalysis({ status: outcome });
    }, ANALYSIS_DELAY_MS);
  }

  function handleBack() {
    setPhotoError('');
    if (pickerSource) {
      setPickerSource(null);
      return;
    }
    if (isChoosing) {
      setIsChoosing(false);
      return;
    }
    if (analysisTimer.current !== null) {
      window.clearTimeout(analysisTimer.current);
      analysisTimer.current = null;
    }
    if (!photoUrl) {
      if (state?.fromCloset === true) {
        navigate(-1);
      } else {
        navigate('/closet', { replace: true });
      }
      return;
    }
    if (analysis.status === 'preview') {
      setPhotoUrl('');
      return;
    }
    setAnalysis({ status: 'preview' });
  }

  function openPhotoPicker() {
    if (!pickerSource) return;
    setPickerSource(null);
    const input = pickerSource === 'camera' ? cameraInput : galleryInput;
    input.current?.click();
  }

  function handleChooseAnotherPhoto() {
    setPhotoError('');
    setIsChoosing(true);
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
      <input
        ref={cameraInput}
        type="file"
        accept="image/*"
        capture="environment"
        aria-label="카메라 사진"
        hidden
        onChange={handleFileChange}
      />
      <input
        ref={galleryInput}
        type="file"
        accept="image/*"
        aria-label="갤러리 사진"
        hidden
        onChange={handleFileChange}
      />

      {pickerSource ? (
        <section className="mt-auto flex flex-col gap-4 pt-14">
          <h1 ref={screenHeading} tabIndex={-1} className={headingClassName}>
            사진을 선택하기 전에
          </h1>
          <p className="text-body2-ko text-black/60">
            옷이 서로 겹치지 않도록 한 벌씩 펼쳐서 사진을 찍거나, 그렇게 찍은 사진을 골라 주세요.
          </p>
          <Button state="selected" aria-pressed={undefined} onClick={openPhotoPicker}>
            확인
          </Button>
        </section>
      ) : showSources ? (
        <section className="mt-auto pt-14 pb-13">
          <h1 ref={screenHeading} tabIndex={-1} className={headingClassName}>
            옷 등록하기
          </h1>
          <p className="mt-3 text-caption-ko text-black/60">어떤 방법으로 등록할까요?</p>
          <div className="mt-7 grid gap-3">
            {PHOTO_SOURCES.map(({ name, source }) => (
              <button
                key={source}
                type="button"
                onClick={() => {
                  setPhotoError('');
                  setPickerSource(source);
                }}
                className="flex min-h-[77px] items-center gap-[11px] rounded-2xl border border-gray/40 bg-gray/10 px-[13px] text-left text-body2-ko text-black"
              >
                <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-pink/60">
                  {source === 'camera' ? (
                    <Icon name="camera" />
                  ) : (
                    <img src={galleryImage} alt="" width={24} height={24} />
                  )}
                </span>
                {name}
                <Icon name="prev" size={18} className="ml-auto rotate-180" />
              </button>
            ))}
          </div>
          {photoError && (
            <p role="alert" className="mt-3 text-body2-ko text-[#8b3440]">
              {photoError}
            </p>
          )}
        </section>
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
            <img src={loadingDot} alt="" width={9} height={9} />
            <img src={activeLoadingDot} alt="" width={9} height={9} />
            <img src={loadingDot} alt="" width={9} height={9} />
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
          {analysis.status === 'success' && (
            <section className="mt-[53px]">
              <h1 ref={screenHeading} tabIndex={-1} className={headingClassName}>
                의류 {analysis.detectedItems.length}벌을 찾았어요
              </h1>
              <p className="mt-[17px] text-caption-ko text-black/60">시연용 Mock 분석 결과예요</p>
              <ul className="mt-5 grid grid-cols-2 gap-3">
                {analysis.detectedItems.map(({ id, name, imageUrl }) => (
                  <li key={id} className="rounded-codi bg-[#faf7f3] p-3 text-body2-ko text-black">
                    <img src={imageUrl} alt="" className="aspect-square w-full object-contain" />
                    <p className="mt-2">{name}</p>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {photoError && (
            <p role="alert" className="mt-3 text-body2-ko text-[#8b3440]">
              {photoError}
            </p>
          )}
          <div className="mt-auto grid gap-[13px] pt-8">
            {analysis.status !== 'success' && (
              <Button
                state="selected"
                aria-pressed={undefined}
                disabled={!canPreviewPhoto}
                onClick={handleAnalyze}
              >
                {analysis.status === 'preview' ? '이 사진 분석하기' : '다시 분석하기'}
              </Button>
            )}
            <Button onClick={handleChooseAnotherPhoto}>다른 사진 선택</Button>
          </div>
        </>
      )}
    </main>
  );
}
