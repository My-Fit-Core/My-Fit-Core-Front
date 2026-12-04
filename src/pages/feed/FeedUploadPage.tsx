import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import RegistrationSheet from '@/components/feed/RegistrationSheet';
import SavedOverlay from '@/components/feed/SavedOverlay';
import Button from '@/components/common/Button';
import StyleTag from '@/components/common/StyleTag';
import WeatherChip from '@/components/common/WeatherChip';
import { PURSUIT_STYLES, type PursuitStyleId } from '@/constants/pursuitStyles';
import { WEATHER_TAGS, type WeatherTagId } from '@/constants/weatherTags';
import { createFeedPost, getMyClosetItems } from '@/mocks/feed';
import type { FeedItem } from '@/types/feed';

/* 저장 완료 화면이 떠 있는 시간 */
const DONE_DELAY_MS = 3000;

/* 추구미 태그 두 줄 (Figma 648:4551: Y2K · 미니멀 · 캐주얼 / 페미닌 · 빈티지 레이어드) */
const STYLE_ROWS: PursuitStyleId[][] = [
  ['y2k', 'minimal', 'casual'],
  ['feminine', 'vintage_layered'],
];

/** 피드의 등록 방법 창에서 고른 사진, 또는 캘린더 기록 저장 후 "네"로 넘어올 때 함께 오는 사진 */
type UploadState = { photoUrl?: string } | null;

type Step = 'compose' | 'items' | 'done';

/**
 * 게시물 올리기 (Issue #46, Figma 648:4524 · 648:4551 · 648:4660 · 648:4715)
 * 등록 방법 아래 창 → 사진 + 추구미 + 날씨 → 옷장에서 아이템 선택 → 완료
 * 캘린더에서 오면 사진이 채워진 상태로 시작 (추구미·날씨는 다시 고른다)
 */
