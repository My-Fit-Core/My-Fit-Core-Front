import { useNavigate } from 'react-router-dom';
import { useHeader } from '@/components/layout/HeaderContext';
import FolderCreateForm from '@/components/stylemixer/FolderCreateForm';

/** 폴더 추가 (Figma 649:5490). 저장하면 폴더 목록으로 */
export default function FolderCreatePage() {
  const navigate = useNavigate();
  useHeader({ backTo: '/stylemixer' });

  return (
    <main>
      <FolderCreateForm onCreated={() => navigate('/stylemixer', { replace: true })} />
    </main>
  );
}
