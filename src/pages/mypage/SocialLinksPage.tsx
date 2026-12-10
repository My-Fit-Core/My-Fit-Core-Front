import { type FormEvent, useState } from 'react';
import Button from '@/components/common/Button';
import Icon from '@/components/common/Icon';
import TextField from '@/components/common/TextField';
import { useProfileSave } from '@/hooks/useProfileSave';
import { useMyProfile } from '@/hooks/useMyProfile';
import { socialServices, type SocialLinks, type SocialService } from '@/apis/profile';
import { saveSocialLinks, type Profile } from '@/mocks/profile';
import { validSocialUrl } from '@/utils/socialLinks';

const platforms = Object.keys(socialServices) as SocialService[];

function getDraft(saved: Profile['socialLinks'], demo: boolean) {
  return platforms.map((service) => {
    const urls = saved
      .filter((link) => link.label === socialServices[service])
      .map((link) => link.url);
    const count = demo && service === 'blog' ? 2 : 1;
    return [...urls, ...Array<string>(Math.max(0, count - urls.length)).fill('')];
  });
}

export default function SocialLinksPage() {
  const { profile, live } = useMyProfile();
  const { saving, error, submit } = useProfileSave('SNS 링크 관리');
  const [original] = useState(() => getDraft(profile.socialLinks, !live));
  const [draft, setDraft] = useState(original);
  const trimmedDraft = draft.map((urls) => urls.map((url) => url.trim()));
  const tooManyBlogs = Boolean(
    live && trimmedDraft[platforms.indexOf('blog')].filter(Boolean).length > 1,
  );
  const [submitted, setSubmitted] = useState(false);

  function updateRows(platformIndex: number, update: (urls: string[]) => string[]) {
    setDraft((previous) =>
      previous.map((urls, index) => (index === platformIndex ? update(urls) : urls)),
    );
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitted(true);
    if (
      tooManyBlogs ||
      trimmedDraft.some((urls, i) => urls.some((value) => !validSocialUrl(platforms[i], value)))
    )
      return;
    void submit(async () => {
      if (!live) {
        saveSocialLinks(
          platforms.flatMap((service, i) =>
            trimmedDraft[i].filter(Boolean).map((url) => ({ label: socialServices[service], url })),
          ),
        );
        return;
      }
      const changes: Partial<SocialLinks> = {};
      platforms.forEach((service, i) => {
        const value = trimmedDraft[i].find(Boolean) ?? null;
        if (value !== (original[i].find(Boolean) ?? null)) changes[service] = value;
      });
      if (Object.keys(changes).length) await live.save({ sns_links: changes });
    });
  }

  return (
    <main className="min-w-0 pt-[22px] pb-[max(32px,env(safe-area-inset-bottom,0px))]">
      <form noValidate onSubmit={save}>
        <div className="space-y-[25px]">
          {platforms.map((service, platformIndex) => {
            const label = socialServices[service];
            return (
              <fieldset
                key={label}
                disabled={saving}
                className={label === '인스타그램' ? 'min-w-0 pb-[9px]' : 'min-w-0'}
              >
                <legend className="mb-[10px] text-body2-ko text-black">{label}</legend>
                <div className="space-y-[10px]">
                  {draft[platformIndex].map((url, rowIndex) => {
                    const id = `sns-${platformIndex}-${rowIndex}`;
                    const invalid =
                      submitted && !validSocialUrl(service, trimmedDraft[platformIndex][rowIndex]);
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
                            해당 서비스의 HTTPS 주소를 300자 이내로 입력해 주세요.
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
                {!live && service === 'blog' && (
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
            );
          })}
        </div>
        {submitted && tooManyBlogs && (
          <p role="alert" className="mt-2 text-caption-ko font-medium text-error">
            블로그 주소는 한 개만 저장할 수 있어요.
          </p>
        )}
        {error && (
          <p role="alert" className="mt-2 text-caption-ko font-medium text-error">
            {error}
          </p>
        )}
        <Button
          disabled={saving}
          type="submit"
          state="selected"
          aria-pressed={undefined}
          className="mt-[86px]"
        >
          저장하기
        </Button>
      </form>
    </main>
  );
}