export default function FeedUploadPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [photoUrl, setPhotoUrl] = useState<string | undefined>(
    (location.state as UploadState)?.photoUrl,
  );
  const [style, setStyle] = useState<PursuitStyleId | null>(null);
  const [weather, setWeather] = useState<WeatherTagId | null>(null);
  const [step, setStep] = useState<Step>('compose');
  const [closetItems, setClosetItems] = useState<FeedItem[] | null>(null);
  const [itemIds, setItemIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  /* 사진의 세로/가로 비율 (피드 칸 높이에 씀). 못 읽으면 undefined → 기본값 */
  const [imageRatio, setImageRatio] = useState<number | undefined>(undefined);

  /* 고른 사진의 실제 크기를 읽어 비율을 구한다 (PR #47 리뷰: 세로로 긴 사진이 잘리던 문제) */
  useEffect(() => {
    if (!photoUrl) return;
    let active = true;
    const image = new Image();
    image.onload = () => {
      if (active && image.naturalWidth > 0) {
        setImageRatio(image.naturalHeight / image.naturalWidth);
      }
    };
    /* 새로고침하면 고른 사진 주소가 사라진다 → 등록 방법 창부터 다시 */
    image.onerror = () => {
      if (!active) return;
      setImageRatio(undefined);
      setPhotoUrl(undefined);
    };
    image.src = photoUrl;
    return () => {
      active = false;
    };
  }, [photoUrl]);

  useEffect(() => {
    if (step !== 'items' || closetItems) return;
    let active = true;
    getMyClosetItems().then((data) => {
      if (active) setClosetItems(data);
    });
    return () => {
      active = false;
    };
  }, [step, closetItems]);

  /* 올리기 완료 화면: 3초 뒤 피드로 */
  useEffect(() => {
    if (step !== 'done') return;
    const timer = setTimeout(() => navigate('/feed', { replace: true }), DONE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [step, navigate]);

  /*
   * 아래 창을 닫으면: 앱 안에서 들어왔으면 이전 화면으로, 주소로 바로 들어왔으면 피드로
   * (React Router는 처음 연 화면의 key를 'default'로 둔다. 그때 -1은 앱 밖이라서, PR #47 리뷰)
   */
  if (!photoUrl) {
    const closeSheet = () =>
      location.key !== 'default' ? navigate(-1) : navigate('/feed', { replace: true });
    return (
      <main>
        <h1 className="sr-only">게시물 올리기</h1>
        <RegistrationSheet onSelect={setPhotoUrl} onClose={closeSheet} />
      </main>
    );
  }

  /* 옷이 0개면 올리지 않는다 (버튼과 여기 양쪽에서 막음, PR #47 리뷰) */
  async function handleComplete() {
    if (!photoUrl || !style || !weather || itemIds.length === 0 || saving) return;
    setSaving(true);
    try {
      await createFeedPost({ imageUrl: photoUrl, style, weather, itemIds, imageRatio });
      setStep('done');
    } finally {
      setSaving(false);
    }
  }

  if (step === 'items' || step === 'done') {
    return (
      <main className="flex flex-col">
        <h1 className="sr-only">옷장에서 아이템 선택하기</h1>
        {closetItems?.length === 0 && (
          <p className="mt-[80px] text-center text-body1-ko text-black">
            옷장에 등록한 옷이 없어요
          </p>
        )}
        <ul className="mt-[50px] grid grid-cols-2 gap-x-[15px] gap-y-[21px] px-[11px]">
          {(closetItems ?? []).map((item, i) => {
            const selected = itemIds.includes(item.id);
            return (
              <li key={item.id}>
                <button
                  type="button"
                  aria-pressed={selected}
                  aria-label={`옷장 아이템 ${i + 1}`}
                  onClick={() =>
                    setItemIds((ids) =>
                      selected ? ids.filter((id) => id !== item.id) : [...ids, item.id],
                    )
                  }
                  className={`h-[159px] w-full overflow-hidden rounded-codi ${
                    selected ? 'bg-gray/40 outline-2 outline-black' : 'bg-gray/20'
                  }`}
                >
                  {item.imageUrl && (
                    <img src={item.imageUrl} alt="" className="size-full object-cover" />
                  )}
                </button>
              </li>
            );
          })}
        </ul>
        <Button
          variant="secondary"
          className="sticky bottom-[110px] mt-[40px]"
          onClick={handleComplete}
          disabled={saving || itemIds.length === 0}
        >
          완료
        </Button>

        {step === 'done' && (
          <SavedOverlay
            message="게시물이 올라갔어요"
            onDismiss={() => navigate('/feed', { replace: true })}
          />
        )}
      </main>
    );
  }

  return (
    <main className="flex flex-col pb-[24px]">
      <h1 className="sr-only">게시물 올리기</h1>
      <div className="mt-[30px] h-[321px] overflow-hidden rounded-codi bg-gray/20">
        <img src={photoUrl} alt="선택된 사진" className="size-full object-cover" />
      </div>

      <p className="mt-[19px] text-caption-ko text-black">상세정보 입력:</p>

      <p id="upload-style-label" className="mt-[14px] text-body1-ko text-black">
        추구미 (택1)
      </p>
      <div
        role="radiogroup"
        aria-labelledby="upload-style-label"
        className="mt-[12px] flex flex-col gap-[12px]"
      >
        {STYLE_ROWS.map((row) => (
          <div key={row.join()} className="flex gap-[12px]">
            {row.map((id) => (
              <StyleTag
                key={id}
                type="pill"
                role="radio"
                aria-checked={style === id}
                state={style === id ? 'selected' : 'default'}
                onClick={() => setStyle(id)}
              >
                {PURSUIT_STYLES[id]}
              </StyleTag>
            ))}
          </div>
        ))}
      </div>

      <p id="upload-weather-label" className="mt-[28px] text-body1-ko text-black">
        날씨:
      </p>
      {/* 날씨는 한 줄 (좁은 화면에서는 옆으로 밀어서 보기) */}
      <div
        role="radiogroup"
        aria-labelledby="upload-weather-label"
        className="mt-[12px] flex justify-between gap-[2px] overflow-x-auto"
      >
        {(Object.keys(WEATHER_TAGS) as WeatherTagId[]).map((id) => (
          <WeatherChip
            key={id}
            type="pill"
            role="radio"
            aria-checked={weather === id}
            state={weather === id ? 'selected' : 'default'}
            onClick={() => setWeather(id)}
          >
            {WEATHER_TAGS[id]}
          </WeatherChip>
        ))}
      </div>

      <Button className="mt-[40px]" disabled={!style || !weather} onClick={() => setStep('items')}>
        옷장에서 아이템 선택하기
      </Button>
    </main>
  );
}
