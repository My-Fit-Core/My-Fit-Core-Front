import { Link, useLocation, useNavigate } from 'react-router-dom';
import logo from '@/assets/images/logo-myfitcore.png';
import Icon from '@/components/common/Icon';
import HeaderAddButton from './HeaderAddButton';
import { useHeaderOptions } from './HeaderContext';

/* NavBar로 바로 가는 첫 화면. logo 헤더에서는 여기서 뒤로 가기를 숨긴다. */
const TAB_ROOT_PATHS = ['/home', '/closet', '/calendar', '/stylemixer', '/feed'];

/** 한 단계 위 주소. 예: /mypage/profile → /mypage, /mypage → /home */
function getParentPath(pathname: string): string {
  const segments = pathname.split('/').filter(Boolean);
  return segments.length > 1 ? `/${segments.slice(0, -1).join('/')}` : '/home';
}

/* 아이콘 모양은 24, 누르는 영역은 44. 음수 여백으로 아이콘이 좌우 여백 20에 오게 한다 */
const ICON_BUTTON = 'flex size-[44px] shrink-0 items-center justify-center';

/**
 * 공통 헤더 (높이 100: 위 48은 휴대폰 상태 표시줄 자리, 아래 52px 줄에 요소를 놓는다)
 * 화면마다 useHeader()로 모양을 정한다. 기본은 logo. 좌우 여백 20은 AppLayout에 있다.
 * - logo (Figma 캘린더상세정보1 652:2388): 뒤로 가기 · 로고(→ 홈) · (+) · 메뉴 모양 아이콘(→ 마이페이지)
 * - title (Figma 마이페이지 Header 443:10341): 뒤로 가기 · 제목
 * - back-only (Figma 옷장 사진 확인 727:3777): 뒤로 가기만
 */
export default function Header() {
  const { pathname, key } = useLocation();
  const navigate = useNavigate();
  const options = useHeaderOptions();
  const type = options.type ?? 'logo';

  if (type === 'hidden') return null;

  const showBack =
    options.showBack ?? (type === 'logo' ? !TAB_ROOT_PATHS.includes(pathname) : true);

  /*
   * 순서: 화면이 정한 동작(onBack) → 정한 주소(backTo) → 앱 안 기록이 있으면 직전 화면 → 없으면 한 단계 위.
   * React Router는 처음 연 화면의 key를 'default'로 둔다. navigate(-1)만 쓰면 앱 밖으로 나갈 수 있다.
   */
  function handleBack() {
    if (options.onBack) options.onBack();
    else if (options.backTo) navigate(options.backTo, { replace: true });
    else if (key !== 'default') navigate(-1);
    else navigate(getParentPath(pathname), { replace: true });
  }

  return (
    <header className="flex h-[var(--app-header-height,100px)] items-end">
      <div className="flex h-[52px] w-full min-w-0 items-center">
        {showBack && (
          <button
            type="button"
            aria-label="뒤로 가기"
            onClick={handleBack}
            className={`${ICON_BUTTON} -ml-[10px] ${type === 'title' ? 'mr-[7px]' : '-mr-[6px]'}`}
          >
            <Icon name="prev" />
          </button>
        )}

        {type === 'logo' && (
          <Link to="/home" className="shrink-0">
            <img
              src={logo}
              alt="MyFitCore"
              width={156}
              height={52}
              className="h-[52px] w-[156px]"
            />
          </Link>
        )}

        {type === 'title' && (
          <h1 className="min-w-0 truncate text-subheading1-ko text-black">{options.title}</h1>
        )}

        {options.right === undefined && type === 'logo' && (
          <>
            {options.add && <HeaderAddButton key={pathname} {...options.add} />}
            {/* +가 있으면 누르는 영역을 오른쪽으로 옮겨 겹치지 않게 한다 (아이콘 위치는 같음) */}
            <Link
              to="/mypage"
              aria-label="마이페이지"
              className={
                options.add
                  ? 'mr-[-17px] ml-[3px] flex size-[44px] shrink-0 items-center pl-[3px]'
                  : `${ICON_BUTTON} -mr-[10px] ml-auto`
              }
            >
              <Icon name="menu" />
            </Link>
          </>
        )}

        {options.right && (
          <button
            type="button"
            aria-label={options.right.label}
            onClick={options.right.onClick}
            className={`-mr-[10px] ml-auto ${
              options.right.variant === 'destructive-text'
                ? 'flex min-h-11 min-w-11 shrink-0 items-center justify-end pr-2.5 text-xs leading-[17px] font-medium text-[#a35261]'
                : ICON_BUTTON
            }`}
          >
            {options.right.icon ? (
              <Icon name={options.right.icon} />
            ) : (
              <span className="-translate-y-1">{options.right.label}</span>
            )}
          </button>
        )}
      </div>
    </header>
  );
}
