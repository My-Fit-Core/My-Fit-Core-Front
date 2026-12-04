import { useEffect, useId, useRef, useState, type ChangeEvent } from 'react';
import Button from '@/components/common/Button';
import Icon from '@/components/common/Icon';
import TextField from '@/components/common/TextField';
import { createOutfitFolder, uploadFolderCover } from '@/mocks/outfitFolders';
import type { OutfitFolder } from '@/types/stylemixer';

const MAX_NAME = 30;

export type FolderCreateFormProps = {
  /** 폴더를 만든 뒤 할 일 */
  onCreated: (folder: OutfitFolder) => void;
};

/**
 * 폴더 추가 입력 (Figma 649:5490). 스타일믹서 폴더 추가와 소셜 "새 폴더에 저장하기"에서 같이 쓴다
 * - 가운데 회색 칸을 누르면 대표 사진을 고를 수 있다 (고르지 않으면 최신 코디 사진이 자동 대표)
 * - 이름 1~30자, 같은 이름 불가 (명세 FolderCreate)
 */
export default function FolderCreateForm({ onCreated }: FolderCreateFormProps) {
  const nameId = useId();
  const fileRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState('');
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
    if (!file) return;
    setCoverFile(file);
    setCoverPreview(URL.createObjectURL(file));
  }

  async function handleSave() {
    setSaving(true);
    setError(null);
    try {
      const cover = coverFile ? await uploadFolderCover(coverFile) : null;
      const folder = await createOutfitFolder({ name, cover_upload_id: cover?.id ?? null });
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
        aria-label={coverPreview ? '대표 사진 바꾸기' : '대표 사진 고르기'}
        className="mx-auto mt-[73px] flex size-[160px] items-center justify-center overflow-hidden rounded-codi bg-gray"
      >
        {coverPreview ? (
          <img src={coverPreview} alt="" className="size-full object-cover" />
        ) : (
          <Icon name="gallery-add" className="text-white" />
        )}
      </button>
      <input ref={fileRef} type="file" accept="image/*" hidden onChange={handleFile} />

      <label htmlFor={nameId} className="mt-[23px] text-caption-ko text-black">
        폴더이름:
      </label>
      <TextField
        id={nameId}
        value={name}
        maxLength={MAX_NAME}
        onChange={(event) => setName(event.target.value)}
        className="mt-[12px]"
      />
      {error && <p className="mt-[8px] text-caption-ko text-black">{error}</p>}

      {/* Figma 위치: 화면 위에서 646 (NavBar 위) → 아래에서 123 */}
      <div className="fixed inset-x-5 bottom-[123px]">
        <Button variant="secondary" disabled={!name.trim() || saving} onClick={handleSave}>
          저장하기
        </Button>
      </div>
    </div>
  );
}
