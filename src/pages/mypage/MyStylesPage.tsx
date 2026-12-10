import { useContext, useLayoutEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useHeader } from '@/components/layout/HeaderContext';
import Button from '@/components/common/Button';
import StyleTag from '@/components/common/StyleTag';
import { PURSUIT_STYLES, type PursuitStyleId } from '@/constants/pursuitStyles';
import { getPursuitPreferences, savePursuitPreferences } from '@/mocks/pursuitPreferences';
import { saveAesthetics } from '@/apis/aesthetics';
import { useAesthetics } from '@/hooks/useAesthetics';
import { demoLogin } from '@/services/auth';
import { RefreshAccountProfileContext } from '@/routes/AccountProfileContext';

type Selection = { primaryStyle: string; secondaryStyles: string[] };
type EditorProps = {
  initial: Selection;
  entries: [string, string][];
  save: (selection: Selection, signal: AbortSignal) => Promise<void>;
  accountSignal?: AbortSignal;
};

const styleEntries = Object.entries(PURSUIT_STYLES) as [PursuitStyleId, string][];

function arePreferencesEqual(first: Selection, second: Selection): boolean {
  return (
    first.primaryStyle === second.primaryStyle &&
    first.secondaryStyles.length === second.secondaryStyles.length &&
    first.secondaryStyles.every((style) => second.secondaryStyles.includes(style))
  );
}

export default function MyStylesPage() {
  useHeader({ type: 'title', title: '내 추구미 관리', backTo: '/mypage' });

  const { live, items, main, secondary, error, retry, hasUnmappedPreferences } = useAesthetics();
  const refresh = useContext(RefreshAccountProfileContext);
  if (demoLogin)
    return (
      <StylesEditor
        initial={getPursuitPreferences()}
        entries={styleEntries}
        save={async (draft) => {
          const primary = styleEntries.find(([code]) => code === draft.primaryStyle);
          if (primary)
            savePursuitPreferences({
              primaryStyle: primary[0],
              secondaryStyles: styleEntries
                .filter(([code]) => draft.secondaryStyles.includes(code))
                .map(([code]) => code),
            });
        }}
      />
    );
  // A replace request would remove saved preferences that this editor cannot show.
  if (error || hasUnmappedPreferences)
    return (
      <div role="alert">
        {error ?? '저장된 추구미 중 일부를 목록에서 찾을 수 없어요. 다시 조회해 주세요.'}{' '}
        <button type="button" onClick={hasUnmappedPreferences ? refresh : retry}>
          다시 시도
        </button>
      </div>
    );
  if (!items || !live) return <p role="status">추구미를 불러오는 중이에요.</p>;
  if (!items.length) return <p role="status">선택할 수 있는 추구미가 없어요.</p>;
  return (
    <StylesEditor
      initial={{
        primaryStyle: main?.code ?? '',
        secondaryStyles: secondary.map(({ code }) => code),
      }}
      entries={items.map(({ code, display_name }) => [code, display_name])}
      accountSignal={live.signal}
      save={async (draft, signal) => {
        const { preferences } = await saveAesthetics(
          items,
          [draft.primaryStyle, ...draft.secondaryStyles],
          live.account.id,
          signal,
        );
        signal.throwIfAborted();
        live.updatePreferences(preferences);
      }}
    />
  );
}

function StylesEditor({ initial: savedPreferences, entries, save, accountSignal }: EditorProps) {
  const navigate = useNavigate();
  const [draft, setDraft] = useState(savedPreferences);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const submitting = useRef<AbortController | null>(null);
  useLayoutEffect(() => () => submitting.current?.abort(), []);
  const hasChanges = !arePreferencesEqual(savedPreferences, draft);

  function handlePrimarySelect(style: string) {
    setDraft((current) => ({
      primaryStyle: style,
      secondaryStyles: current.secondaryStyles.filter((selected) => selected !== style),
    }));
  }

  function handleSecondarySelect(style: string) {
    setDraft((current) => {
      if (style === current.primaryStyle) return current;
      if (current.secondaryStyles.includes(style)) {
        return {
          ...current,
          secondaryStyles: current.secondaryStyles.filter((selected) => selected !== style),
        };
      }
      if (current.secondaryStyles.length >= 2) return current;
      return { ...current, secondaryStyles: [...current.secondaryStyles, style] };
    });
  }

  async function handleSave() {
    if (
      submitting.current ||
      !hasChanges ||
      !draft.primaryStyle ||
      draft.secondaryStyles.length > 2 ||
      draft.secondaryStyles.includes(draft.primaryStyle) ||
      new Set(draft.secondaryStyles).size !== draft.secondaryStyles.length
    ) {
      return;
    }
    const controller = new AbortController();
    submitting.current = controller;
    const signal = accountSignal
      ? AbortSignal.any([accountSignal, controller.signal])
      : controller.signal;
    setSaving(true);
    setError('');
    try {
      await save(draft, signal);
      signal.throwIfAborted();
      navigate('/mypage');
    } catch (err) {
      if (!signal.aborted)
        setError(err instanceof Error ? err.message : '추구미를 저장하지 못했어요.');
    } finally {
      submitting.current = null;
      if (!signal.aborted) setSaving(false);
    }
  }

  return (
    <div className="flex min-h-[calc(100dvh-100px)] min-w-0 flex-col">
      <main className="min-w-0 flex-1 pt-[30px]">
        <section aria-labelledby="primary-style-title" className="min-h-[202px] pt-[13px]">
          <h2 id="primary-style-title" className="text-body1-ko font-bold text-black">
            대표 추구미
          </h2>
          <p className="text-body2-ko mt-[10px] break-keep text-black">
            가장 좋아하는 스타일을 1개 선택하세요
          </p>
          <div className="mt-[10px] flex flex-wrap gap-2" aria-label="대표 추구미 선택">
            {entries.map(([style, label]) => (
              <StyleTag
                key={style}
                type="pill"
                state={draft.primaryStyle === style ? 'selected' : 'default'}
                disabled={saving}
                onClick={() => handlePrimarySelect(style)}
              >
                {label}
              </StyleTag>
            ))}
          </div>
        </section>
        <section aria-labelledby="secondary-style-title">
          <h2 id="secondary-style-title" className="text-body1-ko font-bold text-black">
            보조 추구미
          </h2>
          <p className="text-body2-ko mt-[10px] break-keep text-black">
            추가로 좋아하는 스타일을 최대 2개 선택하세요
          </p>
          <div className="mt-[10px] flex flex-wrap gap-2" aria-label="보조 추구미 선택">
            {entries.map(([style, label]) => {
              const isSelected = draft.secondaryStyles.includes(style);
              const isDisabled =
                style === draft.primaryStyle || (draft.secondaryStyles.length >= 2 && !isSelected);
              return (
                <StyleTag
                  key={style}
                  type="pill"
                  state={isSelected ? 'selected' : 'default'}
                  disabled={saving || isDisabled}
                  onClick={() => handleSecondarySelect(style)}
                >
                  {label}
                </StyleTag>
              );
            })}
          </div>
        </section>
      </main>
      <div className="mb-8 mt-8 shrink-0 pb-[env(safe-area-inset-bottom,0px)]">
        {error && <p role="alert">{error}</p>}
        <Button
          variant="primary"
          size="long"
          state={hasChanges ? 'selected' : 'default'}
          disabled={!hasChanges || !draft.primaryStyle || saving}
          aria-pressed={undefined}
          onClick={handleSave}
        >
          저장하기
        </Button>
      </div>
    </div>
  );
}
