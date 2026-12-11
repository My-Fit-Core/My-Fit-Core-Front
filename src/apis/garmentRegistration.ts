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
      task.upload = checkedUpload(
        await apiRequest<SignedUpload>(path + '/upload-url', {
          ...request,
          method: 'POST',
          expectedStatus: 200,
        }),
      );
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
