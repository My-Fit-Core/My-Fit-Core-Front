# 옷장 사진 분석과 검수 인수인계

## 검수 화면에서 읽을 값

`/closet/review`에서 `useClosetRegistration().serverReview`를 읽는다. 분석이 끝나기 전에는 `null`이다. 타입은 `src/hooks/useGarmentAnalysis.ts`의 `ServerReview`다.

```ts
type ServerReview = {
  mode: 'server';
  userId: string;
  batchId: string;
  jobId: string;
  status: 'succeeded' | 'partial_failed';
};
```

`userId`는 현재 프로필 ID, `batchId`와 `jobId`는 응답에서 검증한 UUID다. 결과는 같은 계정·사진의 등록 Context에서만 유지한다. 사진 교체, 목록 복귀, 계정 변경, 새로고침 또는 등록 레이아웃 이탈 시 해당 세션이 끝난다. 분석 화면에서 사진 확인으로 돌아오면 같은 작업을 다시 조회할 수 있다. 프론트의 요청 취소 후에도 서버 작업은 계속될 수 있다.

작업 4는 `ClosetReviewPage.tsx`의 `ServerReviewBoundary`에 서버용 검수 폼을 연결하고 `garmentRegistration.ts`에 초안·확정 API를 추가한다. Context에 편집본을 보관하려면 `closetRegistration.ts`와 `ClosetRegistrationLayout.tsx`에 서버 초안 타입을 추가한다. 기존 `analysis.detectedItems`와 `analysis.draft`는 데모 전용이다.

```ts
// 검수 화면의 effect/loader에서 account와 화면 수명을 합친 signal을 전달한다.
function loadDrafts(review: ServerReview, signal: AbortSignal) {
  return apiRequest<{ items: { id: string; version: number }[] }>(
    `/garment-batches/${review.batchId}/drafts`,
    { userId: review.userId, signal },
  );
}
```

`partial_failed`도 같은 경로로 성공한 초안을 검수한다. 현재 `GET /analysis-jobs/{jobId}`에는 검출 개수가 없다. 일반 실패는 내부 코드를 `ANALYSIS_FAILED`로 가려서 응답한다. 작업 4는 실제 초안 목록이 빈 경우에 미검출 안내를 표시한다. 작업 3의 인증 화면은 검수 준비 상태까지만 표시한다.

## 호출과 복구

| 시점                    | 처리                                                                                                                                                                                                                          |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 사진 선택               | 공통 `checkPhoto`로 JPEG·PNG·WebP와 1~20,971,520바이트를 검사한다. 새 사진은 새 키와 새 배치를 사용한다.                                                                                                                      |
| 업로드                  | 배치 생성에 MIME과 실제 바이트 수를 보낸다. Storage에는 발급받은 method, headers, URL과 파일만 보낸다.                                                                                                                        |
| PUT 또는 완료 응답 유실 | 배치 상태를 조회한다. `awaiting_upload`면 같은 키의 완료 요청으로 객체를 확인한다. `409 UPLOAD_NOT_FOUND`이면 같은 배치의 새 주소를 발급한다. 이미 검증된 배치는 PUT을 건너뛴다.                                              |
| 주소 만료               | 같은 배치에서 한 번 재발급한다. 재발급 시 객체가 먼저 도착해 `409 INVALID_BATCH_STATE`를 받으면 다시 완료 여부를 확인한다.                                                                                                    |
| 분석                    | 생성 응답 202의 최상위 `id`를 보관한다. `queued`·`running`에서 앞 요청이 끝난 뒤 2·4·8·10초 간격으로 조회한다. 이후 간격은 10초다. 한 번의 화면 대기는 5분으로 제한한다.                                                      |
| 재시도                  | 배치 생성·완료·작업 생성은 각각 독립 키를 재사용한다. 작업 재시도 직전에 같은 job을 조회한다. `failed && retryable && attempt < max_attempts`이며 같은 회차일 때만 POST한다. 같은 실패 회차의 키는 응답 유실 후에도 유지한다. |
| 서비스 오류             | 401 재인증은 공통 클라이언트를 사용하고, 429·503 및 Retry-After를 안내한다.                                                                                                                                                   |
| 겹침                    | `GARMENTS_OVERLAP`이면 재촬영을 안내한다. 선택적 `overlap_regions[].bbox`는 원본 기준 0~1의 좌상단·우하단 좌표다. 표시 중인 사진과 같은 크기의 영역에 그린다.                                                                 |

카메라·갤러리에서 HEIC/HEIF를 고르면 `prepareClosetPhoto`가 비율을 유지해 긴 변을 최대 2,048px로 줄이고 JPEG로 변환한다. 준비가 끝난 파일에 `checkPhoto`를 적용한다. 같은 파일의 MIME과 바이트 수를 배치 생성에 보내고 파일 바이트를 Storage에 전송한다.

