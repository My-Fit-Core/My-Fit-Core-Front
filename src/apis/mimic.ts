import { apiRequest } from '@/apis/client';

/** 따라입기 작업 상태. 서버는 보통 바로 succeeded·no_match로 답한다 (명세 POST /mimic-jobs) */
export type MimicJobStatus = 'queued' | 'running' | 'succeeded' | 'no_match' | 'failed';

/** 게시물 옷 하나와 찾은 내 옷 (garment_id가 null이면 그 옷은 못 찾음) */
export type MimicMatch = {
  source_item_key: string;
  post_item_id: string | null;
  category: string | null;
  garment_id: string | null;
  grade: 'high' | 'medium' | 'low' | null;
  reason: string;
};

export type MimicJob = {
  id: string;
  post_id: string;
  status: MimicJobStatus;
  matches: MimicMatch[];
  coverage: number | null;
  grade: 'high' | 'medium' | 'low' | null;
  error: { code: string; message: string } | null;
};

/** 내 옷으로 따라입기 요청 (공개 게시물의 연결 옷 ↔ 내 옷장) */
export function createMimicJob(postId: string, idempotencyKey: string, signal: AbortSignal) {
  return apiRequest<MimicJob>('/mimic-jobs', {
    method: 'POST',
    body: { post_id: postId },
    idempotencyKey,
    signal,
  });
}

/** 따라입기 결과 다시 확인 (처리 중일 때) */
export function getMimicJob(jobId: string, signal: AbortSignal) {
  return apiRequest<MimicJob>(`/mimic-jobs/${encodeURIComponent(jobId)}`, { signal });
}
