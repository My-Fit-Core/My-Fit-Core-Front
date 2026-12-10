import { ApiError, apiRequest, createIdempotencyKey, sendRequest } from '@/apis/client';

/** 서버가 주는 업로드 주소 (명세의 SignedUpload) */
export type SignedUpload = {
  url: string;
  method: 'PUT';
  headers: Record<string, string>;
  expires_at: string;
};

/** 프로필 사진 · 캘린더 기록 사진 · 폴더 대표 사진 */
export type MediaPurpose = 'avatar' | 'ootd_photo' | 'folder_cover';

/** 사진 고르기 input의 accept에도 쓴다 */
export const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_PHOTO_SIZE = 20 * 1024 * 1024;

/** 서버가 받는 사진인지 확인한다. 아니면 안내 문구가 담긴 ApiError */
export function checkPhoto(file: Blob) {
  if (!PHOTO_TYPES.includes(file.type)) {
    throw new ApiError({
      status: 0,
      code: 'UNSUPPORTED_PHOTO',
      message: 'JPG, PNG, WebP 사진만 올릴 수 있어요.',
    });
  }
  if (file.size === 0 || file.size > MAX_PHOTO_SIZE) {
    throw new ApiError({
      status: 0,
      code: 'INVALID_PHOTO_SIZE',
      message: file.size === 0 ? '사진을 읽지 못했어요.' : '20MB 이하 사진만 올릴 수 있어요.',
    });
  }
}

/**
 * 업로드 주소가 만료됨. 같은 주소로 다시 보내도 소용없으니 새 주소가 필요하다
 * - 옷장 배치: 같은 배치의 upload-url로 새 주소를 받아 다시 보낸다
 * - uploadMedia: 같은 키로 주소를 다시 발급받는다
 */
export const UPLOAD_URL_EXPIRED = 'UPLOAD_URL_EXPIRED';

function expiredError(status: number) {
  return new ApiError({
    status,
    code: UPLOAD_URL_EXPIRED,
    message: '사진 올리기 시간이 지났어요. 다시 시도해 주세요.',
    retryable: false,
  });
}

/** 저장소 오류 응답에 만료를 뜻하는 말이 있는지 ("exp" claim, expired 등) */
const EXPIRED_TEXT = /\bexp\b|expired/i;

/**
 * 서버가 준 주소로 사진 파일을 보낸다 (옷장 등록·피드 사진에서도 사용)
 * - 보내기 전에 사진 형식·크기를 확인한다 (PR #60 리뷰)
 * - 주소가 만료됐으면 보내지 않고 UPLOAD_URL_EXPIRED
 * - 저장소가 거절하면(400·401·403): expires_at이 지났거나 응답에 만료를 뜻하는 말이 있을 때만
 *   UPLOAD_URL_EXPIRED. 그 밖의 거절(권한 오류 등)은 UPLOAD_FAILED로 두고 다시 시도하지 않는다 (PR #60 리뷰)
 * 저장소로 바로 보내는 요청이라 로그인 토큰은 넣지 않는다
 */
export async function putSignedUpload(upload: SignedUpload, file: Blob, signal?: AbortSignal) {
  checkPhoto(file);
  const expiresAt = Date.parse(upload.expires_at);
  const isExpired = () => !Number.isNaN(expiresAt) && expiresAt <= Date.now();
  if (isExpired()) throw expiredError(0);

  const { response, text } = await sendRequest(upload.url, {
    method: upload.method,
    headers: upload.headers,
    body: file,
    signal,
  });
  if (response.ok) return;

  const { status } = response;
  if ([400, 401, 403].includes(status) && (isExpired() || EXPIRED_TEXT.test(text))) {
    throw expiredError(status);
  }
  throw new ApiError({
    status,
    code: 'UPLOAD_FAILED',
    message: '사진을 올리지 못했어요. 다시 시도해 주세요.',
    /* 서버 쪽 일시 문제만 다시 시도할 만하다 */
    retryable: status === 408 || status === 429 || status >= 500,
  });
}

/**
 * 사진 하나를 올리는 작업. 실패해서 다시 시도할 때 같은 작업을 넘기면
 * 같은 중복 방지 키를 쓰고, 이미 끝난 단계(업로드 ID 받기·파일 보내기)는 건너뛴다 (PR #60 리뷰)
 */
