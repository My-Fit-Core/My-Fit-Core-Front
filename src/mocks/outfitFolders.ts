import { ApiError, apiRequest } from '@/apis/client';
import { uploadMedia, type MediaUploadTask } from '@/apis/upload';
import { auth } from '@/services/auth';
import { findMyGarment } from '@/utils/folderEntry';
import type {
  FolderChanges,
  FolderCreate,
  FolderEntry,
  FolderEntryPage,
  OutfitFolder,
  OutfitFolderList,
  SavedOutfit,
  SavedOutfitCreate,
} from '@/types/stylemixer';

/*
 * 스타일믹서 폴더
 * 함수 이름·요청·응답 모양은 백엔드 명세(Folders · saved-outfits, 운영 d42ad4d)를 따른다.
 * - 로그인 설정이 있으면(auth) 실제 서버를 부른다 (Issue #79): 폴더 목록·하나 보기·만들기·대표 사진·항목
 * - 데모 모드(Supabase 값 없음)는 아래 Mock(메모리 저장소, 새로고침하면 초기화)
 * - 코디 저장(createSavedOutfit)도 서버로 보낸다 (Issue #112)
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
      title: autoOutfitTitle(findMyGarment(garmentIds[0] ?? '')?.name, garmentIds.length),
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
  if (entry.type === 'post') {
    return entry.post.status === 'available' ? (entry.post.media[0]?.url ?? null) : null;
  }
  for (const id of entry.saved_outfit.garment_ids) {
    const url = findMyGarment(id)?.imageUrl;
    if (url) return url;
  }
  return null;
}

function toFolder(record: FolderRecord): OutfitFolder {
  const latest = record.entries[0];
  const autoUrl = latest ? entryImageUrl(latest) : null;
  /* 최근 항목이 코디면 그 옷들로 표지 콜라주 (서버 cover.items와 같은 모양, Issue #116) */
  const items =
    latest?.type === 'saved_outfit'
      ? latest.saved_outfit.garment_ids.flatMap((id, position) => {
          const garment = findMyGarment(id);
          return garment?.imageUrl
            ? [
                {
                  garment_id: id,
                  category: garment.classification.category,
                  position,
                  image: { url: garment.imageUrl, expires_at: expiresAt() },
                },
              ]
            : [];
        })
      : [];
  const cover = record.uploadedCoverUrl
    ? { url: record.uploadedCoverUrl, expires_at: expiresAt(), source: 'upload' as const }
    : autoUrl
      ? {
          url: autoUrl,
          expires_at: expiresAt(),
          source: 'auto' as const,
          ...(items.length > 0 ? { items } : {}),
        }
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

/**
 * 코디 제목 자동 만들기 (Figma에 입력칸이 없음). 예: "스트라이프 셔츠 외 1"
 * firstName = 고른 첫 옷의 이름, count = 고른 옷 개수. 서버가 제목 없이 받게 되면(BE PR #40) 빼도 된다
 */
export function autoOutfitTitle(firstName: string | undefined, count: number): string {
  const first = firstName?.trim() || '내 코디';
  const title = count > 1 ? `${first} 외 ${count - 1}` : first;
  return title.slice(0, 100);
}

/*
 * 서버에서 마지막으로 받은 값 (로그인 상태만)
 * 운영 서버가 5~7초 걸려서, 화면에 다시 들어오면 이 값을 먼저 보여 주고 뒤에서 새로 받는다 (Issue #79).
 * 메모리에만 두므로 새로고침하면 사라진다. 다른 계정으로 바뀌면 비운다
 */
let cachedFolders: OutfitFolderList | null = null;
const cachedFolder = new Map<string, OutfitFolder>();
const cachedEntries = new Map<string, FolderEntryPage>();
let cachedUserId: string | null = null;
/**
 * 계정이 바뀔 때마다 1씩 늘어난다. 요청을 보낼 때의 값과 응답을 받을 때의 값이 다르면
 * 그 사이 계정이 바뀐 것이라 기억하지 않는다 (A 계정 응답이 B 계정 기억에 들어가지 않게, PR #82 리뷰)
 */
let cacheGeneration = 0;
auth?.onAuthStateChange((_event, session) => {
  const userId = session?.user.id ?? null;
  if (userId === cachedUserId) return;
  cachedUserId = userId;
  cacheGeneration += 1;
  cachedFolders = null;
  cachedFolder.clear();
  cachedEntries.clear();
});

