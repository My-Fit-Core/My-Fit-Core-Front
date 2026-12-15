import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

/**
 * 데스크톱 휴대폰 액자(main.tsx) 안에서 화면을 옮기면 바깥 주소창도 같은 주소로 바꾼다.
 * 그래서 새로고침해도 보던 화면이 열린다 (Issue #132)
 */
export default function SyncFrameUrl() {
  const location = useLocation();
  useEffect(() => {
    window.top?.history.replaceState(null, '', window.location.href);
  }, [location]);
  return null;
}
