import { useCallback, useState } from 'react';

type ClothingImageProps = {
  src?: string | null;
  photo?: Blob;
  label: '누끼 이미지' | '원본 사진';
  className: string;
};

export default function ClothingImage({ src, photo, label, className }: ClothingImageProps) {
  const [failed, setFailed] = useState(false);
  const attachPhoto = useCallback(
    (image: HTMLImageElement | null) => {
      if (!image || !photo) return;
      const url = URL.createObjectURL(photo);
      image.src = url;
      return () => URL.revokeObjectURL(url);
    },
    [photo],
  );

  return (
    <div className={`grid place-items-center overflow-hidden bg-[#f6f4f9] ${className}`}>
      {failed || (!src && !photo) ? (
        <p role="status" className="p-3 text-center text-body2-ko text-[#70737d]">
          {failed
            ? '이미지를 불러오지 못했어요'
            : label === '원본 사진'
              ? '등록된 원본 사진이 없어요'
              : '등록된 누끼 이미지가 없어요'}
        </p>
      ) : (
        <img
          ref={photo ? attachPhoto : undefined}
          src={src ?? undefined}
          alt={label}
          className={
            photo ? 'size-full min-h-0 object-contain' : 'h-[97%] min-h-0 w-[62.4%] object-contain'
          }
          onError={() => setFailed(true)}
        />
      )}
    </div>
  );
}