/**
 * 피드에서 폴더에 넣거나 저장을 취소하면 폴더의 개수·항목이 바뀐다 → 기억해 둔 값을 버린다
 * (다음에 폴더 화면에 들어가면 새로 받는다, Issue #87)
 */
function forgetFolderCaches() {
  cacheGeneration += 1;
  cachedFolders = null;
  cachedFolder.clear();
  cachedEntries.clear();
}

/** 마지막으로 받은 폴더 목록. 없으면(처음·데모 모드) null */
export function peekOutfitFolders(): OutfitFolderList | null {
  return cachedFolders;
}

/** 마지막으로 받은 폴더 정보와 항목 첫 묶음. 없으면 null */
export function peekFolderView(
  folderId: string,
): { folder: OutfitFolder; page: FolderEntryPage } | null {
  const folder = cachedFolder.get(folderId);
  const page = cachedEntries.get(folderId);
  return folder && page ? { folder, page } : null;
}

/** GET /api/v1/outfit-folders (position 순서) */
export async function getOutfitFolders(): Promise<OutfitFolderList> {
  if (auth) {
    const generation = cacheGeneration;
    const list = await apiRequest<OutfitFolderList>('/outfit-folders');
    if (generation === cacheGeneration) cachedFolders = list;
    return list;
  }
  const items = [...folders].sort((a, b) => a.position - b.position).map(toFolder);
  return delay({ items });
}

/** GET /api/v1/outfit-folders/{folderId} */
export async function getOutfitFolder(folderId: string): Promise<OutfitFolder> {
  if (auth) {
    const generation = cacheGeneration;
    const folder = await apiRequest<OutfitFolder>(
      `/outfit-folders/${encodeURIComponent(folderId)}`,
    );
    if (generation === cacheGeneration) cachedFolder.set(folderId, folder);
    return folder;
  }
  try {
    return delay(toFolder(findFolder(folderId)));
  } catch (error) {
    return Promise.reject(error);
  }
}

/**
 * 폴더 대표 사진 올리기 → 완료된 upload id를 FolderCreate.cover_upload_id로 보낸다.
 * 서버: 업로드 API(purpose: folder_cover). 실패해서 다시 부를 때는 같은 task를 넘긴다
 * (같은 중복 방지 키로 이어서 올린다. 사진을 새로 고르면 새 task)
 */
export async function uploadFolderCover(
  file: File,
  task: MediaUploadTask,
): Promise<{ id: string }> {
  if (auth) return { id: await uploadMedia('folder_cover', file, task) };
  const id = newId('upload');
  uploads.set(id, URL.createObjectURL(file));
  return delay({ id });
}

/**
 * POST /api/v1/outfit-folders
 * idempotencyKey: 저장 버튼을 처음 누를 때 하나 만들고, 실패해서 같은 내용으로 다시 보낼 때는 같은 키 (명세 필수)
 */
export async function createOutfitFolder(
  body: FolderCreate,
  idempotencyKey: string,
): Promise<OutfitFolder> {
  if (auth) {
    const generation = cacheGeneration;
    const folder = await apiRequest<OutfitFolder>('/outfit-folders', {
      method: 'POST',
      body: { ...body, name: body.name.trim() },
      idempotencyKey,
    });
    /* 서버가 저장했다고 돌려준 폴더를 기억해 둔 목록에 바로 넣는다 (목록 화면에 바로 보이게) */
    if (
      generation === cacheGeneration &&
      cachedFolders &&
      !cachedFolders.items.some((item) => item.id === folder.id)
    ) {
      cachedFolders = {
        items: [...cachedFolders.items, folder].sort((a, b) => a.position - b.position),
      };
    }
    return folder;
  }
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

/**
 * 바뀐 값만 보내고, 그 사이 다른 곳에서 먼저 바뀌어 버전이 다르면 최신 버전으로 **한 번 더** 보낸다.
 * 이 화면에서 바꾸지 않은 값은 보내지 않으므로 다른 곳의 수정이 남고, 같은 값은 나중에 저장한 쪽이 남는다
 * (캘린더 기록 수정과 같은 방식, Issue #128)
 */
async function patchLatest<T extends { version: number }>(
  path: string,
  version: number,
  changes: object,
): Promise<T> {
  const send = (expected: number) =>
    apiRequest<T>(path, { method: 'PATCH', body: { ...changes, expected_version: expected } });
  try {
    return await send(version);
  } catch (error) {
    if (!(error instanceof ApiError) || error.code !== 'VERSION_CONFLICT') throw error;
    const latest = await apiRequest<T>(path);
    return send(latest.version);
  }
}

/** 지우기. 이미 없으면(404) 지워진 것으로 본다 (응답을 못 받고 다시 눌렀을 때) */
async function deleteIfExists(path: string): Promise<void> {
  try {
    await apiRequest<void>(path, { method: 'DELETE' });
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 404) throw error;
  }
}

