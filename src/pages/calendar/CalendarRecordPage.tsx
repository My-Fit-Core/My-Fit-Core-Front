import { useContext, useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import DayNavigator from '@/components/calendar/DayNavigator';
import Rating from '@/components/calendar/Rating';
import Button from '@/components/common/Button';
import Icon from '@/components/common/Icon';
import TextField from '@/components/common/TextField';
import WeatherChip from '@/components/common/WeatherChip';
import { PURSUIT_STYLES, type PursuitStyleId } from '@/constants/pursuitStyles';
import { WEATHER_TAGS, type WeatherTagId } from '@/constants/weatherTags';
import { useFocusTrap } from '@/hooks/useFocusTrap';
import { MyProfileContext } from '@/hooks/useMyProfile';
import { createIdempotencyKey } from '@/apis/client';
import { createMediaUploadTask } from '@/apis/upload';
import { getRecord, newRecordNeedsPhoto, recordErrorMessage, saveRecord } from '@/mocks/calendar';
import { getOutfitGarments, zonedToday } from '@/mocks/home';
import type { CalendarRecord, RecordCreation, RecordPhoto } from '@/types/calendar';
import type { CodiRecommendation } from '@/types/home';
import { parseDateKey } from '@/utils/calendarDate';
import { prepareClosetPhoto } from '@/utils/closetPhoto';
import { createCollageImage } from '@/utils/collageImage';

/* 저장 완료 화면이 떠 있는 시간 */
const DONE_DELAY_MS = 3000;

type Step = 'edit' | 'confirm-post' | 'done';

/** 홈 "오늘입기"에서 넘어올 때 함께 오는 코디 (사진을 미리 채운다) */
type WearTodayState = { wearToday?: CodiRecommendation } | null;

/**
 * 캘린더 기록 추가·수정 (Issue #44, Figma 654:4023 · 게시 확인 654:4107)
 * 저장 → "포스트에도 게시할까요?" 네(소셜 업로드) / 아니오(저장 완료 화면 → 3초 후 또는 탭 → 일 상세)
 * 주소에 ?id=기록ID가 있으면 그 기록 수정, 없으면 같은 날에 새 기록 추가 (Issue #66, 홈 "오늘입기"도 새 기록)
 * ?id=의 기록이 없거나 다른 날짜 것이면 안내만 보여 주고 저장하지 않는다 (새 기록이 생기지 않게, PR #78 리뷰)
 * ?id=처럼 값이 비어 있어도 수정 주소로 본다. 새 기록은 id가 아예 없을 때만 (PR #78 2차 리뷰)
 * 로그인 상태(서버)의 새 기록 (Issue #116):
 * - 캘린더 "추가": 사진만 있는 기록. 서버가 사진 없는 기록과 미래 날짜를 받지 않는다
 * - 홈 "오늘입기": 추천 코디 기록. 코디 콜라주를 사진 파일로 만들어 채우고, 직접 고른 사진으로 바꿀 수 있다
 */
export default function CalendarRecordPage() {
  const { date = '' } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const current = parseDateKey(date);
  const fromHome = (location.state as WearTodayState)?.wearToday;
  const hasRecordId = searchParams.has('id');
  const recordId = searchParams.get('id') ?? '';
  const account = useContext(MyProfileContext)?.account;
  const userId = account?.id;
  /* 서버 추천 코디로 만드는 새 기록 (데모 예시 코디는 세트 ID가 없다) */
  const wornCodi =
    !hasRecordId && fromHome?.setId && fromHome.targetDate === date ? fromHome : undefined;
  const wornSetId = wornCodi?.setId;
  const wornOutfitId = wornCodi?.id;
  /* 콜라주에 쓸 옷. 문자열로 들고 있어서 다시 그려도 값이 바뀌지 않는다 */
  const collageIds = wornCodi?.garments?.map(({ id }) => id).join(',') ?? '';

  /* 새 기록이면 불러올 것이 없다 */
  const [loaded, setLoaded] = useState(!recordId);
  /* 고치는 기록: 폼에 채운 그 응답. 저장할 때 바뀐 값·버전 비교의 기준이 된다 (PR #111 리뷰) */
  const [editing, setEditing] = useState<CalendarRecord | null>(null);
  /* 주소의 ID로 이 날짜의 기록을 찾지 못함 */
  const [missing, setMissing] = useState(false);
  /* 날씨 칩 하나·별점 1~5. 안 고르면 null (Issue #97) */
  const [weather, setWeather] = useState<WeatherTagId | null>(null);
  const [rating, setRating] = useState<number | null>(null);
  const [style, setStyle] = useState<PursuitStyleId | null>(null);
  const [memo, setMemo] = useState('');
  const [imageUrl, setImageUrl] = useState<string | undefined>(fromHome?.imageUrl);
  /* 미리보기를 못 불러온 사진 주소 (만료·깨짐 → 회색 칸, PR #111 리뷰) */
  const [brokenImageUrl, setBrokenImageUrl] = useState<string>();
  /* 새로 고른 사진 파일과 업로드 작업. 저장이 실패해 다시 누르면 같은 작업으로 이어서 올린다 */
  const [photo, setPhoto] = useState<RecordPhoto | null>(null);
  /* 사진을 준비하는 중 (콜라주 만들기·아이폰 HEIC 변환). 끝날 때까지 저장을 잠근다 */
  const [preparing, setPreparing] = useState(collageIds !== '');
  /* 사진을 직접 골랐으면 늦게 끝난 콜라주가 덮지 않게 한다 */
  const pickCount = useRef(0);
  /* 사진만 있는 새 기록 요청. 실패 후 다시 저장해도 두 건이 생기지 않게 이어 쓴다 */
  const creation = useRef<RecordCreation | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [step, setStep] = useState<Step>('edit');
  const [saved, setSaved] = useState<CalendarRecord | null>(null);
  const [saving, setSaving] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const confirmRef = useRef<HTMLDivElement>(null);

  /* 게시 확인창이 열려 있는 동안 Tab이 창 안에서만 돈다 (PR #45 리뷰) */
  useFocusTrap(confirmRef, step === 'confirm-post');

  /* 수정이면 기존 기록을 채운다. 다른 날짜의 기록 ID면 쓰지 않는다 */
  useEffect(() => {
    if (!current || loaded || loadFailed || !recordId) return;
    let active = true;
    getRecord(recordId)
      .then((record) => {
        if (!active) return;
        if (record && record.date === date) {
          setEditing(record);
          setWeather(record.weather);
          setRating(record.rating);
          setStyle(record.style);
          setMemo(record.memo);
          setImageUrl((prev) => prev ?? record.imageUrl);
        } else {
          setMissing(true);
        }
        setLoaded(true);
      })
      .catch(() => {
        if (active) setLoadFailed(true);
      });
    return () => {
      active = false;
    };
  }, [current, date, loaded, loadFailed, recordId]);

  /* 오늘입기: 추천 코디의 콜라주를 사진 파일로 만들어 미리 채운다 (Issue #116) */
  useEffect(() => {
    if (!collageIds || !userId) return;
    const controller = new AbortController();
    const { signal } = controller;
    getOutfitGarments(collageIds.split(','), userId, signal)
      .then((garments) => createCollageImage(garments, signal))
      .then((file) => {
        if (signal.aborted || pickCount.current > 0) return;
        setImageUrl(URL.createObjectURL(file));
        setPhoto({ file, task: createMediaUploadTask(), isCollage: true });
        setPreparing(false);
      })
      .catch(() => {
        if (signal.aborted || pickCount.current > 0) return;
        setPreparing(false);
        setSaveError('코디 사진을 만들지 못했어요. 사진 없이도 저장돼요');
      });
    return () => controller.abort();
  }, [collageIds, userId]);

  /* 일 상세로 돌아갈 때 방금 저장한 기록이 보이게 */
  const dayPath = saved ? `/calendar/${date}?id=${saved.id}` : `/calendar/${date}`;

  /* 저장 완료 화면: 3초 뒤 일 상세로 */
  useEffect(() => {
    if (step !== 'done') return;
    const timer = setTimeout(() => navigate(dayPath, { replace: true }), DONE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [step, dayPath, navigate]);

  if (!current) {
    return (
      <main className="mt-[53px] flex flex-col items-center gap-4 text-center">
        <p className="text-body1-ko text-black">날짜를 찾을 수 없어요</p>
        <Link to="/calendar" className="text-caption-ko text-black underline">
          캘린더로 돌아가기
        </Link>
      </main>
    );
  }

  if (missing || (hasRecordId && !recordId)) {
    return (
      <main className="mt-[53px] flex flex-col items-center gap-4 text-center">
        <p className="text-body1-ko text-black">기록을 찾을 수 없어요</p>
        <Link to={`/calendar/${date}`} replace className="text-caption-ko text-black underline">
          이 날짜로 돌아가기
        </Link>
      </main>
    );
  }

  /* 서버는 미래 날짜의 기록을 받지 않는다 (사용자 시간대 기준). 다 적은 뒤에 실패하지 않게 먼저 알린다 */
  if (newRecordNeedsPhoto && !hasRecordId && !wornCodi && date > zonedToday(account?.timezone)) {
    return (
      <main className="mt-[53px] flex flex-col items-center gap-4 text-center">
        <p className="text-body1-ko text-black">그날이 되면 기록할 수 있어요</p>
        <Link to={`/calendar/${date}`} replace className="text-caption-ko text-black underline">
          이 날짜로 돌아가기
        </Link>
      </main>
    );
  }

  if (loadFailed) {
    return (
      <main className="mt-[53px] flex flex-col items-center gap-4 text-center">
        <p className="text-body1-ko text-black">기록을 불러오지 못했어요</p>
        <button
          type="button"
          onClick={() => setLoadFailed(false)}
          className="flex h-11 items-center text-caption-ko text-black underline"
        >
          다시 불러오기
        </button>
      </main>
    );
  }

  async function selectPhoto(event: ChangeEvent<HTMLInputElement>) {
    const picked = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!picked) return;
    pickCount.current += 1;
    const pick = pickCount.current;
    setPreparing(true);
    setSaveError('');
    try {
      /* 아이폰 HEIC 사진은 서버가 못 받아서 JPEG로 바꾼다 (옷장 등록·게시물 올리기와 같게) */
      const file = await prepareClosetPhoto(picked);
      if (pick !== pickCount.current) return;
      /* 화면에는 바로 보여 주고, 서버에는 저장할 때 올린다. 다른 사진을 고르면 새 업로드 작업 */
      setImageUrl(URL.createObjectURL(file));
      setPhoto({ file, task: createMediaUploadTask() });
    } catch (error) {
      if (pick === pickCount.current) setSaveError(recordErrorMessage(error, '저장'));
    }
    if (pick === pickCount.current) setPreparing(false);
  }

  /* 누르는 즉시 잠가서 연속 저장을 막고, 실패하면 다시 누를 수 있게 푼다 (PR #45 리뷰) */
  async function handleSave() {
    if (saving || preparing || missing || (hasRecordId && !editing)) return;
    if (newRecordNeedsPhoto && !editing && !wornCodi && !photo) {
      setSaveError('사진을 등록해 주세요');
      return;
    }
    setSaving(true);
    setSaveError('');
    const wear =
      wornSetId && wornOutfitId && userId
        ? { setId: wornSetId, outfitId: wornOutfitId, userId }
        : undefined;
    try {
      const record = await saveRecord({
        id: editing?.id,
        source: editing?.source,
        date,
        imageUrl,
        weather,
        rating,
        style,
        memo: memo.trim(),
        ...(photo && { photo }),
        ...(!editing && wear && { wear }),
        ...(!editing && { creation: (creation.current ??= { key: createIdempotencyKey() }) }),
      });
      setSaved(record);
      /* 새 기록이거나 사진을 바꿨을 때만 게시할지 묻는다 (Issue #116) */
      setStep(!editing || photo ? 'confirm-post' : 'done');
    } catch (error) {
      setSaveError(recordErrorMessage(error, '저장'));
    } finally {
      setSaving(false);
    }
  }

  /* "네": 사진과 함께 기록의 추구미·날씨(Issue #117)와 입은 옷(Issue #164)을 올리기 화면에 미리 채운다 */
  function goToPost(record: CalendarRecord) {
    const itemIds = record.source
      ? record.source.item_snapshot
          .filter(({ unavailable }) => !unavailable)
          .map(({ garment_id: id }) => id)
      : /* 데모 모드의 오늘입기 */
        fromHome?.items.map(({ id }) => id);
    navigate('/feed/new', {
      replace: true,
      state: { photoUrl: record.imageUrl, style: record.style, weather: record.weather, itemIds },
    });
  }

  function goBackToDay() {
    navigate(dayPath, { replace: true });
  }

  return (
    /*
     * 헤더(100)와 NavBar 자리(90)를 뺀 높이를 채우고, 항목들은 남은 공간에 고르게 띄운다
     * 최소 간격 28·위아래 32: 추구미 줄이 늘어서 56·48에서 줄였다. 사진을 고른 기록(미리보기 72)도 812 안에 들어간다 (Issue #97)
     */
    <main className="flex min-h-[calc(100dvh-190px)] flex-col">
      {/* 날짜 + 오른쪽 저장 버튼 (Figma 653·654: 같은 줄) */}
      <div className="relative mt-[53px] flex items-center justify-center">
        <DayNavigator day={current.getDate()} />
        <div className="absolute right-0">
          <Button
            size="short"
            onClick={handleSave}
            disabled={!loaded || preparing || saving || step !== 'edit'}
          >
            저장
          </Button>
        </div>
        {/* 저장 실패: 날짜 줄 바로 아래에 겹쳐 띄워 아래 항목이 밀리지 않게 (Issue #99) */}
        {saveError && (
          <p
            role="alert"
            className="absolute inset-x-0 top-full mt-[8px] text-center text-caption-ko break-keep text-black"
          >
            {saveError}
          </p>
        )}
      </div>

      {/* 기존 기록을 다 불러올 때까지 입력을 잠가서, 먼저 쓴 글이 조회 결과로 덮이지 않게 한다 (PR #45 리뷰) */}
      <fieldset
        disabled={!loaded}
        aria-busy={!loaded}
        className="flex min-w-0 flex-1 flex-col justify-evenly gap-[28px] py-[32px]"
      >
        <div className="flex flex-col gap-[12px]">
          <p id="record-weather-label" className="text-body1-ko text-black">
            날씨는 어땠나요?
          </p>
          {/* 칩 하나 고르기 (피드 올리기와 같은 7개·같은 줄 모양). 고른 칩을 다시 누르면 풀린다 (Issue #97) */}
          <div
            role="group"
            aria-labelledby="record-weather-label"
            className="flex justify-between gap-[2px] overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {(Object.keys(WEATHER_TAGS) as WeatherTagId[]).map((id) => (
              <WeatherChip
                key={id}
                type="pill"
                state={weather === id ? 'selected' : 'default'}
                onClick={() => setWeather((prev) => (prev === id ? null : id))}
              >
                {WEATHER_TAGS[id]}
              </WeatherChip>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-[12px]">
          <p id="record-style-label" className="text-body1-ko text-black">
            어떤 추구미의 코디였나요?
          </p>
          {/*
           * 추구미 하나 고르기: 바로 위 날씨 줄과 같은 칩 (질문과 글씨 크기가 같아 글자+글로우에서 바꿈, 사용자 결정 12-14).
           * 한 줄, 옆으로 밀어서 보기. 다시 누르면 풀린다 (Issue #97·#99)
           */}
          <div
            role="group"
            aria-labelledby="record-style-label"
            className="flex gap-[8px] overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {(Object.keys(PURSUIT_STYLES) as PursuitStyleId[]).map((id) => (
              <WeatherChip
                key={id}
                type="pill"
                state={style === id ? 'selected' : 'default'}
                onClick={() => setStyle((prev) => (prev === id ? null : id))}
              >
                {PURSUIT_STYLES[id]}
              </WeatherChip>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-[16px]">
          <p className="text-body1-ko text-black">오늘의 코디에 별점을 준다면?</p>
          {/* 고른 별을 다시 누르면 별점 없음으로 (Issue #97) */}
          <Rating
            value={rating ?? 0}
            onChange={(score) => setRating((prev) => (prev === score ? null : score))}
            label="오늘의 코디 별점"
          />
        </div>

        <div className="flex flex-col gap-[12px]">
          <label htmlFor="record-memo" className="text-body1-ko text-black">
            추가로 기록하고 싶은 내용이 있나요?
          </label>
          <TextField id="record-memo" value={memo} onChange={(e) => setMemo(e.target.value)} />
        </div>

        <input ref={picker} type="file" accept="image/*" hidden onChange={selectPhoto} />
        <button
          type="button"
          onClick={() => picker.current?.click()}
          className="flex flex-col items-center gap-[8px] self-center text-body1-ko text-black"
        >
          {imageUrl || preparing ? '사진 변경하기' : '사진 등록하기'}
          {preparing ? (
            <span
              role="status"
              aria-label="사진을 준비하고 있어요"
              className="h-[72px] w-[59px] animate-pulse bg-gray/20"
            />
          ) : imageUrl && imageUrl === brokenImageUrl ? (
            /* 사진 주소가 만료·깨짐: 회색 칸 (일 상세와 같게, PR #111 리뷰) */
            <span
              role="img"
              aria-label="불러오지 못한 착장 사진"
              className="h-[72px] w-[59px] bg-gray/20"
            />
          ) : imageUrl ? (
            <img
              src={imageUrl}
              alt="등록한 착장 사진"
              onError={() => setBrokenImageUrl(imageUrl)}
              className="h-[72px] w-[59px] object-cover"
            />
          ) : (
            <Icon name="gallery-multiple" />
          )}
        </button>
      </fieldset>

      {/* ⑤ 포스트 게시 확인 */}
      {step === 'confirm-post' && saved && (
        <div
          ref={confirmRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby="post-confirm-title"
          className="fixed inset-0 z-20 flex flex-col items-center justify-center gap-[32px] bg-white/60 px-5 backdrop-blur-[6px]"
        >
          <div className="flex h-[67px] w-[303px] max-w-full items-center justify-center rounded-codi border border-gray bg-white">
            <p id="post-confirm-title" className="text-body1-ko text-black">
              포스트에도 게시할까요?
            </p>
          </div>
          {/* 두 버튼 사이 72 (Figma 654:4107) */}
          <div className="flex w-[303px] max-w-full justify-center gap-x-[72px]">
            <Button size="short" onClick={() => goToPost(saved)}>
              네
            </Button>
            <Button size="short" variant="secondary" onClick={() => setStep('done')}>
              아니오
            </Button>
          </div>
        </div>
      )}

      {/* 저장 완료 (Figma에 없음, 글자만 + 짙은 회색 반투명 블러) */}
      {step === 'done' && (
        <button
          type="button"
          onClick={goBackToDay}
          aria-label="저장 완료, 눌러서 돌아가기"
          className="fixed inset-0 z-20 flex flex-col items-center justify-center gap-[8px] bg-gray/70 backdrop-blur-[6px]"
        >
          <span role="status" className="text-subheading1-ko text-black">
            오늘의 OOTD가 저장되었어요
          </span>
          <span className="text-caption-ko text-black">화면을 누르면 돌아가요</span>
        </button>
      )}
    </main>
  );
}
