import { useEffect, useId, useRef, useState, type ChangeEvent } from 'react';
import Button from '@/components/common/Button';
import Icon from '@/components/common/Icon';
import TextField from '@/components/common/TextField';
import { createIdempotencyKey } from '@/apis/client';
import {
  checkPhoto,
  createMediaUploadTask,
  PHOTO_TYPES,
  type MediaUploadTask,
} from '@/apis/upload';
import { createOutfitFolder, uploadFolderCover } from '@/mocks/outfitFolders';
import type { OutfitFolder } from '@/types/stylemixer';
import LoadingNotice from './LoadingNotice';

const MAX_NAME = 30;

export type FolderCreateFormProps = {
  /** 폴더를 만든 뒤 할 일 */
  onCreated: (folder: OutfitFolder) => void;
};

/**
 * 폴더 추가 입력 (Figma 649:5490). 스타일믹서 폴더 추가와 소셜 "새 폴더에 저장하기"에서 같이 쓴다
 * - 가운데 회색 칸을 누르면 대표 사진을 고를 수 있다 (고르지 않으면 최신 코디 사진이 자동 대표)
 * - 이름 1~30자, 같은 이름 불가 (명세 FolderCreate)
 * - 저장에 실패해 다시 누르면 같은 업로드 작업·같은 중복 방지 키로 보낸다 (사진·폴더가 두 번 생기지 않게, Issue #79).
 *   사진을 새로 고르거나 이름을 바꾸면 새 키. 저장하는 동안에는 사진·이름을 바꿀 수 없다 (PR #82 리뷰)
 */
export default function FolderCreateForm({ onCreated }: FolderCreateFormProps) {
  const nameId = useId();
  const fileRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState('');
  const [cover, setCover] = useState<{ file: File; task: MediaUploadTask } | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /* 지금 입력 내용(이름·사진)으로 처음 저장을 누를 때 만든 키. 내용이 바뀌면 비운다 */
  const saveKey = useRef<string | null>(null);

  /* 저장 중에 뒤로 가기 등으로 화면을 떠났으면, 저장이 끝나도 다음 일을 하지 않는다 */
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  /* 미리보기 주소는 바뀌거나 화면을 떠날 때 정리한다 */
  useEffect(() => {
    if (!coverPreview) return;
    return () => URL.revokeObjectURL(coverPreview);
  }, [coverPreview]);

  function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || saving) return;
    try {
      checkPhoto(file);
    } catch (e) {
      setError(e instanceof Error ? e.message : '이 사진은 쓸 수 없어요');
      return;
    }
    setError(null);
    setCover({ file, task: createMediaUploadTask() });
    setCoverPreview(URL.createObjectURL(file));
    saveKey.current = null;
  }

  async function handleSave() {
    if (saving) return;
    setSaving(true);
    setError(null);
    /* 이번 요청에 쓸 키를 여기서 고정한다 (저장 중 입력이 바뀌어도 키가 빠지지 않게) */
    const idempotencyKey = (saveKey.current ??= createIdempotencyKey());
    try {
      const upload = cover ? await uploadFolderCover(cover.file, cover.task) : null;
      const folder = await createOutfitFolder(
        { name, cover_upload_id: upload?.id ?? null },
        idempotencyKey,
      );
      if (!mounted.current) return;
      onCreated(folder);
    } catch (e) {
      if (!mounted.current) return;
      setError(e instanceof Error ? e.message : '폴더를 만들지 못했어요');
      setSaving(false);
    }
  }

  return (
    <div className="flex flex-col">
      <button
        type="button"
        onClick={() => fileRef.current?.click()}
        disabled={saving}
        aria-label={coverPreview ? '대표 사진 바꾸기' : '대표 사진 고르기'}
        className="mx-auto mt-[73px] flex size-[160px] items-center justify-center overflow-hidden rounded-codi bg-gray"
      >
        {coverPreview ? (
          <img src={coverPreview} alt="" className="size-full object-cover" />
        ) : (
          <Icon name="gallery-add" className="text-white" />
        )}
      </button>
      <input
        ref={fileRef}
        type="file"
        accept={PHOTO_TYPES.join(',')}
        hidden
        onChange={handleFile}
      />

      <label htmlFor={nameId} className="mt-[23px] text-caption-ko text-black">
        폴더이름:
      </label>
      <TextField
        id={nameId}
        value={name}
        maxLength={MAX_NAME}
        disabled={saving}
        onChange={(event) => {
          setName(event.target.value);
          saveKey.current = null;
        }}
        className="mt-[12px]"
      />
      {error && <p className="mt-[8px] text-caption-ko text-black">{error}</p>}
      {/* 서버가 느려서(5~10초) 저장하는 동안 안내 */}
      {saving && <LoadingNotice message="폴더를 저장하고 있어요" />}

      {/* Figma 위치: 화면 위에서 646 (NavBar 위) → 아래에서 123 */}
      <div className="fixed inset-x-5 bottom-[123px]">
        <Button variant="secondary" disabled={!name.trim() || saving} onClick={handleSave}>
          저장하기
        </Button>
      </div>
    </div>
  );
}
