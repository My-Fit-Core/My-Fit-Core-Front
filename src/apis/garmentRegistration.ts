import { ApiError, apiRequest, createIdempotencyKey } from '@/apis/client';
import { checkPhoto, putSignedUpload, UPLOAD_URL_EXPIRED, type SignedUpload } from '@/apis/upload';

export type RegistrationRequest = { userId: string; signal: AbortSignal };
type Batch = {
  id: string;
  status: 'awaiting_upload' | 'uploaded' | 'processing' | 'review' | 'confirmed' | 'failed';
};
export type GarmentUpload = {
  readonly file: File;
  readonly createKey: string;
  readonly completeKey: string;
  batchId?: string;
  upload?: SignedUpload;
  phase: 'new' | 'send' | 'verify' | 'complete';
};

export function createGarmentUpload(file: File): GarmentUpload {
  checkPhoto(file);
  return {
    file,
    createKey: createIdempotencyKey(),
    completeKey: createIdempotencyKey(),
    phase: 'new',
  };
}

export function isRegistrationId(value: unknown): value is string {
  return typeof value === 'string' && /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(value);
}

function checkedUpload(upload: SignedUpload) {
  if (
    !upload ||
    upload.method !== 'PUT' ||
    typeof upload.url !== 'string' ||
    !/^https?:\/\//.test(upload.url) ||
    !Number.isFinite(Date.parse(upload.expires_at)) ||
    !upload.headers ||
    typeof upload.headers !== 'object' ||
    !Object.values(upload.headers).every((value) => typeof value === 'string')
  ) {
    throw Error('사진 업로드 정보를 확인할 수 없어요.');
  }
  return upload;
}

export async function uploadGarmentPhoto(task: GarmentUpload, request: RegistrationRequest) {
  const { file } = task;
  if (!task.batchId) {
    const created = await apiRequest<{ batch: Batch; upload: SignedUpload }>('/garment-batches', {
      ...request,
      method: 'POST',
      expectedStatus: 201,
      idempotencyKey: task.createKey,
      body: { content_type: file.type, file_size: file.size },
    });
    request.signal.throwIfAborted();
    if (!isRegistrationId(created?.batch?.id)) throw Error('등록 배치를 확인할 수 없어요.');
    task.upload = checkedUpload(created.upload);
    task.batchId = created.batch.id;
    task.phase = created.batch.status === 'awaiting_upload' ? 'send' : 'verify';
  }
  const batchId = task.batchId;
  const path = `/garment-batches/${batchId}`;
  function isUploaded(batch: Batch) {
    if (batch?.id === batchId) {
      if (['uploaded', 'processing', 'review', 'confirmed'].includes(batch.status)) return true;
      if (batch.status === 'awaiting_upload') return false;
    }
    throw Error('배치 상태를 확인해 주세요. 다른 사진으로 다시 등록할 수 있어요.');
  }
  async function complete() {
    const batch = await apiRequest<Batch>(path + '/complete-upload', {
      ...request,
      method: 'POST',
      expectedStatus: 200,
      idempotencyKey: task.completeKey,
    });
    request.signal.throwIfAborted();
    if (!isUploaded(batch)) throw Error('사진 업로드 완료를 확인하지 못했어요.');
    task.phase = 'complete';
  }
  // PUT 또는 완료 응답이 유실되면 배치와 실제 객체를 먼저 확인한다.
  async function reconcile() {
    const batch = await apiRequest<Batch>(path, { ...request, expectedStatus: 200 });
    request.signal.throwIfAborted();
    if (isUploaded(batch)) {
      task.phase = 'complete';
      return true;
    }
    try {
      await complete();
      return true;
    } catch (error) {
      if (!(error instanceof ApiError && error.status === 409 && error.code === 'UPLOAD_NOT_FOUND'))
        throw error;
      task.upload = undefined;
      task.phase = 'send';
      return false;
    }
  }

  if (task.phase === 'verify') await reconcile();
  if (task.phase === 'complete') return batchId;

  // 한 번만 주소를 재발급한다. 다시 실패하면 같은 배치로 사용자 재시도를 기다린다.
  for (let round = 0; round < 2; round++) {
    request.signal.throwIfAborted();
    task.phase = 'verify';
    if (!task.upload) {
      try {
        const upload = await apiRequest<SignedUpload>(path + '/upload-url', {
          ...request,
          method: 'POST',
          expectedStatus: 200,
        });
        request.signal.throwIfAborted();
        task.upload = checkedUpload(upload);
      } catch (error) {
        // 주소 발급 직전에 이전 PUT이 반영되면 서버는 409로 재발급을 거절한다.
        if (
          error instanceof ApiError &&
          error.status === 409 &&
          error.code === 'INVALID_BATCH_STATE' &&
          (await reconcile())
        )
          return batchId;
        throw error;
      }
    }
    try {
      await putSignedUpload(task.upload, file, request.signal);
    } catch (error) {
      request.signal.throwIfAborted();
      if (error instanceof ApiError && [429, 503].includes(error.status)) throw error;
      if (await reconcile()) return batchId;
      if (round === 0 && error instanceof ApiError && error.code === UPLOAD_URL_EXPIRED) continue;
      throw error;
    }
    try {
      await complete();
    } catch (error) {
      request.signal.throwIfAborted();
      if (
        !(error instanceof ApiError && (error.code === 'NETWORK_ERROR' || error.status >= 500)) ||
        error.status === 503
      )
        throw error;
      if (!(await reconcile())) throw error;
    }
    break;
  }
  return batchId;
}

