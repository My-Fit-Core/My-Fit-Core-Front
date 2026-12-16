import { testing, stopMeasurement } from '@/comparison';
import { useLayoutEffect, useRef, useState } from 'react';
import { ApiError } from '@/apis/client';
import { UPLOAD_URL_EXPIRED } from '@/apis/upload';
import {
  canRetryAnalysis,
  requestAnalysisJob,
  type AnalysisJob,
  type GarmentAnalysisTask,
} from '@/apis/garmentRegistration';

export type ServerReview = {
  mode: 'server';
  userId: string;
  batchId: string;
  jobId: string;
  status: 'succeeded' | 'partial_failed';
};

type AnalysisView =
  | { screen: 'preview'; noticeRequired?: { retry: boolean } }
  | { screen: 'analyzing'; label: string }
  | {
      screen: 'error';
      title: string;
      description: string;
      action?: 'resume' | 'retry';
      job?: AnalysisJob;
    };

function waitForPoll(ms: number, signal: AbortSignal) {
  signal.throwIfAborted();
  return new Promise<void>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      signal.removeEventListener('abort', abort);
      resolve();
    }, ms);
    function abort() {
      window.clearTimeout(timer);
      reject(signal.reason);
    }
    signal.addEventListener('abort', abort, { once: true });
  });
}

function failureView(job: AnalysisJob): AnalysisView {
  if (job.status === 'cancelled')
    return {
      screen: 'error',
      title: '분석이 중단됐어요',
      description: '다른 사진을 선택해 주세요.',
    };
  if (job.error?.code === 'GARMENTS_OVERLAP')
    return {
      screen: 'error',
      title: '옷이 서로 겹쳐 있어요',
      description: '옷을 떨어뜨려 놓고 다시 촬영해 주세요.',
      job,
    };
  return {
    screen: 'error',
    title: '분석을 완료하지 못했어요',
    description: job.error?.message || '다른 사진을 선택해 주세요.',
    action: canRetryAnalysis(job) ? 'retry' : undefined,
  };
}

export function useGarmentAnalysis(
  task: GarmentAnalysisTask | undefined,
  accountSignal: AbortSignal | undefined,
) {
  const [view, setView] = useState<AnalysisView>({ screen: 'preview' });
  const active = useRef<AbortController | null>(null);
  useLayoutEffect(
    () => () => {
      active.current?.abort();
    },
    [task, accountSignal],
  );

  function stop() {
    stopMeasurement();
    active.current?.abort();
    active.current = null;
    setView({ screen: 'preview' });
  }

  async function run(
    onReady: (result: ServerReview) => void,
    retry: boolean,
    onNoticeRequired: () => void,
  ) {
    if (!task || !accountSignal || accountSignal.aborted || active.current) return;
    if (task.retryAfter && Date.now() < task.retryAfter) {
      setView({
        screen: 'error',
        title: '잠시 후 다시 시도해 주세요',
        description: `약 ${Math.ceil((task.retryAfter - Date.now()) / 1000)}초 후 다시 시도할 수 있어요.`,
        action: 'resume',
      });
      return;
    }
    const controller = new AbortController();
    active.current = controller;
    const lifetime = AbortSignal.any([controller.signal, accountSignal]);
    const timeout = new AbortController();
    const signal = AbortSignal.any([lifetime, timeout.signal]);
    const timer = window.setTimeout(() => timeout.abort(), 5 * 60_000);
    setView({
      screen: 'analyzing',
      label: task.job ? '분석 상태를 확인하고 있어요' : '사진을 등록하고 있어요',
    });
    try {
      let job = await requestAnalysisJob(task, signal, retry);
      let interval = testing ? 1100 : 2000;
      while (job.status === 'queued' || job.status === 'running') {
        signal.throwIfAborted();
        setView({
          screen: 'analyzing',
          label:
            job.status === 'queued' ? 'AI 분석을 기다리고 있어요' : 'AI가 옷을 분리하고 있어요',
        });
        await waitForPoll(interval, signal);
        job = await requestAnalysisJob(task, signal);
        interval = testing ? Math.min(interval + 700, 4000) : Math.min(interval * 2, 10_000);
      }
      signal.throwIfAborted();
      if (job.status === 'succeeded' || job.status === 'partial_failed') {
        onReady({
          mode: 'server',
          userId: task.userId,
          batchId: job.batch_id,
          jobId: job.id,
          status: job.status,
        });
      } else {
        stopMeasurement();
        setView(failureView(job));
      }
    } catch (error) {
      stopMeasurement();
      if (lifetime.aborted) return;
      if (timeout.signal.aborted) {
        setView({
          screen: 'error',
          title: '응답을 기다리고 있어요',
          description: '같은 등록 요청의 진행 상태를 다시 확인해 주세요.',
          action: 'resume',
        });
        return;
      }
      const api = error instanceof ApiError ? error : null;
      if (api?.status === 403 && api.code === 'AI_NOTICE_REQUIRED') {
        setView({ screen: 'preview', noticeRequired: { retry } });
        onNoticeRequired();
        return;
      }
      const description =
        api?.status === 401
          ? '로그인 정보를 확인해 주세요. 다시 로그인이 필요해요.'
          : api?.status === 429
            ? '요청이 많아요. 잠시 후 다시 시도해 주세요.'
            : api?.status === 503
              ? '분석 서비스를 잠시 사용할 수 없어요.'
              : error instanceof Error
                ? error.message
                : '요청 상태를 확인할 수 없어요.';
      setView({
        screen: 'error',
        title: '요청을 완료하지 못했어요',
        description,
        action:
          !api ||
          api.retryable ||
          api.code === UPLOAD_URL_EXPIRED ||
          (api.status >= 200 && api.status < 300)
            ? 'resume'
            : undefined,
      });
    } finally {
      window.clearTimeout(timer);
      if (active.current === controller) active.current = null;
    }
  }
  return { view, run, stop };
}
