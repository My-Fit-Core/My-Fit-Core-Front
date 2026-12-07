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
 * - uploadMedia: 새 주소를 받는 API가 없으니 새 작업(createMediaUploadTask)으로 처음부터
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

/**
 * 서버가 준 주소로 사진 파일을 보낸다 (옷장 등록·피드 사진에서도 사용)
 * - 보내기 전에 사진 형식·크기를 확인한다 (PR #60 리뷰)
 * - 주소가 만료됐으면 보내지 않고 UPLOAD_URL_EXPIRED. 저장소의 403도 같은 오류로 본다
 *   (서명 주소의 403은 만료·서명 문제라 같은 주소로는 풀리지 않는다)
 * 저장소로 바로 보내는 요청이라 로그인 토큰은 넣지 않는다
 */
export async function putSignedUpload(upload: SignedUpload, file: Blob, signal?: AbortSignal) {
  checkPhoto(file);
  const expiresAt = Date.parse(upload.expires_at);
  if (!Number.isNaN(expiresAt) && expiresAt <= Date.now()) throw expiredError(0);

  const { response } = await sendRequest(upload.url, {
    method: upload.method,
    headers: upload.headers,
    body: file,
    signal,
  });
  if (response.status === 403) throw expiredError(403);
  if (!response.ok) {
    throw new ApiError({
      status: response.status,
      code: 'UPLOAD_FAILED',
      message: '사진을 올리지 못했어요. 다시 시도해 주세요.',
      retryable: true,
    });
  }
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
};

/** 사진을 고를 때(또는 저장 버튼을 처음 누를 때) 하나 만든다 */
export function createMediaUploadTask(): MediaUploadTask {
  return { idempotencyKey: createIdempotencyKey(), fileSent: false };
}

/**
 * 사진 올리기: 업로드 주소 받기 → 파일 보내기 → 완료 확인
 * 돌려받은 ID를 프로필·기록·폴더를 저장할 때 함께 보낸다
 * 예: const task = createMediaUploadTask();  … await uploadMedia('avatar', file, task);
 *     실패하면 같은 task로 다시 부른다. UPLOAD_URL_EXPIRED면 새 task로 처음부터
 */
export async function uploadMedia(
  purpose: MediaPurpose,
  file: Blob,
  task: MediaUploadTask,
  signal?: AbortSignal,
) {
  checkPhoto(file);
  if (!task.uploadId || !task.upload) {
    const { id, upload } = await apiRequest<{ id: string; upload: SignedUpload }>(
      '/media-uploads',
      {
        method: 'POST',
        body: { purpose, content_type: file.type, file_size: file.size },
        idempotencyKey: task.idempotencyKey,
        signal,
      },
    );
    task.uploadId = id;
    task.upload = upload;
  }
  if (!task.fileSent) {
    await putSignedUpload(task.upload, file, signal);
    task.fileSent = true;
  }
  /* 완료 확인은 다시 불러도 결과가 같다 (명세) */
  await apiRequest(`/media-uploads/${task.uploadId}/complete-upload`, { method: 'POST', signal });
  return task.uploadId;
}