/** PATCH /api/v1/outfit-folders/{folderId}: 바꾼 이름·대표 사진만 보낸다 (Issue #128) */
export async function updateOutfitFolder(
  folder: Pick<OutfitFolder, 'id' | 'version'>,
  changes: FolderChanges,
): Promise<OutfitFolder> {
  const name = changes.name?.trim();
  if (auth) {
    const updated = await patchLatest<OutfitFolder>(
      `/outfit-folders/${encodeURIComponent(folder.id)}`,
      folder.version,
      { ...changes, ...(name !== undefined && { name }) },
    );
    /* 안의 항목은 그대로라 남기고, 폴더 정보만 새 값으로. 먼저 보낸 조회의 옛 응답은 기억하지 않는다 */
    cacheGeneration += 1;
    cachedFolder.set(updated.id, updated);
    if (cachedFolders) {
      cachedFolders = {
        items: cachedFolders.items.map((item) => (item.id === updated.id ? updated : item)),
      };
    }
    return updated;
  }
  let record: FolderRecord;
  try {
    record = findFolder(folder.id);
  } catch (error) {
    return Promise.reject(error);
  }
  if (name !== undefined) {
    if (!name) return Promise.reject(new Error('폴더 이름을 입력해 주세요'));
    if (folders.some((f) => f !== record && f.name.toLowerCase() === name.toLowerCase())) {
      return Promise.reject(new Error('같은 이름의 폴더가 있어요'));
    }
    record.name = name;
  }
  if (changes.cover_upload_id !== undefined) {
    record.uploadedCoverUrl = changes.cover_upload_id
      ? (uploads.get(changes.cover_upload_id) ?? null)
      : null;
  }
  record.version += 1;
  return delay(toFolder(record));
}

/**
 * DELETE /api/v1/outfit-folders/{folderId} (Issue #128)
 * 서버에는 코디·저장한 게시물이 남지만, 앱에서 코디를 볼 수 있는 곳은 폴더뿐이라 다시 볼 수 없다
 */
export async function deleteOutfitFolder(folderId: string): Promise<void> {
  if (auth) {
    await deleteIfExists(`/outfit-folders/${encodeURIComponent(folderId)}`);
    cacheGeneration += 1;
    cachedFolder.delete(folderId);
    cachedEntries.delete(folderId);
    if (cachedFolders) {
      cachedFolders = { items: cachedFolders.items.filter((item) => item.id !== folderId) };
    }
    return;
  }
  const index = folders.findIndex((f) => f.id === folderId);
  if (index >= 0) folders.splice(index, 1);
  await delay(undefined);
}

/**
 * PATCH /api/v1/saved-outfits/{id}: 코디의 옷 바꾸기. 제목은 첫 옷 이름으로 다시 만든다 (Issue #128)
 * 추천으로 만든 코디는 옷이 추천과 달라지면 서버가 거절해서(409) 추천 연결을 함께 끊는다
 */
export async function updateSavedOutfit(
  outfit: SavedOutfit,
  changes: { title: string; garment_ids: string[] },
): Promise<void> {
  if (auth) {
    await patchLatest<SavedOutfit>(
      `/saved-outfits/${encodeURIComponent(outfit.id)}`,
      outfit.version,
      { ...changes, ...(outfit.source_recommendation_id && { source_recommendation_id: null }) },
    );
    forgetFolderCaches();
    return;
  }
  for (const folder of folders) {
    folder.entries = folder.entries.map((entry) =>
      entry.type === 'saved_outfit' && entry.saved_outfit.id === outfit.id
        ? {
            ...entry,
            saved_outfit: {
              ...entry.saved_outfit,
              ...changes,
              version: entry.saved_outfit.version + 1,
            },
          }
        : entry,
    );
  }
  await delay(undefined);
}