분석 전 프로필의 AI 이용 고지 동의 시각을 확인한다. 값이 누락되거나 형식이 불확실하면 `GET /me`로 확인한다. 미동의 사용자가 고지 창에서 동의하면 `PATCH /me` 응답의 동의 시각을 확인한 뒤 분석을 시작한다. 분석 생성 또는 재시도에서 `AI_NOTICE_REQUIRED`가 오면 동의 저장 후 같은 배치·작업과 멱등 키를 사용해 재개한다.

공통 계약과 12월 7일 배포 안내의 `d42ad4d` 코드를 대조했다. 8대분류·36소분류와 직접 등록용 선택 필드는 작업 4 및 배포 확인 대상이다. 백엔드 담당자는 요청·결과 서명 키 등록과 BE #48 재배포를 보고했다. 이전에 멈춘 `f1a07cd2…` 작업의 운영 재검수는 새 사진으로 시작한다. [백엔드 후속 안내](https://github.com/My-Fit-Core/My-Fit-Core-Front/pull/95#issuecomment-7650550935) [FE 배포 안내](https://github.com/My-Fit-Core/My-Fit-Core-Front/issues/68) · [고정 OpenAPI](https://github.com/My-Fit-Core/My-fit-core-BE/blob/d42ad4d192a24ff16fc4eb33c27bb30081b9aef4/backend/docs/openapi.yaml) · [겹침 계약](https://github.com/My-Fit-Core/My-fit-core-BE/pull/12) · [통합 시험](https://github.com/My-Fit-Core/My-fit-core-BE/pull/36)

## localhost 검증

의존성은 `npm ci`로 설치한다. 브라우저 검증에는 Python Playwright와 Chromium이 필요하다. 앱 패키지에는 테스트 의존성을 추가하지 않았다. 실제 인증 설정이 없는 체크아웃에서 아래 서버 두 개를 각각 실행한다.

```sh
npm run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

```sh
VITE_API_BASE_URL=http://localhost:5174/api/v1 \
VITE_SUPABASE_URL=http://localhost:5174 \
VITE_SUPABASE_PUBLISHABLE_KEY=local-test-only \
npm run dev -- --host 127.0.0.1 --port 5174 --strictPort
```

```sh
python tests/closet_registration.py
```

375×812 모바일 Chromium에서 로컬 테스트 세션과 합성 PNG로 검증한다. 모의 API는 각 요청의 경로·method·본문·키, Storage의 Bearer 헤더 부재, 같은 작업의 조회 횟수와 최종 Context를 확인한다. 실행 시 시나리오명을 인자로 전달하면 해당 경우만 재현할 수 있다.

- `/closet`의 옷 등록하기에서 촬영·갤러리, 파일 제한, 미리보기, 취소·재선택, 이전 object URL 해제를 확인한다.
- `jpeg`·`webp`는 원본 미리보기·업로드를, `heic`·`heif`는 2,400×1,200 합성 HEIF/HEVC 파일을 실제 디코더로 2,048×1,024 JPEG로 변환해 검증한다. 모의 API에서 배치 MIME·파일 크기와 Storage PUT 바이트를 대조한다. `photo_prepare_race`는 준비 완료 순서를 제어해 중복 선택과 화면 이탈 시 오래된 결과가 적용되지 않는지 확인한다.
- `expired`, `renew_race`, `lost_put`, `lost_complete`, `lost_create`, `lost_job`으로 단계별 복구를 확인한다.
- `running`, `partial_failed`, `failed`, `last_attempt`, `retry`, `lost_retry`, `accepted_retry`, `cancelled`, `reselect`, `timeout`, `delay`, `switch`로 상태, 동일 job 재조회, 계정 격리, 새 사진의 키 교체를 확인한다.
- `consent_*`, `notice`, `notice_retry`로 업로드 전 동의, 취소, 확인되지 않은 응답, 실패 후 저장 재시도, 계정 변경, 로그아웃 및 같은 배치·job 재개를 확인한다. `profile`은 닉네임 저장과 SNS 링크 유지를 확인한다.
- `401`, `429`, `503`, `overlap`으로 로그인·서비스 오류 및 겹침 영역을 확인한다. `demo`는 데모 검수·저장, 미검출·실패 분기를 실행한다.
- 실기기 카메라 권한·HEIC 재선택·회전 사진, 변경 후 고지 동의 저장과 GPU 분석은 승인된 계정·사진으로 별도 검수한다. 최종 고지 문구와 개인정보 처리 범위는 팀 확인 대상이다.
