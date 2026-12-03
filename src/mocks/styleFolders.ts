/*
 * 스타일믹서 폴더 (UI 개발 전용 Mock, 메모리 저장소. 새로고침하면 초기화)
 * 피드 📌 저장은 고른 폴더에 게시물을 바로 넣는다 (추가 설정·수정 없음)
 * 스타일믹서 화면을 만들 때 같은 Mock을 이어서 쓴다
 */

export type StyleFolder = {
  id: string;
  name: string;
  /** 폴더에 들어 있는 피드 게시물 */
  postIds: string[];
  /** 폴더에 들어 있는 코디 (따라입기 등으로 만든 것) */
  styles: { id: string; itemIds: string[] }[];
};

const MOCK_DELAY_MS = 300;

function delay<T>(value: T): Promise<T> {
  return new Promise((resolve) => setTimeout(() => resolve(value), MOCK_DELAY_MS));
}

const folders: StyleFolder[] = [
  { id: 'f1', name: '데일리', postIds: [], styles: [] },
  { id: 'f2', name: '데이트룩', postIds: [], styles: [] },
  { id: 'f3', name: '출근룩', postIds: [], styles: [] },
];

const copy = (f: StyleFolder): StyleFolder => ({
  ...f,
  postIds: [...f.postIds],
  styles: f.styles.map((s) => ({ ...s, itemIds: [...s.itemIds] })),
});

function findFolder(folderId: string): StyleFolder {
  const folder = folders.find((f) => f.id === folderId);
  if (!folder) throw new Error(`폴더를 찾을 수 없어요: ${folderId}`);
  return folder;
}

/** 내 스타일믹서 폴더 목록 (예정 API: GET /stylemixer/folders) */
export function getStyleFolders(): Promise<StyleFolder[]> {
  return delay(folders.map(copy));
}

/** 게시물을 폴더에 넣기 (예정 API: POST /stylemixer/folders/{folderId}/posts) */
export function addPostToFolder(folderId: string, postId: string): Promise<StyleFolder> {
  const folder = findFolder(folderId);
  if (!folder.postIds.includes(postId)) folder.postIds.push(postId);
  return delay(copy(folder));
}

/**
 * 옷장 아이템으로 만든 코디를 폴더에 바로 저장 (따라입기 "찾음" → 네)
 * 예정 API: POST /stylemixer/folders/{folderId}/styles  body { itemIds, sourcePostId }
 */
export function addStyleToFolder(
  folderId: string,
  itemIds: string[],
  sourcePostId?: string,
): Promise<StyleFolder> {
  const folder = findFolder(folderId);
  folder.styles.push({ id: `style-${sourcePostId ?? 'new'}-${Date.now()}`, itemIds: [...itemIds] });
  return delay(copy(folder));
}

/** 게시물을 모든 폴더에서 빼기 (예정 API: DELETE /stylemixer/folders/posts/{postId}) */
export function removePostFromFolders(postId: string): Promise<void> {
  for (const folder of folders) folder.postIds = folder.postIds.filter((id) => id !== postId);
  return delay(undefined);
}
