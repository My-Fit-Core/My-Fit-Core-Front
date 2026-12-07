import { findMyGarment } from '@/utils/folderEntry';
import type {
  FolderCreate,
  FolderEntry,
  FolderEntryPage,
  OutfitFolder,
  OutfitFolderList,
  SavedOutfit,
  SavedOutfitCreate,
} from '@/types/stylemixer';

/*
 * 스타일믹서 폴더 (UI 개발 전용 Mock, 메모리 저장소. 새로고침하면 초기화)
 * 함수 이름·요청·응답 모양은 백엔드 명세(Folders · saved-outfits)를 따른다.
 * 실제 API로 바꿀 때는 함수 안만 fetch로 바꾸면 된다. (POST에는 Idempotency-Key 헤더 필요)
 */

const MOCK_DELAY_MS = 300;
const MAX_FOLDERS = 50;
const MAX_FOLDER_NAME = 30;
const MAX_GARMENTS = 10;

function delay<T>(value: T): Promise<T> {
  return new Promise((resolve) => setTimeout(() => resolve(value), MOCK_DELAY_MS));
}

function now(): string {
  return new Date().toISOString();
}

/** 대표 사진 주소 유효 시간 (실제 서버는 서명된 주소를 준다. Mock은 하루 뒤로) */
function expiresAt(): string {
  return new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
}

let nextId = 1;
function newId(prefix: string): string {
  nextId += 1;
  return `${prefix}-${Date.now()}-${nextId}`;
}

type FolderRecord = Omit<OutfitFolder, 'cover' | 'entry_count'> & {
  /** 사용자가 고른 대표 사진 (없으면 최신 항목 사진을 자동으로) */
  uploadedCoverUrl: string | null;
  entries: FolderEntry[];
};

/** 업로드한 대표 사진 (upload id → 화면 주소) */
const uploads = new Map<string, string>();

function outfit(
  id: string,
  garmentIds: string[],
  createdAt: string,
): Extract<FolderEntry, { type: 'saved_outfit' }> {
  return {
    id: `entry-${id}`,
    added_at: createdAt,
    type: 'saved_outfit',
    saved_outfit: {
      id,
      title: autoOutfitTitle(garmentIds),
      note: null,
      garment_ids: garmentIds,
      source_recommendation_id: null,
      version: 1,
      created_at: createdAt,
      unavailable_garment_ids: [],
      source: { type: 'manual', post_id: null },
    },
  };
}

/* 기본 폴더 4개 (명세: 프로필마다 처음 한 번 만든다. 이름은 Figma 649:5258 기준) */
const folders: FolderRecord[] = [
  {
    id: 'folder-date',
    name: '데이트룩',
    position: 0,
    version: 1,
    created_at: '2026-12-01T09:00:00.000Z',
    uploadedCoverUrl: null,
    entries: [
      outfit(
        'outfit-date-1',
        ['mock-cream-cardigan', 'mock-wide-denim'],
        '2026-12-01T10:00:00.000Z',
      ),
    ],
  },
  {
    id: 'folder-daily',
    name: '일상',
    position: 1,
    version: 1,
    created_at: '2026-12-01T09:00:00.000Z',
    uploadedCoverUrl: null,
    entries: [
      outfit(
        'outfit-daily-3',
        ['mock-cream-cardigan', 'mock-striped-shirt', 'mock-wide-denim', 'mock-black-slacks'],
        '2026-12-03T10:00:00.000Z',
      ),
      outfit(
        'outfit-daily-2',
        ['mock-striped-shirt', 'mock-black-slacks', 'mock-cream-cardigan'],
        '2026-12-02T10:00:00.000Z',
      ),
      outfit(
        'outfit-daily-1',
        ['mock-striped-shirt', 'mock-wide-denim'],
        '2026-12-01T10:00:00.000Z',
      ),
    ],
  },
  {
    id: 'folder-casual',
    name: '꾸안꾸',
    position: 2,
    version: 1,
    created_at: '2026-12-01T09:00:00.000Z',
    uploadedCoverUrl: null,
    entries: [],
  },
  {
    id: 'folder-travel',
    name: '여행',
    position: 3,
    version: 1,
    created_at: '2026-12-01T09:00:00.000Z',
    uploadedCoverUrl: null,
    entries: [],
  },
];

/** 항목의 대표 그림: 게시물은 첫 사진, 코디는 첫 번째 옷 사진 */
function entryImageUrl(entry: FolderEntry): string | null {
  if (entry.type === 'post') return entry.post.media[0]?.url ?? null;
  for (const id of entry.saved_outfit.garment_ids) {
    const url = findMyGarment(id)?.imageUrl;
    if (url) return url;
  }
  return null;
}

function toFolder(record: FolderRecord): OutfitFolder {
  const latest = record.entries[0];
  const autoUrl = latest ? entryImageUrl(latest) : null;
  const cover = record.uploadedCoverUrl
    ? { url: record.uploadedCoverUrl, expires_at: expiresAt(), source: 'upload' as const }
    : autoUrl
      ? { url: autoUrl, expires_at: expiresAt(), source: 'auto' as const }
      : null;

  return {
    id: record.id,
    name: record.name,
    cover,
    entry_count: record.entries.length,
    position: record.position,
    version: record.version,
    created_at: record.created_at,
  };
}

function findFolder(folderId: string): FolderRecord {
  const folder = folders.find((f) => f.id === folderId);
  if (!folder) throw new Error('폴더를 찾을 수 없어요');
  return folder;
}

