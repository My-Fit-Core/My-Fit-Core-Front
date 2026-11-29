import { Outlet } from 'react-router-dom';
import Header from './Header';

/**
 * 헤더가 있는 화면의 공통 틀 (스플래시·로그인·온보딩 제외)
 * - 좌우 여백 20 (Figma 그리드 Margin 20). 화면에서는 좌우 여백을 따로 넣지 않는다.
 * - 사진처럼 화면 끝까지 채워야 하는 부분만 `-mx-5`를 붙인다.
 */
export default function AppLayout() {
  return (
    <div className="min-h-dvh bg-white px-5">
      <Header />
      <Outlet />
    </div>
  );
}
