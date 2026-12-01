import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import Button from '@/components/common/Button';
import Icon from '@/components/common/Icon';
import StyleTag from '@/components/common/StyleTag';
import AICodiCard from '@/components/home/AICodiCard';
import OnboardingChoice from '@/components/onboarding/OnboardingChoice';
import { requestPursuitDiagnosis } from '@/mocks/pursuitDiagnosis';

// TODO(#24): 마이페이지 PR이 합쳐지면 '@/constants/pursuitStyles'의 PURSUIT_STYLES로 바꾼다 (ID 동일)
const STYLE_LABELS = {
  feminine: '페미닌',
  y2k: 'Y2K',
  minimal: '미니멀',
  vintage_layered: '빈티지 레이어드',
  casual: '캐주얼',
} as const;
type StyleId = keyof typeof STYLE_LABELS;

/* Figma 순서·배치 (500:1825): 위 줄 3개는 양 끝까지, 아래 줄 2개는 왼쪽을 30 들여서 */
const STYLE_ROWS: { styles: StyleId[]; className: string }[] = [
  { styles: ['y2k', 'feminine', 'casual'], className: 'justify-between px-[5px]' },
  { styles: ['minimal', 'vintage_layered'], className: 'justify-between pl-[30px]' },
];

const MAX_SECONDARY = 2;
const DIAGNOSIS_MIN = 3;
const DIAGNOSIS_MAX = 5;
/* 진단용 코디 카드 15장 (사진은 추후 API) */
const DIAGNOSIS_CARD_IDS = Array.from({ length: 15 }, (_, i) => `codi-${i + 1}`);
/* 선택 카드를 누른 뒤 초록 빛을 보여 주고 넘어가기까지의 시간 */
const CHOICE_DELAY_MS = 300;

type Step = 'question' | 'primary' | 'secondary' | 'diagnose' | 'result';
type Path = 'know' | 'find';

function isStyleId(value: string): value is StyleId {
  return Object.hasOwn(STYLE_LABELS, value);
}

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

  const [step, setStep] = useState<Step>('question');
  const [path, setPath] = useState<Path | null>(null);
  const [primary, setPrimary] = useState<StyleId | null>(null);
  const [secondary, setSecondary] = useState<StyleId[]>([]);
  const [picks, setPicks] = useState<string[]>([]);
  const [result, setResult] = useState<{ style: StyleId; recommendationIds: string[] } | null>(
    null,
  );
  const [diagnosing, setDiagnosing] = useState(false);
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

  async function submitDiagnosis() {
    setDiagnosing(true);
    try {
      const response = await requestPursuitDiagnosis(picks);
      if (isStyleId(response.style)) {
        setResult({ style: response.style, recommendationIds: response.recommendationIds });
        setStep('result');
      }
    } finally {
      setDiagnosing(false);
    }
  }

  function finish() {
    // TODO(#24): savePursuitPreferences({ primaryStyle, secondaryStyles })로 저장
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
    const canConfirm = isPrimary ? primary !== null : secondary.length > 0;
    return (
      <main className="flex min-h-dvh flex-col bg-white px-5">
        <StepTitle
          title={isPrimary ? '1순위 추구미 선택' : '2순위 추구미 선택'}
          onBack={() => setStep(isPrimary ? 'question' : 'primary')}
        />
        <p className="mt-[10px] text-body2-ko text-black">
          {isPrimary
            ? '가장 좋아하는 스타일을 1개 선택하세요'
            : `추가로 좋아하는 스타일을 최대 ${MAX_SECONDARY}개 선택하세요`}
        </p>
        <div className="flex flex-1 flex-col justify-center gap-[24px]">
          {STYLE_ROWS.map((row) => (
            <div key={row.styles.join()} className={`flex ${row.className}`}>
              {row.styles.map((style) => {
                const selected = isPrimary ? primary === style : secondary.includes(style);
                const disabled =
                  !isPrimary &&
                  (style === primary || (secondary.length >= MAX_SECONDARY && !selected));
                return (
                  <StyleTag
                    key={style}
                    state={selected ? 'selected' : 'default'}
                    disabled={disabled}
                    onClick={() => (isPrimary ? choosePrimary(style) : toggleSecondary(style))}
                  >
                    {STYLE_LABELS[style]}
                  </StyleTag>
                );
              })}
            </div>
          ))}
        </div>
        <BottomAction>
          <Button
            disabled={!canConfirm}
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
        <StepTitle title="3~5장 선택해 주세요" onBack={() => setStep('question')} />
        <div className="mt-[20px] grid grid-cols-[repeat(3,91px)] justify-between gap-y-[23px]">
          {DIAGNOSIS_CARD_IDS.map((id, index) => {
            const selected = picks.includes(id);
            return (
              <AICodiCard
                key={id}
                label={`코디 ${index + 1}`}
                selected={selected}
                disabled={!selected && picks.length >= DIAGNOSIS_MAX}
                onClick={() => togglePick(id)}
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
        {result ? STYLE_LABELS[result.style] : ''} 입니다!!
      </h1>
      <div className="mt-[40px] grid grid-cols-[repeat(3,91px)] justify-between gap-y-[23px]">
        {(result?.recommendationIds ?? []).map((id, index) => (
          <AICodiCard key={id} label={`추천 코디 ${index + 1}`} />
        ))}
      </div>
      <BottomAction>
        <Button onClick={finish}>시작하기</Button>
      </BottomAction>
    </main>
  );
}
