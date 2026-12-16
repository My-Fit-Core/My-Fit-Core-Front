import { getAesthetics, saveAesthetics } from '@/apis/aesthetics';
import { useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import Button from '@/components/common/Button';
import Icon from '@/components/common/Icon';
import StyleTag from '@/components/common/StyleTag';
import AICodiCard from '@/components/home/AICodiCard';
import OnboardingChoice from '@/components/onboarding/OnboardingChoice';
import { PURSUIT_STYLES, type PursuitStyleId } from '@/constants/pursuitStyles';
import { diagnosisCards, diagnosePursuit } from '@/utils/pursuitDiagnosis';
import type { PursuitPreferences } from '@/types/pursuit';
import { savePursuitPreferences } from '@/mocks/pursuitPreferences';

import { apiRequest } from '@/apis/client';
import { MyProfileContext } from '@/hooks/useMyProfile';
import { RefreshAccountProfileContext } from '@/routes/AccountProfileContext';
import { auth } from '@/services/auth';

type StyleId = PursuitStyleId;

/* Figma(500:1825)는 5종을 흩어 놓았지만, 7종은 세로 한 줄로 나열 */
const STYLE_IDS = Object.keys(PURSUIT_STYLES) as StyleId[];

const MAX_SECONDARY = 2;
const DIAGNOSIS_MIN = 3;
const DIAGNOSIS_MAX = 5;
/* 선택 카드를 누른 뒤 초록 빛을 보여 주고 넘어가기까지의 시간 */
const CHOICE_DELAY_MS = 300;

type Step = 'question' | 'primary' | 'secondary' | 'diagnose' | 'result';
type Path = 'know' | 'find';

/** 온보딩 상단: ‹ + 제목 (Figma 2순위 500:1825 기준, 제목 heading2-ko 28px) */
function StepTitle({
  title,
  onBack,
  sticky = false,
  small = false,
}: {
  title: string;
  onBack: () => void;
  sticky?: boolean;
  /** 제목을 24px로 줄인다 (heading2-ko 28px보다 작게, 토큰 없음) */
  small?: boolean;
}) {
  return (
    <div
      className={`flex h-[var(--app-header-height,100px)] items-end ${sticky ? 'sticky top-0 z-10 -mx-5 bg-white px-5' : ''}`}
    >
      <div className="flex h-[52px] w-full min-w-0 items-center">
        <button
          type="button"
          aria-label="뒤로 가기"
          onClick={onBack}
          className="-mr-[8px] -ml-[10px] flex size-[44px] shrink-0 items-center justify-center"
        >
          <Icon name="prev" />
        </button>
        <h1 className={`min-w-0 text-heading2-ko text-black ${small ? 'text-[24px]!' : ''}`}>
          {title}
        </h1>
      </div>
    </div>
  );
}

/** 화면 아래 버튼 자리 (Figma: 화면 아래에서 90 위) */
function BottomAction({
  children,
  sticky = false,
  compact = false,
}: {
  children: ReactNode;
  sticky?: boolean;
  /** 아래 여백 90 대신 max(32, 안전 영역) */
  compact?: boolean;
}) {
  return (
    <div
      className={
        sticky
          ? 'sticky bottom-0 -mx-5 mt-auto bg-white px-5 pt-4 pb-[max(32px,env(safe-area-inset-bottom))]'
          : `mt-auto pt-4 ${compact ? 'pb-[max(32px,env(safe-area-inset-bottom))]' : 'pb-[90px]'}`
      }
    >
      {children}
    </div>
  );
}

/**
 * 온보딩 (Issue #40)
 * ① 질문 → (알고 있음) ② 1순위 → ③ 2순위 → 홈
 *        → (찾고 싶음) ④ 진단 3~5장 → ⑤ 결과 → 홈
 * 한 주소(/onboarding) 안에서 단계를 바꾼다.
 * 공통 틀(AppLayout) 밖에 있으므로 헤더 없이 제목을 직접 그리고, 좌우 여백 20(px-5)도 직접 넣는다.
 */
export default function OnboardingPage() {
  const navigate = useNavigate();
  const account = useContext(MyProfileContext);
  const refreshAccountProfile = useContext(RefreshAccountProfileContext);

  const [step, setStep] = useState<Step>('question');
  const [path, setPath] = useState<Path | null>(null);
  const [primary, setPrimary] = useState<StyleId | null>(null);
  const [secondary, setSecondary] = useState<StyleId[]>([]);
  const [picks, setPicks] = useState<string[]>([]);
  const [result, setResult] = useState<PursuitPreferences | null>(null);
  const [saveError, setSaveError] = useState('');
  const [saving, setSaving] = useState(false);
  const saveAttempt = useRef<AbortController | null>(null);
  useLayoutEffect(() => () => saveAttempt.current?.abort(), []);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    },
    [],
  );

  function choosePath(next: Path) {
    setPath(next);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      setStep(next === 'know' ? 'primary' : 'diagnose');
    }, CHOICE_DELAY_MS);
  }

  function choosePrimary(style: StyleId) {
    setPrimary(style);
    setSecondary((current) => current.filter((s) => s !== style));
  }

  function toggleSecondary(style: StyleId) {
    setSecondary((current) => {
      if (current.includes(style)) return current.filter((s) => s !== style);
      if (current.length >= MAX_SECONDARY) return current;
      return [...current, style];
    });
  }

  function togglePick(id: string) {
    setPicks((current) => {
      if (current.includes(id)) return current.filter((p) => p !== id);
      if (current.length >= DIAGNOSIS_MAX) return current;
      return [...current, id];
    });
  }

  async function finish() {
    const preferences =
      path === 'find'
        ? result
        : primary
          ? { primaryStyle: primary, secondaryStyles: secondary }
          : null;
    if (!preferences) return;
    if (auth) {
      if (!account || account.signal.aborted || saveAttempt.current) return;
      const userId = account.account.id;
      const controller = new AbortController();
      saveAttempt.current = controller;
      const signal = AbortSignal.any([account.signal, controller.signal]);
      setSaving(true);
      setSaveError('');
      try {
        const catalog = await getAesthetics(signal);
        signal.throwIfAborted();
        await saveAesthetics(
          catalog,
          [preferences.primaryStyle, ...preferences.secondaryStyles],
          userId,
          signal,
        );
        signal.throwIfAborted();
        const state = await apiRequest<{ completed: boolean }>('/me/onboarding', {
          method: 'PUT',
          userId,
          signal,
          body: { knows_aesthetic: path === 'know', tutorial_seen: false, completed: true },
        });
        signal.throwIfAborted();
        if (!state.completed) throw new Error('온보딩 저장을 다시 시도해 주세요.');
        refreshAccountProfile();
        navigate('/home', { replace: true });
      } catch (err) {
        if (!signal.aborted)
          setSaveError(err instanceof Error ? err.message : '추구미를 저장하지 못했습니다.');
      } finally {
        saveAttempt.current = null;
        if (!signal.aborted) setSaving(false);
      }
      return;
    }
    savePursuitPreferences(preferences);
    navigate('/home', { replace: true });
  }

  if (step === 'question') {
    return (
      <main className="flex min-h-dvh flex-col bg-white px-5 items-center justify-center">
        <OnboardingChoice selected={path === 'know'} onClick={() => choosePath('know')}>
          {'당신은 당신의 추구미를\n알고 있나요?'}
        </OnboardingChoice>
        <p aria-hidden="true" className="mt-[21px] mb-[29px] font-en text-heading1-en">
          vs
        </p>
        <OnboardingChoice selected={path === 'find'} onClick={() => choosePath('find')}>
          {'당신의 추구미를 찾고\n싶나요?'}
        </OnboardingChoice>
      </main>
    );
  }

  if (step === 'primary' || step === 'secondary') {
    const isPrimary = step === 'primary';
    /* 보조 추구미는 0~2개 (마이페이지와 같은 규칙). 하나도 안 골라도 넘어갈 수 있다 */
    const canConfirm = isPrimary ? primary !== null : true;
    return (
      <main className="flex min-h-dvh flex-col bg-white px-5">
        <StepTitle
          title={isPrimary ? '1순위 추구미 선택' : '2순위 추구미 선택'}
          onBack={() => {
            if (!saving) setStep(isPrimary ? 'question' : 'primary');
          }}
          small
        />
        <p className="mt-[10px] text-body2-ko text-black">
          {isPrimary
            ? '가장 좋아하는 스타일을 1개 선택하세요'
            : `추가로 좋아하는 스타일을 최대 ${MAX_SECONDARY}개 선택하세요`}
        </p>
        <div className="flex flex-1 flex-col items-center justify-center gap-[10px]">
          {STYLE_IDS.map((style) => {
            const selected = isPrimary ? primary === style : secondary.includes(style);
            const disabled =
              !isPrimary && (style === primary || (secondary.length >= MAX_SECONDARY && !selected));
            return (
              <StyleTag
                key={style}
                state={selected ? 'selected' : 'default'}
                disabled={disabled || saving}
                onClick={() => (isPrimary ? choosePrimary(style) : toggleSecondary(style))}
              >
                {PURSUIT_STYLES[style]}
              </StyleTag>
            );
          })}
        </div>
        <BottomAction>
          {saveError && <p role="alert">{saveError}</p>}
          <Button
            disabled={!canConfirm || saving}
            onClick={() => (isPrimary ? setStep('secondary') : finish())}
          >
            확인
          </Button>
        </BottomAction>
      </main>
    );
  }

  if (step === 'diagnose') {
    const canSubmit = picks.length >= DIAGNOSIS_MIN && picks.length <= DIAGNOSIS_MAX;
    return (
      <main className="flex min-h-dvh flex-col bg-white px-5">
        <StepTitle title="3~5장 선택해 주세요" onBack={() => setStep('question')} sticky small />
        <div className="mt-[20px] grid grid-cols-[repeat(3,91px)] justify-between gap-y-[23px]">
          {diagnosisCards.map((card, index) => {
            const selected = picks.includes(card.id);
            return (
              <AICodiCard
                key={card.id}
                label={`코디 ${index + 1}`}
                imageUrl={card.imageUrl}
                className="[&_img]:object-contain"
                selected={selected}
                disabled={!selected && picks.length >= DIAGNOSIS_MAX}
                onClick={() => togglePick(card.id)}
              />
            );
          })}
        </div>
        <BottomAction sticky>
          <p aria-live="polite" className="sr-only">
            {picks.length}장 선택됨
          </p>
          <Button
            disabled={!canSubmit}
            onClick={() => {
              setResult(diagnosePursuit(picks));
              setSaveError('');
              setStep('result');
            }}
          >
            확인
          </Button>
        </BottomAction>
      </main>
    );
  }

  return (
    <main className="relative flex min-h-dvh flex-col bg-white px-5">
      {/* 결과가 마음에 안 들면 코디를 다시 고른다 (고른 코디는 그대로). 제목 첫 줄 옆에 겹쳐 놓아 카드 세 줄이 한 화면에 들어가게 */}
      <button
        type="button"
        aria-label="코디 다시 고르기"
        disabled={saving}
        onClick={() => setStep('diagnose')}
        className="absolute top-[31px] left-[10px] flex size-[44px] items-center justify-center disabled:opacity-40"
      >
        <Icon name="prev" />
      </button>
      <h1 className="mt-[32px] text-center text-heading2-ko text-black">
        당신의 추구미는
        <br />
        {result ? PURSUIT_STYLES[result.primaryStyle] : ''} 입니다!!
      </h1>
      {result &&
        [result.primaryStyle, ...result.secondaryStyles].map((style, index) => (
          <section key={style} className="mt-[24px]">
            <h2 className="mb-[10px] text-body2-ko">
              {index === 0 ? '대표' : '보조'} · {PURSUIT_STYLES[style]}
            </h2>
            <div className="grid grid-cols-[repeat(3,91px)] justify-between gap-y-[23px]">
              {diagnosisCards
                .filter((card) => card.style === style)
                .map((card, i) => (
                  <AICodiCard
                    key={card.id}
                    label={`${PURSUIT_STYLES[style]} 코디 ${i + 1}`}
                    imageUrl={card.imageUrl}
                    /* 세 줄이 화면에 들어가게 카드 높이를 줄인다 (140~100). 392 = 카드 밖 높이 합(안내 문구 포함) */
                    className="h-[max(100px,min(140px,calc((100dvh-392px)/3)))]! [&_img]:object-contain"
                  />
                ))}
            </div>
          </section>
        ))}
      <BottomAction compact>
        {saveError && <p role="alert">{saveError}</p>}
        <p className="mb-2 text-center text-caption-ko text-black/60">
          마이페이지에서 추구미를 변경할 수 있습니다
        </p>
        <Button disabled={saving} onClick={finish}>
          시작하기
        </Button>
      </BottomAction>
    </main>
  );
}
