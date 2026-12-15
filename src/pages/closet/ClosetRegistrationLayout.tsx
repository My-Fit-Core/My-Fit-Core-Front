import { useContext, useEffect, useRef, useState } from 'react';
import {
  createGarmentAnalysis,
  requestAnalysisJob,
  type GarmentAnalysisTask,
} from '@/apis/garmentRegistration';
import { MyProfileContext } from '@/hooks/useMyProfile';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import {
  backgroundRuns,
  completedRegistrationKeys,
  RegistrationContext,
  type ClosetRegistrationContext,
  type RegistrationEntryState,
} from './closetRegistration';
import { createGarmentReview, type GarmentReviewSession } from './garmentReview';

/** 대기열 사진. task가 있으면 미리 분석을 시작한 것, doneAt은 분석이 끝난 시각 */
type QueuedPhoto = { file: File; task?: GarmentAnalysisTask; doneAt?: number };

/** 미리 시작한 분석을 끝날 때까지 지켜본다. 실패는 그 사진을 열 때 화면이 다시 확인한다 */
async function settleAnalysis(task: GarmentAnalysisTask, signal: AbortSignal) {
  let job = await requestAnalysisJob(task, signal);
  while (job.status === 'queued' || job.status === 'running') {
    await new Promise((resolve) => window.setTimeout(resolve, 3000));
    signal.throwIfAborted();
    job = await requestAnalysisJob(task, signal);
  }
}

export default function ClosetRegistrationLayout() {
  const live = useContext(MyProfileContext);
  return <RegistrationSession key={live?.account.id ?? 'demo'} userId={live?.account.id} />;
}

function RegistrationSession({ userId }: { userId?: string }) {
  const [garmentReview, setGarmentReview] = useState<GarmentReviewSession | null>(null);
  const { key, pathname, state } = useLocation();
  const { addKey, nextPhoto: advance } = (state as RegistrationEntryState | null) ?? {};
  const [advancedKey, setAdvancedKey] = useState<string | null>(null);
  const [photo, setPhoto] = useState<ClosetRegistrationContext['photo']>(null);
  const [queue, setQueue] = useState<QueuedPhoto[]>([]);
  const [analyzeAll, setAnalyzeAll] = useState(false);
  const background = useRef(new AbortController());
  useEffect(() => () => background.current.abort(), []);
  const [analysis, setAnalysis] = useState<ClosetRegistrationContext['analysis']>(null);
  const isCloset = pathname.replace(/\/+$/, '').toLowerCase() === '/closet';
  const [wasCloset, setWasCloset] = useState(isCloset);
  const previewUrl = photo?.previewUrl;

  // The closet and registration routes share this layout. Returning to the list ends the session.
  if (isCloset !== wasCloset) {
    setWasCloset(isCloset);
    // A browser Back can reach the closet before the confirm response arrives.
    if (isCloset && !garmentReview?.getSnapshot().confirm) clearPhoto();
  }

  function showPhoto(file: File, existing?: GarmentAnalysisTask) {
    const task = existing ?? (userId ? createGarmentAnalysis(file, userId) : undefined);
    setPhoto({ file, previewUrl: URL.createObjectURL(file), task });
    setGarmentReview(null);
    setAnalysis(null);
  }

  function selectPhoto(file: File, rest: File[] = []) {
    if (garmentReview?.getSnapshot().confirm) return;
    showPhoto(file);
    if (rest.length) setQueue((current) => [...rest.map((file) => ({ file })), ...current]);
  }

  function setPhotos(files: File[]) {
    if (garmentReview?.getSnapshot().confirm) return;
    if (!files.length) return clearPhoto();
    if (files[0] !== photo?.file) showPhoto(files[0]);
    setQueue(files.slice(1).map((file) => ({ file })));
  }

  function startAnalyzeAll() {
    setAnalyzeAll(true);
    if (!userId) return;
    // StrictMode 개발 화면은 마운트 직후 정리 함수를 한 번 더 부르므로 여기서 새로 만든다
    if (background.current.signal.aborted) background.current = new AbortController();
    const signal = background.current.signal;
    const started = queue.map((entry) => {
      if (entry.task) return entry;
      const task = createGarmentAnalysis(entry.file, userId);
      const run = settleAnalysis(task, signal).then(
        () => {
          if (!signal.aborted) {
            setQueue((current) =>
              current.map((item) => (item.task === task ? { ...item, doneAt: Date.now() } : item)),
            );
          }
        },
        () => {},
      );
      backgroundRuns.set(task, run);
      return { ...entry, task };
    });
    setQueue(started);
  }

  function clearPhoto() {
    setPhoto(null);
    setQueue([]);
    setAnalyzeAll(false);
    background.current.abort();
    background.current = new AbortController();
    setGarmentReview(null);
    setAnalysis(null);
  }

  // 검수 화면이 먼저 사진이 바뀐 것을 보면 이전 화면으로 되돌아가므로, 분석 화면으로 옮긴 뒤 바꾼다.
  if (advance && advancedKey !== key) {
    setAdvancedKey(key);
    // 분석이 먼저 끝난 사진부터 검수한다. 아직 끝난 게 없으면 고른 순서대로
    const next = queue.reduce<QueuedPhoto | undefined>(
      (best, entry) =>
        !best || (entry.doneAt ?? Infinity) < (best.doneAt ?? Infinity) ? entry : best,
      undefined,
    );
    if (next) {
      showPhoto(next.file, next.task);
      setQueue(queue.filter((entry) => entry !== next));
    } else clearPhoto();
  }

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  if (
    !isCloset &&
    (completedRegistrationKeys.has(key) || (addKey && completedRegistrationKeys.has(addKey)))
  ) {
    return <Navigate to="/closet" replace />;
  }

  return (
    <RegistrationContext.Provider
      value={{
        photo,
        selectPhoto,
        clearPhoto,
        remainingPhotos: queue.length,
        photos: photo ? [photo.file, ...queue.map((entry) => entry.file)] : [],
        setPhotos,
        analyzeAll,
        startAnalyzeAll,
        analysis,
        setAnalysis,
        serverReview: garmentReview?.result ?? null,
        garmentReview,
        setServerReview: (result) => {
          if (result.userId !== userId) return;
          setGarmentReview((current) =>
            current?.result.batchId === result.batchId && current.result.jobId === result.jobId
              ? current
              : createGarmentReview(result),
          );
        },
      }}
    >
      <Outlet />
    </RegistrationContext.Provider>
  );
}