/** 코디 제목 자동 만들기 (Figma에 입력칸이 없음). 예: "스트라이프 셔츠 외 1" */
export function autoOutfitTitle(garmentIds: string[]): string {
  const first = findMyGarment(garmentIds[0] ?? '')?.name ?? '내 코디';
  const title = garmentIds.length > 1 ? `${first} 외 ${garmentIds.length - 1}` : first;
  return title.slice(0, 100);
}

/** GET /api/v1/outfit-folders (position 순서) */
export function getOutfitFolders(): Promise<OutfitFolderList> {
  const items = [...folders].sort((a, b) => a.position - b.position).map(toFolder);
  return delay({ items });
}

/** GET /api/v1/outfit-folders/{folderId} */
export function getOutfitFolder(folderId: string): Promise<OutfitFolder> {
  try {
    return delay(toFolder(findFolder(folderId)));
  } catch (error) {
    return Promise.reject(error);
  }
}

/**
 * 폴더 대표 사진 올리기 (Mock). 실제로는 업로드 API(purpose: folder_cover)로 올린 뒤
 * 완료된 upload id를 FolderCreate.cover_upload_id로 보낸다.
 */
export function uploadFolderCover(file: File): Promise<{ id: string }> {
  const id = newId('upload');
  uploads.set(id, URL.createObjectURL(file));
  return delay({ id });
}

/** POST /api/v1/outfit-folders */
export function createOutfitFolder(body: FolderCreate): Promise<OutfitFolder> {
  const name = body.name.trim();
  if (!name) return Promise.reject(new Error('폴더 이름을 입력해 주세요'));
  if (name.length > MAX_FOLDER_NAME) {
    return Promise.reject(new Error(`폴더 이름은 ${MAX_FOLDER_NAME}자까지 쓸 수 있어요`));
  }
  if (folders.some((f) => f.name.toLowerCase() === name.toLowerCase())) {
    return Promise.reject(new Error('같은 이름의 폴더가 있어요'));
  }
  if (folders.length >= MAX_FOLDERS) {
    return Promise.reject(new Error(`폴더는 ${MAX_FOLDERS}개까지 만들 수 있어요`));
  }

  const record: FolderRecord = {
    id: newId('folder'),
    name,
    position: folders.length,
    version: 1,
    created_at: now(),
    uploadedCoverUrl: body.cover_upload_id ? (uploads.get(body.cover_upload_id) ?? null) : null,
    entries: [],
  };
  folders.push(record);
  return delay(toFolder(record));
}

/** GET /api/v1/outfit-folders/{folderId}/entries (최신순, Mock은 한 번에 전부) */
export function getFolderEntries(folderId: string): Promise<FolderEntryPage> {
  try {
    const folder = findFolder(folderId);
    return delay({ items: [...folder.entries], next_cursor: null });
  } catch (error) {
    return Promise.reject(error);
  }
}

/** POST /api/v1/saved-outfits: 옷장 옷으로 코디를 만들고 folder_ids 폴더에 함께 넣는다 */
export function createSavedOutfit(body: SavedOutfitCreate): Promise<SavedOutfit> {
  const garmentIds = [...new Set(body.garment_ids)];
  if (garmentIds.length < 1 || garmentIds.length > MAX_GARMENTS) {
    return Promise.reject(new Error(`옷은 1~${MAX_GARMENTS}개 고를 수 있어요`));
  }

  let targets: FolderRecord[];
  try {
    targets = (body.folder_ids ?? []).map(findFolder);
  } catch (error) {
    return Promise.reject(error);
  }

  const id = newId('outfit');
  const entry = outfit(id, garmentIds, now());
  entry.saved_outfit.title = body.title.trim().slice(0, 100) || entry.saved_outfit.title;
  entry.saved_outfit.note = body.note ?? null;

  for (const folder of targets) {
    folder.entries.unshift({ ...entry, id: newId('entry') });
    folder.version += 1;
  }
  return delay(entry.saved_outfit);
}

/** 피드 게시물을 폴더에 넣기 (예정 API: 폴더에 게시물 저장). 이미 있으면 그대로 둔다 */
export function addPostToFolder(
  folderId: string,
  post: { id: string; imageUrl?: string; authorName: string; createdAt: string },
): Promise<OutfitFolder> {
  let folder: FolderRecord;
  try {
    folder = findFolder(folderId);
  } catch (error) {
    return Promise.reject(error);
  }
  if (!folder.entries.some((e) => e.type === 'post' && e.post.post_id === post.id)) {
    folder.entries.unshift({
      id: newId('entry'),
      added_at: now(),
      type: 'post',
      post: {
        id: newId('saved-post'),
        post_id: post.id,
        media: post.imageUrl ? [{ url: post.imageUrl, expires_at: expiresAt() }] : [],
        author: { id: `user-${post.authorName}`, display_name: post.authorName },
        created_at: post.createdAt,
      },
    });
    folder.version += 1;
  }
  return delay(toFolder(folder));
}

/** 피드 게시물을 모든 폴더에서 빼기 (예정 API: 게시물 저장 취소) */
export function removePostFromFolders(postId: string): Promise<void> {
  for (const folder of folders) {
    const entries = folder.entries.filter((e) => e.type !== 'post' || e.post.post_id !== postId);
    if (entries.length === folder.entries.length) continue;
    folder.entries = entries;
    folder.version += 1;
  }
  return delay(undefined);
}
