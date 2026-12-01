import { type FormEvent, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Button from '@/components/common/Button';
import Icon from '@/components/common/Icon';
import TextField from '@/components/common/TextField';
import MyPageHeader from '@/components/mypage/MyPageHeader';
import { getProfile, saveSocialLinks } from '@/mocks/profile';
import { getHttpUrl } from '@/utils/socialLinks';

const platforms = [
  { label: '인스타그램', initialRows: 1 },
  { label: '블로그', initialRows: 2 },
  { label: '유튜브', initialRows: 1 },
] as const;

function getDraft() {
  const saved = getProfile().socialLinks;
  return platforms.map(({ label, initialRows }) => {
    const urls = saved.filter((link) => link.label === label).map((link) => link.url);
    return [...urls, ...Array<string>(Math.max(0, initialRows - urls.length)).fill('')];
  });
}

function invalidUrl(value: string) {
  const url = value.trim();
  return url !== '' && !getHttpUrl(url);
}

export default function SocialLinksPage() {
  const navigate = useNavigate();
  const [draft, setDraft] = useState(getDraft);
  const [submitted, setSubmitted] = useState(false);

  function updateRows(platformIndex: number, update: (urls: string[]) => string[]) {
    setDraft((previous) =>
      previous.map((urls, index) => (index === platformIndex ? update(urls) : urls)),
    );
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitted(true);
    if (draft.some((urls) => urls.some(invalidUrl))) return;

    saveSocialLinks(
      platforms.flatMap(({ label }, index) =>
        draft[index]
          .map((url) => url.trim())
          .filter(Boolean)
          .map((url) => ({ label, url })),
      ),
    );
    navigate('/mypage/profile', { replace: true });
  }

  return (
    <div className="min-h-dvh bg-white">
      <MyPageHeader
        title="SNS 링크 관리"
        onBack={() => navigate('/mypage/profile', { replace: true })}
      />
      <main className="mx-5 pt-[22px] pb-[max(32px,env(safe-area-inset-bottom,0px))]">
        <form noValidate onSubmit={save}>
          <div className="space-y-[25px]">
            {platforms.map(({ label }, platformIndex) => (
              <fieldset
                key={label}
                className={label === '인스타그램' ? 'min-w-0 pb-[9px]' : 'min-w-0'}
              >
                <legend className="mb-[10px] text-body2-ko">{label}</legend>
                <div className="space-y-[10px]">
                  {draft[platformIndex].map((url, rowIndex) => {
                    const id = `sns-${platformIndex}-${rowIndex}`;
                    const invalid = submitted && invalidUrl(url);
                    return (
                      <div key={id}>
                        <label htmlFor={id} className="sr-only">
                          {label} URL {rowIndex + 1}
                        </label>
                        <TextField
                          id={id}
                          type="url"
                          value={url}
                          onChange={(event) => {
                            const value = event.target.value;
                            updateRows(platformIndex, (urls) =>
                              urls.map((entry, index) => (index === rowIndex ? value : entry)),
                            );
                          }}
                          aria-invalid={invalid || undefined}
                          aria-describedby={invalid ? `${id}-error` : undefined}
                        />
                        {invalid && (
                          <p
                            id={`${id}-error`}
                            role="alert"
                            className="mt-2 text-caption-ko font-medium text-[#b91c1c]"
                          >
                            http 또는 https로 시작하는 올바른 주소를 입력해 주세요.
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
                {label === '블로그' && (
                  <button
                    type="button"
                    aria-label="블로그 링크 추가"
                    className="mt-[10px] ml-auto flex size-11 items-center justify-center"
                    onClick={() => updateRows(platformIndex, (urls) => [...urls, ''])}
                  >
                    <Icon name="add" />
                  </button>
                )}
              </fieldset>
            ))}
          </div>
          <Button type="submit" state="selected" aria-pressed={undefined} className="mt-[86px]">
            저장하기
          </Button>
        </form>
      </main>
    </div>
  );
}