export type AnalysisJob = {
  id: string;
  batch_id: string;
  status: 'queued' | 'running' | 'succeeded' | 'partial_failed' | 'failed' | 'cancelled';
  attempt: number;
  max_attempts: number;
  retryable: boolean;
  error: { code: string; message: string } | null;
  overlap_regions?: { bbox: [number, number, number, number]; category: string }[];
};

export function canRetryAnalysis(job: AnalysisJob) {
  return (
    job.status === 'failed' &&
    job.retryable === true &&
    job.attempt < job.max_attempts &&
    job.error?.code !== 'GARMENTS_OVERLAP'
  );
}

export type GarmentAnalysisTask = {
  upload: GarmentUpload;
  userId: string;
  createJobKey: string;
  job?: AnalysisJob;
  retry?: { attempt: number; key: string };
  retryAfter?: number;
};

export function createGarmentAnalysis(file: File, userId: string): GarmentAnalysisTask {
  return { userId, upload: createGarmentUpload(file), createJobKey: createIdempotencyKey() };
}

/** 재조회와 재시도는 기존 job을 사용한다. 응답을 잃어도 같은 회차의 키를 유지한다. */
async function sendAnalysisRequest(task: GarmentAnalysisTask, signal: AbortSignal, retry = false) {
  const request = { userId: task.userId, signal };
  const batchId = await uploadGarmentPhoto(task.upload, request);
  signal.throwIfAborted();
  const previous = task.job;
  const path = previous
    ? `/analysis-jobs/${previous.id}`
    : `/garment-batches/${batchId}/analysis-jobs`;
  function accept(job: AnalysisJob) {
    signal.throwIfAborted();
    if (
      !isRegistrationId(job?.id) ||
      job.batch_id !== batchId ||
      (previous && job.id !== previous.id) ||
      !['queued', 'running', 'succeeded', 'partial_failed', 'failed', 'cancelled'].includes(
        job.status,
      ) ||
      !Number.isInteger(job.attempt) ||
      !Number.isInteger(job.max_attempts) ||
      job.attempt < 0 ||
      job.max_attempts < 1
    ) {
      throw Error('분석 작업 정보를 확인할 수 없어요.');
    }
    task.job = job;
    return job;
  }
  const job = accept(
    await apiRequest<AnalysisJob>(
      path,
      previous
        ? { ...request, expectedStatus: 200 }
        : { ...request, method: 'POST', idempotencyKey: task.createJobKey, expectedStatus: 202 },
    ),
  );
  if (!retry || !previous || !canRetryAnalysis(job) || job.attempt !== previous.attempt) return job;
  if (task.retry?.attempt !== job.attempt)
    task.retry = { attempt: job.attempt, key: createIdempotencyKey() };
  return accept(
    await apiRequest<AnalysisJob>(path + '/retry', {
      ...request,
      method: 'POST',
      idempotencyKey: task.retry.key,
      expectedStatus: 202,
    }),
  );
}

export async function requestAnalysisJob(
  task: GarmentAnalysisTask,
  signal: AbortSignal,
  retry = false,
) {
  try {
    return await sendAnalysisRequest(task, signal, retry);
  } catch (error) {
    if (error instanceof ApiError && error.retryAfter) {
      task.retryAfter = Date.now() + error.retryAfter * 1000;
    }
    throw error;
  }
}

export type GarmentWarmth = 'thin' | 'normal' | 'warm';
type DraftClassification = { category: string | null; subcategory: string | null };
/** AI 소분류 후보(백엔드 #67). 백엔드가 아직 내려주지 않으면 없다 */
export type DraftCandidate = { category: string; subcategory: string; score: number };
export type DraftAttributes = DraftClassification & {
  name: string | null;
  note: string | null;
  warmth: GarmentWarmth | null;
};
type SignedDraftImage = { url: string; expires_at: string };
export type GarmentDraft = {
  id: string;
  batch_id: string;
  client_item_key: string;
  status: 'predicted' | 'edited' | 'confirmed' | 'rejected';
  predicted_attributes: DraftClassification & { category_candidates?: DraftCandidate[] };
  current_attributes: DraftAttributes;
  prediction_confidence: number | null;
  image: SignedDraftImage | null;
  version: number;
};
export type UpdateGarmentDraft = {
  expected_version: number;
  attributes: Partial<Pick<DraftAttributes, 'category' | 'subcategory' | 'warmth'>>;
};
export type ConfirmGarmentBatch = {
  draft_ids: string[];
  draft_versions: Record<string, number>;
};
type ConfirmedGarment = {
  id: string;
  attributes: DraftAttributes;
  image: SignedDraftImage | null;
  original_image: SignedDraftImage | null;
  version: number;
  created_at: string;
  updated_at: string;
};
type ConfirmResult = { batch_id: string; garments: ConfirmedGarment[] };

