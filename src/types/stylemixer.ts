import type { ClothingCategoryId } from '@/constants/clothingCategories';

/*
 * 스타일믹서(코디 보관함) 데이터 모양
 * 백엔드 명세(openapi.yaml 2026-12-02, Folders · saved-outfits)의 필드 이름을 그대로 쓴다 (snake_case).
 * 화면에 필요한 필드만 옮겼다. 전체 필드는 백엔드 openapi.yaml을 본다.
 */

/** 표지 콜라주에 쓸 코디 옷 하나 (BE #63) */
export type FolderCoverItem = {
  garment_id: string;
  category: ClothingCategoryId;
  position: number;
  image: { url: string; expires_at: string };
};

/**
 * 폴더 대표 사진. upload = 사용자가 고른 사진, auto = 서버가 자동으로 고른 사진
 * items가 있으면 최근 항목이 저장한 코디 → 그 옷들로 콜라주 (BE #63, Issue #116). 없으면 url 한 장
 */
export type FolderCover = {
  url: string;
  expires_at: string;
  source: 'upload' | 'auto';
  items?: FolderCoverItem[];
};

/** GET /api/v1/outfit-folders/{folderId} */
export type OutfitFolder = {
  id: string;
  /** 1~30자, 앞뒤 공백 제거, 대소문자 무시하고 중복 불가 */
  name: string;
  cover: FolderCover | null;
  entry_count: number;
  position: number;
  version: number;
  created_at: string;
};

/** GET /api/v1/outfit-folders */
export type OutfitFolderList = { items: OutfitFolder[] };

/** POST /api/v1/outfit-folders 본문 (헤더 Idempotency-Key 필수) */
export type FolderCreate = {
  name: string;
  cover_upload_id?: string | null;
};

/** PATCH /api/v1/outfit-folders/{folderId} 본문 중 바꾸는 값. cover_upload_id가 null이면 자동 대표 사진으로 (Issue #128) */
export type FolderChanges = {
  name?: string;
  cover_upload_id?: string | null;
};

/** 옷장 옷으로 만든 코디 (GET /api/v1/saved-outfits/{id}) */
export type SavedOutfit = {
  id: string;
  /** 1~100자 */
  title: string;
  note: string | null;
  /** 1~10개 */
  garment_ids: string[];
  source_recommendation_id: string | null;
  version: number;
  created_at: string;
  /** 삭제 등으로 지금은 볼 수 없는 옷 */
  unavailable_garment_ids: string[];
  source: { type: 'manual' | 'recommendation' | 'mimic'; post_id: string | null };
};

/** POST /api/v1/saved-outfits 본문 (헤더 Idempotency-Key 필수). folder_ids의 폴더에 함께 들어간다 */
export type SavedOutfitCreate = {
  title: string;
  note?: string | null;
  garment_ids: string[];
  folder_ids?: string[];
  source_recommendation_id?: string | null;
  source_mimic_job_id?: string | null;
};

/** 폴더에 저장한 피드 게시물 중 지금 볼 수 있는 것 (SavedPostView 중 화면에 쓰는 필드만) */
export type SavedPostSummary = {
  status: 'available';
  id: string;
  post_id: string;
  media: { url: string; expires_at: string }[];
  /** 사진이 없을 때 어느 게시물인지 알 수 있게 작성자·게시일도 보여 준다 (PR #58 리뷰) */
  author: { id: string; display_name: string | null };
  created_at: string;
};

/** 저장한 뒤 작성자가 비공개로 바꾼 게시물. 서버는 post_id만 준다 (명세 SavedPostView) */
export type PrivateSavedPost = { status: 'private'; post_id: string };

/** 폴더 안 항목: 저장한 게시물 또는 내가 만든 코디 */
export type FolderEntry =
  | { id: string; added_at: string; type: 'post'; post: SavedPostSummary | PrivateSavedPost }
  | { id: string; added_at: string; type: 'saved_outfit'; saved_outfit: SavedOutfit };

/** GET /api/v1/outfit-folders/{folderId}/entries */
export type FolderEntryPage = {
  items: FolderEntry[];
  next_cursor: string | null;
};
