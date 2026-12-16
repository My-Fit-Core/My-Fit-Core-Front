import { createContext, useContext, useLayoutEffect, useRef } from 'react';
import type { IconName } from '@/components/common/Icon';

/**
 * logo(기본) = 뒤로 가기 + 로고 + 마이페이지 아이콘
 * title     = 뒤로 가기 + 제목
 * back-only = 뒤로 가기만
 * hidden    = 헤더 없음
 */
export type HeaderType = 'logo' | 'title' | 'back-only' | 'hidden';

export type HeaderRightAction = {
  /** 아이콘의 화면 읽기용 이름 또는 화면에 표시할 텍스트 */
  label: string;
  onClick: () => void;
} & ({ icon: IconName; variant?: never } | { icon?: never; variant: 'destructive-text' });

export type HeaderAddAction = {
  /** 화면 읽기용 이름 */
  label: string;
} & (
  | { onClick: () => void; menu?: never }
  /** 있으면 바로 실행하지 않고, 아래에 작은 버튼들을 먼저 띄운다 (위에서부터, Issue #128) */
  | { menu: { label: string; onClick: () => void }[]; onClick?: never }
);

export type HeaderOptions = {
  type?: HeaderType;
  /** title 타입에서 보여 줄 제목 */
  title?: string;
  /** 뒤로 가기를 누르면 갈 주소 (현재 기록을 바꿔치기) */
  backTo?: string;
  /** 뒤로 가기를 누르면 실행할 동작. backTo보다 우선 */
  onBack?: () => void;
  /** 뒤로 가기 표시 여부. 없으면 자동 (logo: NavBar 첫 화면에서 숨김 / 그 외: 표시) */
  showBack?: boolean;
  /** 오른쪽 버튼. 없으면 기본값(logo: 마이페이지 아이콘 / 그 외: 없음), null이면 없음 */
  right?: HeaderRightAction | null;
  /** 마이페이지 아이콘 왼쪽의 + (logo 타입에서 right가 기본값일 때만) */
  add?: HeaderAddAction;
};

export const HeaderOptionsContext = createContext<HeaderOptions>({});
export const SetHeaderOptionsContext = createContext<(options: HeaderOptions) => void>(() => {});

/** Header가 현재 화면의 설정을 읽는다 */
export function useHeaderOptions(): HeaderOptions {
  return useContext(HeaderOptionsContext);
}

/**
 * 화면에서 헤더 모양을 정한다. 화면을 벗어나면 기본값(logo)으로 돌아간다.
 * 예: useHeader({ type: 'title', title: '프로필 수정', backTo: '/mypage/profile' })
 */
export function useHeader(options: HeaderOptions): void {
  const setOptions = useContext(SetHeaderOptionsContext);

  /* onBack·onClick은 매번 새로 만들어질 수 있어서, 최신 함수를 ref에 두고 호출한다 (무한 갱신 방지) */
  const latest = useRef(options);
  useLayoutEffect(() => {
    latest.current = options;
  });

  const { type, title, backTo, showBack } = options;
  const hasOnBack = options.onBack !== undefined;
  const rightMode = options.right === null ? 'none' : options.right ? 'custom' : 'default';
  const rightIcon = options.right?.icon;
  const rightLabel = options.right?.label;
  const rightVariant = options.right?.variant;
  const addLabel = options.add?.label;
  /* 메뉴는 글자가 바뀔 때만 다시 만든다 (배열은 그릴 때마다 새로 생기므로) */
  const addMenu = options.add?.menu?.map((item) => item.label).join('\n');

  /* 화면이 그려지기 전에 적용해서 기본 헤더가 잠깐 보이는 깜빡임을 막는다 */
  useLayoutEffect(() => {
    setOptions({
      type,
      title,
      backTo,
      showBack,
      onBack: hasOnBack ? () => latest.current.onBack?.() : undefined,
      right:
        rightMode === 'none'
          ? null
          : rightLabel && (rightIcon || rightVariant)
            ? {
                ...(rightIcon ? { icon: rightIcon } : { variant: 'destructive-text' }),
                label: rightLabel,
                onClick: () => latest.current.right?.onClick(),
              }
            : undefined,
      add: addLabel
        ? addMenu === undefined
          ? { label: addLabel, onClick: () => latest.current.add?.onClick?.() }
          : {
              label: addLabel,
              menu: addMenu.split('\n').map((label, index) => ({
                label,
                onClick: () => latest.current.add?.menu?.[index]?.onClick(),
              })),
            }
        : undefined,
    });
    return () => setOptions({});
  }, [
    setOptions,
    type,
    title,
    backTo,
    showBack,
    hasOnBack,
    rightMode,
    rightIcon,
    rightLabel,
    rightVariant,
    addLabel,
    addMenu,
  ]);
}
