import { PHOTO_TYPES } from '@/apis/upload';

const MAX_PHOTO_BYTES = 20 * 1024 * 1024;
const MAX_EDGE = 2048;
const HEIC_TYPE = /^image\/hei[cf](?:-sequence)?$/i;
const HEIC_NAME = /\.hei[cf]$/i;

async function isHeicPhoto(file: File) {
  if (HEIC_TYPE.test(file.type) || HEIC_NAME.test(file.name)) return true;
  if (file.type && file.type !== 'application/octet-stream') return false;
  // 일부 파일 선택기는 형식과 확장자를 모두 생략한다.
  const header = new DataView(await file.slice(0, 128).arrayBuffer());
  const tag = (offset: number) => String.fromCharCode(...new Uint8Array(header.buffer, offset, 4));
  if (header.byteLength < 16 || tag(4) !== 'ftyp') return false;
  const end = Math.min(header.byteLength, header.getUint32(0));
  for (let offset = 8; offset + 4 <= end; offset += 4) {
    if (offset !== 12 && /^(heic|heix|hevc|hevx|heim|heis|hevm|hevs)$/.test(tag(offset))) {
      return true;
    }
  }
  return false;
}

export async function prepareClosetPhoto(file: File): Promise<File> {
  if (file.size > MAX_PHOTO_BYTES) throw new Error('20MB 이하의 사진을 선택해 주세요.');
  if (!(await isHeicPhoto(file))) {
    if (file.type && !file.type.startsWith('image/')) {
      throw new Error('이미지 파일을 선택해 주세요.');
    }
    return PHOTO_TYPES.includes(file.type) ? resizeStandardPhoto(file) : file;
  }

  try {
    return await convertHeicPhoto(file);
  } catch {
    throw new Error('사진을 변환하지 못했어요. 다시 촬영하거나 다른 사진을 선택해 주세요.');
  }
}

async function resizeStandardPhoto(file: File) {
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    try {
      if (Math.max(bitmap.width, bitmap.height) <= MAX_EDGE) return file;
      return await encodeJpeg(file, bitmap);
    } finally {
      bitmap.close();
    }
  } catch {
    return file;
  }
}

async function convertHeicPhoto(file: File) {
  const { heicTo } = await import('heic-to/csp');
  const bitmap = await heicTo({ blob: file, type: 'bitmap' });
  try {
    return await encodeJpeg(file, bitmap);
  } finally {
    bitmap.close();
  }
}

async function encodeJpeg(file: File, bitmap: ImageBitmap) {
  const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext('2d');
  if (!context) throw new Error();
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const jpeg = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob?.type === 'image/jpeg' && blob.size > 0 ? resolve(blob) : reject()),
      'image/jpeg',
      0.9,
    ),
  );
  if (jpeg.size > MAX_PHOTO_BYTES) throw new Error();
  return new File([jpeg], file.name.replace(/\.[^.]*$/, '') + '.jpg', { type: jpeg.type });
}
