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
 * 서버가 준 주소로 사진 파일을 보낸다 (옷장 등록·피드 사진에서도 사용)
 * 저장소로 바로 보내는 요청이라 로그인 토큰은 넣지 않는다
 */
export async function putSignedUpload(upload: SignedUpload, file: Blob, signal?: AbortSignal) {
  const { response } = await sendRequest(upload.url, {
    method: upload.method,
    headers: upload.headers,
    body: file,
    signal,
  });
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
 * 사진 올리기: 업로드 주소 받기 → 파일 보내기 → 완료 확인
 * 돌려받은 ID를 프로필·기록·폴더를 저장할 때 함께 보낸다
 */
export async function uploadMedia(purpose: MediaPurpose, file: Blob, signal?: AbortSignal) {
  checkPhoto(file);
  const { id, upload } = await apiRequest<{ id: string; upload: SignedUpload }>('/media-uploads', {
    method: 'POST',
    body: { purpose, content_type: file.type, file_size: file.size },
    idempotencyKey: createIdempotencyKey(),
    signal,
  });
  await putSignedUpload(upload, file, signal);
  await apiRequest(`/media-uploads/${id}/complete-upload`, { method: 'POST', signal });
  return id;
}
