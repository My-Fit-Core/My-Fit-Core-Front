import { useAesthetics } from '@/hooks/useAesthetics';

export default function AestheticsStatus() {
  const { main, items, error, retry } = useAesthetics();
  if (error)
    return (
      <p role="alert" className="text-caption-ko">
        {error}{' '}
        <button type="button" className="underline" onClick={retry}>
          다시 시도
        </button>
      </p>
    );
  if (main) return null;
  return (
    <p role="status" className="text-caption-ko">
      {items ? '표시할 대표 추구미가 없어요.' : '추구미를 불러오는 중이에요.'}
    </p>
  );
}
