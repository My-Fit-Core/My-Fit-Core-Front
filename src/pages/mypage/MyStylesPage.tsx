import { useContext, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useHeader } from '@/components/layout/HeaderContext';
import Button from '@/components/common/Button';
import StyleTag from '@/components/common/StyleTag';
import { PURSUIT_STYLES, type PursuitStyleId } from '@/constants/pursuitStyles';
import { getPursuitPreferences, savePursuitPreferences } from '@/mocks/pursuitPreferences';
import { apiRequest } from '@/apis/client';
import { getAesthetics, saveAesthetics, type Preference } from '@/apis/aesthetics';
import { auth, demoLogin } from '@/services/auth';
import { RefreshAccountProfileContext } from '@/routes/AccountProfileContext';

type Selection = { primaryStyle: string; secondaryStyles: string[] };
type EditorProps = {
  initial: Selection;
  entries: [string, string][];
  save: (selection: Selection) => Promise<void>;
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

  const [editor, setEditor] = useState<EditorProps>();
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const refresh = useContext(RefreshAccountProfileContext);
  useEffect(() => {
    if (!auth) return;
    const client = auth;
    const controller = new AbortController();
    const { signal } = controller;
    async function load() {
      const session = await client.getSession();
      const userId = session.data.session?.user.id;
      if (!userId) throw Error('다시 로그인해 주세요.');
      const [catalog, account] = await Promise.all([
        getAesthetics(signal),
        apiRequest<{ id: string; preferences: Preference[] }>('/me', { userId, signal }),
      ]);
      signal.throwIfAborted();
      if (account.id !== userId) throw Error('계정이 변경되었습니다.');
      const initial: Selection = { primaryStyle: '', secondaryStyles: [] };
      for (const preference of account.preferences) {
        const style = catalog.find((item) => item.id === preference.aesthetic_id);
        if (!style) throw Error('저장된 추구미를 카탈로그에서 찾을 수 없어요.');
        if (preference.role === 'main') initial.primaryStyle = style.code;
        else initial.secondaryStyles.push(style.code);
      }
      if (!catalog.length) throw Error('선택할 수 있는 추구미가 없어요.');
      setEditor({
        initial,
        entries: catalog.map((item) => [item.code, item.display_name]),
        async save(draft) {
          await saveAesthetics(
            catalog,
            [draft.primaryStyle, ...draft.secondaryStyles],
            userId,
            signal,
          );
          signal.throwIfAborted();
          refresh();
        },
      });
    }
    load().catch((err) => {
      if (!signal.aborted)
        setError(err instanceof Error ? err.message : '추구미를 불러오지 못했어요.');
    });
    return () => controller.abort();
  }, [attempt, refresh]);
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
  if (error)
    return (
      <div role="alert">
        {error}{' '}
        <button
          onClick={() => {
            setError('');
            setAttempt((n) => n + 1);
          }}
        >
          다시 시도
        </button>
      </div>
    );
  return editor ? <StylesEditor {...editor} /> : <p role="status">추구미를 불러오는 중이에요.</p>;
}

function StylesEditor({ initial: savedPreferences, entries, save }: EditorProps) {
  const navigate = useNavigate();
  const [draft, setDraft] = useState(savedPreferences);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const submitting = useRef(false);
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
    submitting.current = true;
    setSaving(true);
    setError('');
    try {
      await save(draft);
      navigate('/mypage');
    } catch (err) {
      setError(err instanceof Error ? err.message : '추구미를 저장하지 못했어요.');
    } finally {
      submitting.current = false;
      setSaving(false);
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
