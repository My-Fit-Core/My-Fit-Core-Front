import { getAesthetics, saveAesthetics } from '@/apis/aesthetics';
import { useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import Button from '@/components/common/Button';
import Icon from '@/components/common/Icon';
import StyleTag from '@/components/common/StyleTag';
import AICodiCard from '@/components/home/AICodiCard';
import OnboardingChoice from '@/components/onboarding/OnboardingChoice';
import { PURSUIT_STYLES, type PursuitStyleId } from '@/constants/pursuitStyles';
import {
  getDiagnosisCards,
  requestPursuitDiagnosis,
  type CodiImage,
  type PursuitDiagnosisResult,
} from '@/mocks/pursuitDiagnosis';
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
/* 진단용 코디를 불러오는 동안 보여 줄 빈 카드 수 (Figma 15장) */
const DIAGNOSIS_PLACEHOLDER_COUNT = 15;
/* 선택 카드를 누른 뒤 초록 빛을 보여 주고 넘어가기까지의 시간 */
const CHOICE_DELAY_MS = 300;

type Step = 'question' | 'primary' | 'secondary' | 'diagnose' | 'result';
type Path = 'know' | 'find';

/** 온보딩 상단: ‹ + 제목 (Figma 2순위 500:1825 기준, 제목 heading2-ko 28px) */
function StepTitle({ title, onBack }: { title: string; onBack: () => void }) {
  return (
    <div className="flex h-[100px] items-end">
      <div className="flex h-[52px] w-full min-w-0 items-center">
        <button
          type="button"
          aria-label="뒤로 가기"
          onClick={onBack}
          className="-mr-[8px] -ml-[10px] flex size-[44px] shrink-0 items-center justify-center"
        >
          <Icon name="prev" />
        </button>
        <h1 className="min-w-0 text-heading2-ko text-black">{title}</h1>
      </div>
    </div>
  );
}

/** 화면 아래 버튼 자리 (Figma: 화면 아래에서 90 위) */
function BottomAction({ children, sticky = false }: { children: ReactNode; sticky?: boolean }) {
  return (
    <div
      className={
        sticky
          ? 'sticky bottom-0 -mx-5 mt-auto bg-white px-5 pt-4 pb-[90px]'
          : 'mt-auto pt-4 pb-[90px]'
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
  const [result, setResult] = useState<PursuitDiagnosisResult | null>(null);
  const [saveError, setSaveError] = useState('');
  const [saving, setSaving] = useState(false);
  const saveAttempt = useRef<AbortController | null>(null);
  useLayoutEffect(() => () => saveAttempt.current?.abort(), []);
  const [diagnosing, setDiagnosing] = useState(false);
  const [diagnosisCards, setDiagnosisCards] = useState<CodiImage[]>([]);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  /* 진단 요청 번호. 화면을 벗어나거나 새로 요청하면 바뀌어서, 늦게 온 이전 응답은 버린다 */
  const diagnosisRequestRef = useRef(0);

  /* 진단용 코디 목록은 백엔드에서 받아 온다 (지금은 Mock) */
  useEffect(() => {
    let active = true;
    if (auth) return;
    getDiagnosisCards().then((cards) => {
      if (active) setDiagnosisCards(cards);
    });
    return () => {
      active = false;
    };
  }, []);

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

  async function submitDiagnosis() {
    const requestId = ++diagnosisRequestRef.current;
    setDiagnosing(true);
    try {
      const response = await requestPursuitDiagnosis(picks);
      if (requestId !== diagnosisRequestRef.current) return;
      setResult(response);
      setStep('result');
    } finally {
      if (requestId === diagnosisRequestRef.current) setDiagnosing(false);
    }
  }

  /** 진단 화면에서 질문으로 돌아가기: 진행 중인 요청 결과는 무시한다 */
  function leaveDiagnosis() {
    diagnosisRequestRef.current += 1;
    setDiagnosing(false);
    setStep('question');
  }

  /*
   * 마이페이지와 같은 형식(대표 1 + 보조 최대 2)으로 저장하고 홈으로 간다.
   * - 추구미를 아는 경우: 대표 = 1순위, 보조 = 2순위
   * - 진단한 경우: 백엔드(지금은 Mock)가 정한 대표·보조
   */
  async function finish() {
    if (auth) {
      if (!account || account.signal.aborted || !primary || saveAttempt.current) return;
      const userId = account.account.id;
      const controller = new AbortController();
      saveAttempt.current = controller;
      const signal = AbortSignal.any([account.signal, controller.signal]);
      setSaving(true);
      setSaveError('');
      try {
        const catalog = await getAesthetics(signal);
        signal.throwIfAborted();
        await saveAesthetics(catalog, [primary, ...secondary], userId, signal);
        signal.throwIfAborted();
        const state = await apiRequest<{ completed: boolean }>('/me/onboarding', {
          method: 'PUT',
          userId,
          signal,
          body: { knows_aesthetic: true, tutorial_seen: false, completed: true },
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
    if (path === 'find' && result) {
      savePursuitPreferences({
        primaryStyle: result.primaryStyle,
        secondaryStyles: result.secondaryStyles,
      });
    } else if (path === 'know' && primary) {
      savePursuitPreferences({ primaryStyle: primary, secondaryStyles: secondary });
    }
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
        {auth && <p role="status">사진 진단을 준비 중입니다. 추구미를 직접 선택해 주세요.</p>}
        <OnboardingChoice
          disabled={Boolean(auth)}
          selected={path === 'find'}
          onClick={() => choosePath('find')}
        >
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
    const canSubmit = picks.length >= DIAGNOSIS_MIN && picks.length <= DIAGNOSIS_MAX && !diagnosing;
    return (
      <main className="flex min-h-dvh flex-col bg-white px-5">
        <StepTitle title="3~5장 선택해 주세요" onBack={leaveDiagnosis} />
        <div className="mt-[20px] grid grid-cols-[repeat(3,91px)] justify-between gap-y-[23px]">
          {diagnosisCards.length === 0
            ? Array.from({ length: DIAGNOSIS_PLACEHOLDER_COUNT }, (_, index) => (
                <AICodiCard key={index} label="코디 불러오는 중" />
              ))
            : diagnosisCards.map((card, index) => {
                const selected = picks.includes(card.id);
                return (
                  <AICodiCard
                    key={card.id}
                    label={`코디 ${index + 1}`}
                    imageUrl={card.imageUrl}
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
          <Button disabled={!canSubmit} onClick={submitDiagnosis}>
            {diagnosing ? '분석 중...' : '확인'}
          </Button>
        </BottomAction>
      </main>
    );
  }

  return (
    <main className="flex min-h-dvh flex-col bg-white px-5">
      <h1 className="mt-[65px] text-center text-heading2-ko text-black">
        당신의 추구미는
        <br />
        {result ? PURSUIT_STYLES[result.primaryStyle] : ''} 입니다!!
      </h1>
      <div className="mt-[40px] grid grid-cols-[repeat(3,91px)] justify-between gap-y-[23px]">
        {(result?.recommendations ?? []).map((card, index) => (
          <AICodiCard key={card.id} label={`추천 코디 ${index + 1}`} imageUrl={card.imageUrl} />
        ))}
      </div>
      <BottomAction>
        <Button onClick={finish}>시작하기</Button>
      </BottomAction>
    </main>
  );
}
