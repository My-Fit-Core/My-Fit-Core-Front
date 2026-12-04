import { useLocation, useNavigate } from 'react-router-dom';
import { useHeader } from '@/components/layout/HeaderContext';

export function useProfileEditorHeader(title: string) {
  const { state } = useLocation();
  const navigate = useNavigate();

  function returnToProfile() {
    // 프로필에서 열었다면 기존 기록을 사용하고, 직접 진입했다면 현재 주소를 교체한다.
    if (state?.fromProfile === true) {
      navigate(-1);
    } else {
      navigate('/mypage/profile', { replace: true });
    }
  }

  useHeader({ type: 'title', title, onBack: returnToProfile });
  return returnToProfile;
}
