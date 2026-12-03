import { Outlet } from 'react-router-dom';
import NavBar from './NavBar';

/**
 * NavBar가 있는 화면의 공통 틀 (AppLayout 안에서 사용)
 * - 아래 여백 90 (Figma 그리드 하단 90): 화면 내용이 NavBar에 가려지지 않게 한다
 */
export default function MainLayout() {
  return (
    <div className="pb-[90px]">
      <Outlet />
      <NavBar />
    </div>
  );
}