function hasVersion(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}

// Unknown category identifiers are preserved for the review screen to resolve.
function isDraftClassification(value: unknown): value is DraftClassification {
  if (!value || typeof value !== 'object' || !('category' in value) || !('subcategory' in value))
    return false;
  return (
    (value.category === null || typeof value.category === 'string') &&
    (value.subcategory === null || typeof value.subcategory === 'string')
  );
}

function invalidReviewResponse(message: string) {
  return new ApiError({ status: 200, code: 'INVALID_RESPONSE', message });
}

function checkedDraft(value: GarmentDraft, batchId: string): GarmentDraft {
  if (
    !isRegistrationId(value?.id) ||
    value.batch_id !== batchId.toLowerCase() ||
    !['predicted', 'edited', 'confirmed', 'rejected'].includes(value.status) ||
    !hasVersion(value.version) ||
    typeof value.client_item_key !== 'string' ||
    !isDraftClassification(value.predicted_attributes) ||
    !isDraftClassification(value.current_attributes)
  )
    throw invalidReviewResponse('검출 결과 정보를 확인할 수 없어요.');
  const { current_attributes: current, image } = value;
  return {
    ...value,
    id: value.id.toLowerCase(),
    current_attributes: {
      ...current,
      name: typeof current.name === 'string' ? current.name : null,
      note: typeof current.note === 'string' ? current.note : null,
      warmth: ['thin', 'normal', 'warm'].includes(current.warmth ?? '') ? current.warmth : null,
    },
    image:
      image &&
      typeof image.url === 'string' &&
      /^https?:\/\//i.test(image.url) &&
      Number.isFinite(Date.parse(image.expires_at))
        ? image
        : null,
  };
}

export async function getGarmentDrafts(batchId: string, options: RegistrationRequest) {
  const data = await apiRequest<{ items: GarmentDraft[] }>(
    `/garment-batches/${encodeURIComponent(batchId)}/drafts`,
    { ...options, expectedStatus: 200 },
  );
  if (!Array.isArray(data?.items) || data.items.length > 6)
    throw invalidReviewResponse('검출 결과 목록을 확인할 수 없어요.');
  const items = data.items.map((item) => checkedDraft(item, batchId));
  if (new Set(items.map(({ id }) => id)).size !== items.length)
    throw invalidReviewResponse('검출 결과에 중복된 옷이 있어요.');
  return items;
}

export async function updateGarmentDraft(
  draftId: string,
  body: UpdateGarmentDraft,
  { batchId, ...options }: RegistrationRequest & { batchId: string },
) {
  const data = await apiRequest<GarmentDraft>(`/garment-drafts/${encodeURIComponent(draftId)}`, {
    ...options,
    method: 'PATCH',
    expectedStatus: 200,
    body,
  });
  const draft = checkedDraft(data, batchId);
  if (draft.id !== draftId || draft.status !== 'edited' || draft.version <= body.expected_version)
    throw invalidReviewResponse('수정한 옷의 버전을 확인할 수 없어요.');
  return draft;
}

export async function confirmGarmentBatch(
  batchId: string,
  body: ConfirmGarmentBatch,
  options: RegistrationRequest & { idempotencyKey: string },
) {
  const { draft_ids: ids, draft_versions: versions } = body;
  if (
    ids.length < 1 ||
    ids.length > 6 ||
    new Set(ids).size !== ids.length ||
    Object.keys(versions).length !== ids.length ||
    !ids.every(
      (id) => isRegistrationId(id) && Object.hasOwn(versions, id) && hasVersion(versions[id]),
    )
  )
    throw Error('저장할 옷의 정보를 확인할 수 없어요.');

  const data = await apiRequest<ConfirmResult>(
    `/garment-batches/${encodeURIComponent(batchId)}/confirm`,
    { ...options, method: 'POST', expectedStatus: 201, body },
  );
  if (
    data?.batch_id !== batchId.toLowerCase() ||
    !Array.isArray(data.garments) ||
    data.garments.length !== ids.length ||
    data.garments.some((garment) => !isRegistrationId(garment?.id))
  )
    throw invalidReviewResponse('저장한 옷을 확인할 수 없어요.');
  const garmentIds = data.garments.map(({ id }) => id.toLowerCase());
  if (new Set(garmentIds).size !== ids.length || garmentIds.some((id) => ids.includes(id)))
    throw invalidReviewResponse('저장한 옷의 식별자를 확인할 수 없어요.');
  return data;
}