/** DELETE /api/v1/saved-outfits/{id}: 코디 삭제. 들어 있던 폴더에서도 빠진다 (Issue #128) */
export async function deleteSavedOutfit(outfitId: string): Promise<void> {
  if (auth) {
    await deleteIfExists(`/saved-outfits/${encodeURIComponent(outfitId)}`);
    forgetFolderCaches();
    return;
  }
  for (const folder of folders) {
    folder.entries = folder.entries.filter(
      (entry) => entry.type !== 'saved_outfit' || entry.saved_outfit.id !== outfitId,
    );
  }
  await delay(undefined);
}

/**
 * GET /api/v1/outfit-folders/{folderId}/entries (최신순)
 * 서버는 여러 번 나눠서 준다: 다음 묶음은 받은 next_cursor를 넘긴다 (null이면 끝). Mock은 한 번에 전부
 */
export async function getFolderEntries(
  folderId: string,
  cursor?: string,
): Promise<FolderEntryPage> {
  if (auth) {
    const generation = cacheGeneration;
    const page = await apiRequest<FolderEntryPage>(
      `/outfit-folders/${encodeURIComponent(folderId)}/entries`,
      { query: { cursor } },
    );
    /* 첫 묶음만 기억한다 (다시 들어오면 첫 묶음부터 보여 준다) */
    if (!cursor && generation === cacheGeneration) cachedEntries.set(folderId, page);
    return page;
  }
  try {
    const folder = findFolder(folderId);
    return delay({ items: [...folder.entries], next_cursor: null });
  } catch (error) {
    return Promise.reject(error);
  }
}

/**
 * 따라입기 코디를 저장할 수 있는지. 따라입기는 찾은 옷이 아직 예시 옷장 옷이라(POST /mimic-jobs 연결 전)
 * 로그인 상태에서는 저장하지 않고 안내만 보여 준다 (Issue #79). 따라입기 연결 때 없앤다
 */
export const canSaveOutfits = !auth;

/**
 * POST /api/v1/saved-outfits: 옷장 옷으로 코디를 만들고 folder_ids 폴더에 함께 넣는다 (Issue #112)
 * idempotencyKey: 저장 버튼을 처음 누를 때 하나 만들고, 실패해서 같은 옷으로 다시 보낼 때는 같은 키 (명세 필수)
 */
export async function createSavedOutfit(
  body: SavedOutfitCreate,
  idempotencyKey: string,
): Promise<SavedOutfit> {
  if (auth) {
    const saved = await apiRequest<SavedOutfit>('/saved-outfits', {
      method: 'POST',
      body: { ...body, title: body.title.trim().slice(0, 100) },
      idempotencyKey,
    });
    /* 폴더의 개수·대표 사진·항목이 바뀌었다 → 다음에 폴더 화면에 들어가면 새로 받는다 */
    forgetFolderCaches();
    return saved;
  }
  return createMockSavedOutfit(body);
}

function createMockSavedOutfit(body: SavedOutfitCreate): Promise<SavedOutfit> {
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

/**
 * 피드 게시물을 폴더에 넣기 (POST /outfit-folders/{folderId}/entries, Issue #87)
 * 서버는 넣으면서 게시물을 함께 저장한다. 이미 들어 있으면 그대로 둔다
 */
export async function addPostToFolder(
  folderId: string,
  post: { id: string; imageUrl?: string; authorName: string; createdAt: string },
): Promise<void> {
  if (auth) {
    await apiRequest<unknown>(`/outfit-folders/${encodeURIComponent(folderId)}/entries`, {
      method: 'POST',
      body: { post_id: post.id },
    });
    forgetFolderCaches();
    return;
  }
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
        status: 'available',
        id: newId('saved-post'),
        post_id: post.id,
        media: post.imageUrl ? [{ url: post.imageUrl, expires_at: expiresAt() }] : [],
        author: { id: `user-${post.authorName}`, display_name: post.authorName },
        created_at: post.createdAt,
      },
    });
    folder.version += 1;
  }
  await delay(undefined);
}

/**
 * 피드 게시물을 모든 폴더에서 빼기
 * 서버는 저장 취소(setPostSaved(post, false))가 모든 폴더에서 빼 준다 → 여기서는 기억해 둔 폴더만 버린다
 */
export function removePostFromFolders(postId: string): Promise<void> {
  if (auth) {
    forgetFolderCaches();
    return Promise.resolve();
  }
  for (const folder of folders) {
    const entries = folder.entries.filter((e) => e.type !== 'post' || e.post.post_id !== postId);
    if (entries.length === folder.entries.length) continue;
    folder.entries = entries;
    folder.version += 1;
  }
  return delay(undefined);
}