export type MediaUploadTask = {
  readonly idempotencyKey: string;
  uploadId?: string;
  upload?: SignedUpload;
  fileSent: boolean;
  /**
   * 파일을 보냈는데 결과를 알 수 없음(연결 끊김·취소·504 같은 일시 오류). 저장소에는 올라갔을 수도 있다.
   * 다시 시도할 때 같은 주소로 또 보내면 "이미 있음"으로 실패하니 완료 확인부터 해 본다 (PR #60 리뷰)
   */
  sendUncertain: boolean;
};

/** 사진을 고를 때(또는 저장 버튼을 처음 누를 때) 하나 만든다 */
export function createMediaUploadTask(): MediaUploadTask {
  return { idempotencyKey: createIdempotencyKey(), fileSent: false, sendUncertain: false };
}

/** 서버가 "파일이 아직 없음"이라고 답한 것 (백엔드: 409 UPLOAD_NOT_FOUND) */
const isUploadNotFound = (error: unknown) =>
  error instanceof ApiError && error.code === 'UPLOAD_NOT_FOUND';

/**
 * 저장소에 반영됐는지 알 수 없는 실패
 * - 응답을 받지 못함 (연결 끊김·취소)
 * - 다시 시도할 만한 실패 (408·429·5xx): 504처럼 중간 서버가 대신 실패를 알려도 저장은 됐을 수 있다 (PR #60 리뷰)
 * 400·403처럼 저장소가 확실히 거절한 경우는 저장되지 않았다
 */
const isSendUncertain = (error: unknown) =>
  !(error instanceof ApiError) ||
  error.code === 'NETWORK_ERROR' ||
  (error.code === 'UPLOAD_FAILED' && error.retryable);

/**
 * 사진 올리기: 업로드 주소 받기 → 파일 보내기 → 완료 확인
 * 돌려받은 ID를 프로필·기록·폴더를 저장할 때 함께 보낸다
 * 예: const task = createMediaUploadTask();  … await uploadMedia('avatar', file, task);
 *     실패하면 같은 task로 다시 부른다. 다른 파일을 선택할 때만 새 작업을 만든다
 */
export async function uploadMedia(
  purpose: MediaPurpose,
  file: Blob,
  task: MediaUploadTask,
  signal?: AbortSignal,
  userId?: string,
) {
  checkPhoto(file);
  async function issueUpload() {
    const { id, upload } = await apiRequest<{ id: string; upload: SignedUpload }>(
      '/media-uploads',
      {
        method: 'POST',
        body: { purpose, content_type: file.type, file_size: file.size },
        idempotencyKey: task.idempotencyKey,
        signal,
        userId,
      },
    );
    if (task.uploadId && task.uploadId !== id)
      throw Error('업로드 작업이 만료되었습니다. 파일을 다시 선택해 주세요.');
    task.uploadId = id;
    task.upload = upload;
    return upload;
  }
  const upload = task.upload ?? (await issueUpload());
  /* 완료 확인은 다시 불러도 결과가 같다 (명세) */
  const uploadId = task.uploadId;
  if (!uploadId) throw Error('업로드 ID를 확인할 수 없습니다.');
  const completePath = `/media-uploads/${uploadId}/complete-upload`;

  /* 지난번에 보냈는지 모르면 완료 확인부터. 파일이 없다는 답(UPLOAD_NOT_FOUND)일 때만 다시 보낸다 */
  if (!task.fileSent && task.sendUncertain) {
    try {
      await apiRequest(completePath, { method: 'POST', signal, userId });
      task.fileSent = true;
      task.sendUncertain = false;
      return uploadId;
    } catch (error) {
      if (!isUploadNotFound(error)) throw error;
      task.sendUncertain = false;
    }
  }

  if (!task.fileSent) {
    try {
      try {
        await putSignedUpload(upload, file, signal);
      } catch (error) {
        if (!(error instanceof ApiError) || error.code !== UPLOAD_URL_EXPIRED) throw error;
        await putSignedUpload(await issueUpload(), file, signal);
      }
    } catch (error) {
      if (isSendUncertain(error)) task.sendUncertain = true;
      throw error;
    }
    task.fileSent = true;
  }
  await apiRequest(completePath, { method: 'POST', signal, userId });
  return uploadId;
}
