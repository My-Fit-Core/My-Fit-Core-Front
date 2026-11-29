import { Link, useLocation, useNavigate } from 'react-router-dom';
import logo from '@/assets/images/logo-myfitcore.png';
import Icon from '@/components/common/Icon';

/* NavBar로 바로 가는 첫 화면. 여기서는 뒤로 가기를 숨긴다. */
const TAB_ROOT_PATHS = ['/home', '/closet', '/calendar', '/stylemixer', '/feed'];

/**
 * 공통 헤더 (Figma 캘린더상세정보1 652:2388 기준, 높이 100)
 * - 위쪽 48은 휴대폰 상태 표시줄 자리, 아래쪽 52px 줄에 세 요소를 같은 줄로 놓는다
 * - 왼쪽: 뒤로 가기 → 로고(누르면 홈) / 오른쪽: 메뉴 모양 아이콘(누르면 마이페이지)
 * - 아이콘 모양은 24, 누르는 영역은 44. 음수 여백으로 보이는 위치는 좌우 20에 맞춘다
 * - 좌우 여백 20은 AppLayout에 있다
 */
export default function Header() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const showBack = !TAB_ROOT_PATHS.includes(pathname);

  return (
    <header className="flex h-[100px] items-end">
      <div className="flex h-[52px] w-full items-center">
        {showBack && (
          <button
            type="button"
            aria-label="뒤로 가기"
            onClick={() => navigate(-1)}
            className="-mr-[6px] -ml-[10px] flex size-[44px] shrink-0 items-center justify-center"
          >
            <Icon name="prev" />
          </button>
        )}
        <Link to="/home" className="shrink-0">
          <img src={logo} alt="MyFitCore" width={156} height={52} className="h-[52px] w-[156px]" />
        </Link>
        <Link
          to="/mypage"
          aria-label="마이페이지"
          className="-mr-[10px] ml-auto flex size-[44px] shrink-0 items-center justify-center"
        >
          <Icon name="menu" />
        </Link>
      </div>
    </header>
  );
}
