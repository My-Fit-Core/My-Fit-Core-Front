# 옷장 검출 결과 검수와 저장 검증

## 분석에서 검수로 이동

작업 3은 성공한 분석의 `ServerReview`에 `mode`, `userId`, `batchId`, `jobId`, `status`를 전달한다. 검수 화면은 현재 인증 계정, 선택한 사진의 배치·작업과 값이 일치하며 상태가 `succeeded` 또는 `partial_failed`일 때 연다. 직접 접근 시 활성 세션을 확인할 수 없으면 `/closet/add`로 돌아간다. 인증 없이 시연하는 환경은 기존 데모 검수 흐름을 사용한다. 모든 인증 API 호출에는 계정 ID와 화면·계정에 묶인 취소 신호를 넘긴다.

[검수 디자인](https://www.figma.com/design/XhhPLJSwkdCMAJgzqFLELf/?node-id=739-12525) · [카테고리 시트](https://www.figma.com/design/XhhPLJSwkdCMAJgzqFLELf/?node-id=739-12544) · [수정 적용](https://www.figma.com/design/XhhPLJSwkdCMAJgzqFLELf/?node-id=739-12563) · [모자 소분류](https://www.figma.com/design/XhhPLJSwkdCMAJgzqFLELf/?node-id=1134-16967) · [0건](https://www.figma.com/design/XhhPLJSwkdCMAJgzqFLELf/?node-id=727-3855) · [두께 QA](https://www.figma.com/design/XhhPLJSwkdCMAJgzqFLELf/?node-id=1084-18341)

## 호출 계약

| 호출                                      | 요청 및 응답                                                                                                                                                                                |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /garment-batches/{batchId}/drafts`   | 200 `{ items }`. 배치가 일치하는 고유 UUID와 양의 정수 버전을 검사한다. 최대 6개이며 `predicted`와 `edited`만 검수한다.                                                                     |
| `PATCH /garment-drafts/{draftId}`         | 200 최신 `GarmentDraft`. `{ expected_version, attributes }`에 편집된 분류 쌍과 필요한 `warmth`를 보낸다.                                                                                    |
| `POST /garment-batches/{batchId}/confirm` | 201 `{ batch_id, garments }`. `Idempotency-Key`와 선택한 1~6개 `draft_ids`, 같은 ID 집합을 가진 `draft_versions`를 보낸다. 서버는 선택된 초안에서 의류를 만들고 나머지를 rejected 처리한다. |

카드는 `current_attributes`를 사용한다. 서버 이름이 비어 있으면 소분류, 대분류, 미분류 의류 순으로 이름을 표시한다. `predicted_attributes`와 `prediction_confidence`는 DTO에 보존한다. 사용자가 X를 누르면 로컬에서 제외하고 PATCH와 confirm 본문에서 뺀다. 모두 제외하면 저장할 수 없다.

현재 분류를 제품의 8대분류·36소분류로 검증한다. `null`, 이전 소분류, 대·소분류 불일치, 알 수 없는 값은 미확정으로 표시하고 저장 전에 선택받는다. 일부만 분석된 경우 검수 가능한 초안과 재촬영 안내를 함께 표시한다. 분석 결과 RPC는 성공 또는 부분 성공에서 최소 한 건을 요구한다. 성공한 작업의 빈 초안 응답은 방어적으로 0건 안내를 표시하고 다른 사진으로 이동한다. 이미 처리한 초안만 반환되면 완료 상태 안내가 표시된다.

두께는 상의·하의·원피스·아우터·신발에 적용한다. 얇음·보통·두꺼움을 `thin`·`normal`·`warm`으로 보낸다. 이 대상에서 서버 값이 `null`이면 보통을 표시하고 저장할 때 `normal`을 보낸다. 두께 적용 대상끼리 변경하면 선택값을 유지한다. 가방·모자·액세서리로 변경하면 두께를 숨기고 필요한 경우 `warmth: null`을 보낸다. 적용 대상에 새로 진입하면 보통을 선택한다. 화면 표시용 이름이나 이전 분류 변환값을 서버에 자동 저장하지 않는다.

### 백엔드 계약 확인

- BE `main`의 통합 가이드와 FE #68의 운영 기준 `d42ad4d`를 확인했다. 해당 OpenAPI의 조회 설명에는 카테고리·하위분류·비고만 적혀 있으나 `draftDto`는 예측·현재 속성, 이름·두께, confidence, 이미지와 version을 제공한다. 같은 문서의 confirm 설명에 남은 ‘6종’은 `d42ad4d`의 드레스 포함 7종 구현과 일치하지 않는다. [통합 가이드](https://github.com/My-Fit-Core/My-fit-core-BE/blob/20227b9c35b13cf2aeec4ed3df320e94aba7440b/spec/frontend-integration.md) · [운영 안내](https://github.com/My-Fit-Core/My-Fit-Core-Front/issues/68) · [운영 기준 OpenAPI](https://github.com/My-Fit-Core/My-fit-core-BE/blob/d42ad4d192a24ff16fc4eb33c27bb30081b9aef4/backend/docs/openapi.yaml) · [라우트 구현](https://github.com/My-Fit-Core/My-Fit-Core-BE/blob/d42ad4d192a24ff16fc4eb33c27bb30081b9aef4/backend/lib/analysis.js)
- BE #26은 `main`과 별개인 `feat/11-overlap-reject`에 병합됐다. 고정 OpenAPI와 PR head의 taxonomy·SQL은 제품 분류 8종·36종을 정의한다. SQL은 기존 모자·머플러·이전 소분류를 정리하며 파생된 현재 분류를 응답한다. BE #36은 별도 Draft 통합 후보이며 BE #46의 판정·사용자 확인 기준은 논의 중이다. 운영의 배포 SHA와 분류 마이그레이션 적용을 확인해야 한다. 분류 거절 422에서 편집값은 유지된다. [BE #26](https://github.com/My-Fit-Core/My-fit-core-BE/pull/26) · [고정 OpenAPI](https://github.com/My-Fit-Core/My-Fit-Core-BE/blob/23c1d963b9b10237c1b19f8a0b1a8f0888806eb8/backend/docs/openapi.yaml) · [제품 분류 SQL](https://github.com/My-Fit-Core/My-fit-core-BE/blob/5f2edf43aaf8bc67fb2ceba0f6fc1bab1c6da156/backend/supabase/migrations/20261204090001_product_taxonomy.sql) · [BE #36](https://github.com/My-Fit-Core/My-fit-core-BE/pull/36) · [BE #46](https://github.com/My-Fit-Core/My-fit-core-BE/issues/46)

## 편집과 중복 저장 방지

1. 등록 세션에 서버 DTO·version과 로컬 분류·두께·제외 상태를 보관한다. 저장 시 항목을 검증하고 편집을 잠근다. 변경이 필요한 초안만 순차 PATCH하고 성공의 새 version을 다음 단계에 사용한다. 중간 항목이 실패했다면 재시도에서 앞서 반영된 변경을 건너뛴다.
2. PATCH 네트워크·5xx·응답 해석 실패 시 이전 version과 전송 속성을 유지한다. 재조회에서 예상 version의 다음 버전과 의도한 속성을 찾으면 반영된 것으로 처리한다. 기존 버전 그대로면 사용자 재시도로 진행한다. 최신 값이 다르거나 409 `VERSION_CONFLICT`면 최신 초안을 보여 주고 **변경 확인하고 검수 계속하기**를 요구한다. 이미 편집한 값과 제외 상태를 유지하고 미편집 필드는 최신 값을 적용한다. 사용자가 **저장하기**를 다시 눌러야 쓰기를 진행한다.
3. 모든 PATCH 이후 confirm 본문과 새 키를 고정한다. 네트워크·5xx·응답 유실 시 **저장 결과 확인**에서 같은 키와 같은 본문으로 replay한다. RPC는 멱등 응답을 배치 상태 검사 전에 반환한다. 라우트는 그 결과의 garment ID로 의류를 조회해 201을 반환하므로 DB 반영 후 이미지 서명이나 응답 처리에서 실패할 수 있다. 확인한 목록 RPC는 확정된 배치의 종료 초안도 반환할 수 있다. 배포 환경에서 목록 조회가 거절돼도 기존 요청으로 replay한다. 배치가 이미 확정됐다는 오류만으로는 저장 완료 처리를 하지 않는다.
4. confirm의 명시적인 버전 충돌은 초안을 재검수한다. 처음 보낸 confirm이 422로 거절된 경우 사용자가 내용을 확인한 뒤 새 저장을 시작할 수 있다. `IDEMPOTENCY_CONFLICT` 또는 `INVALID_BATCH_STATE`에서 확인할 수 있는 영수증이 없으면 같은 요청 정보로 결과를 확인하거나 옷장으로 돌아가 확인한다. 완료는 요청 수와 일치하는 서로 다른 실제 garment UUID가 검증된 201 이후에 처리한다.

[라우트의 PATCH·confirm 응답 조립](https://github.com/My-Fit-Core/My-fit-core-BE/blob/d42ad4d192a24ff16fc4eb33c27bb30081b9aef4/backend/lib/analysis.js) · [최신 version과 confirm 트랜잭션](https://github.com/My-Fit-Core/My-fit-core-BE/blob/d42ad4d192a24ff16fc4eb33c27bb30081b9aef4/backend/supabase/migrations/20261202090002_garment_taxonomy_dress.sql) · [서버 HTTP 시험](https://github.com/My-Fit-Core/My-fit-core-BE/blob/d42ad4d192a24ff16fc4eb33c27bb30081b9aef4/backend/test/analysis.test.mjs) · [서버 SQL replay 시험](https://github.com/My-Fit-Core/My-fit-core-BE/blob/d42ad4d192a24ff16fc4eb33c27bb30081b9aef4/backend/supabase/tests/analysis.sql)

### 화면과 세션 수명

- 서명 이미지가 만료되면 동일 배치에서 갱신한다. 로컬 편집·제외 상태는 유지하며, version 차이는 재검수로 연결한다. 서버에 이미지가 없거나 읽기·갱신이 실패하면 기존 placeholder를 사용한다.
- 같은 사진에서 뒤로 갔다가 검수로 돌아오면 진행 상태가 남는다. 사진 교체, 계정 변경, 로그아웃, 완료·명시적 취소 시 세션을 정리한다. 저장 중 이탈은 요청을 취소하며, 취소 전에 서버가 처리했을 수 있어 재진입 시 PATCH 확인 또는 confirm replay를 사용한다.
- 확정 응답이 불확실할 때 뒤로가기로 옷장에 도달해도 같은 등록 레이아웃 안에서는 메모리에 요청이 남는다. 사진 화면에서 **저장 결과 확인**을 눌러 복구할 수 있다. 확정이 불확실한 화면을 닫을 때는 옷장에서 저장 여부를 확인하라는 안내 후 종료한다. 완료·종료한 검수는 브라우저 앞으로가기로 다시 열리지 않는다.
- 새로고침하거나 등록 레이아웃을 떠나면 메모리의 요청을 복구할 수 없다. 옷장에서 저장 여부를 확인한다. 등록 요청 키·사진·이미지 주소를 브라우저 영구 저장소에 추가하지 않는다. 확인한 서버 SQL의 기본 멱등 키 만료는 24시간이다.

## 로컬 모의 API 검증

`npm ci`로 앱 의존성을 설치한다. 테스트에는 Python Playwright와 Chromium이 필요하다. 시스템 Chromium이 없으면 `python -m playwright install chromium`으로 설치할 수 있다.

```sh
# 터미널 1
VITE_API_BASE_URL= VITE_SUPABASE_URL= VITE_SUPABASE_PUBLISHABLE_KEY= \
npm run dev -- --host 127.0.0.1 --port 5173 --strictPort

# 터미널 2
VITE_API_BASE_URL=http://localhost:5174/api/v1 \
VITE_SUPABASE_URL=http://localhost:5174 \
VITE_SUPABASE_PUBLISHABLE_KEY=local-test-only \
npm run dev -- --host 127.0.0.1 --port 5174 --strictPort

# 터미널 3
PYTHONDONTWRITEBYTECODE=1 python tests/closet_registration.py
PYTHONDONTWRITEBYTECODE=1 python tests/closet_review_api.py
```

모의 인증 세션과 HTTP 응답은 Playwright에서만 설정한다. 합성 촬영 이미지로 정식 등록 URL을 거치고, 요청의 인증 헤더, 상태, payload, 호출 순서와 멱등 키를 확인한다. Chromium 156에서 375×812와 320×640 모바일 뷰포트로 검수 UI와 저장을 실행했다. 새 검수 스위트 39개와 작업 3 회귀 35개를 통과했다. 시나리오명을 인자로 넘기면 특정 상황만 재현할 수 있다.

| 시나리오                                                                                        | 검증 항목                                                                                                                                  |
| ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `edit-375`, `edit-320`, `count-0-to-6`, `unchanged-back`                                        | 성공·부분 성공, 0~6건, 현재 속성, 미확정 분류, 모자 소분류, 두께 규칙, 제외·전부 제외, 변경 없는 PATCH 생략, 중복 클릭, UUID와 완료된 세션 |
| `patch-503`, `patch-422`, `patch-lost`, `patch-conflict`, `confirm-conflict`                    | 일부 PATCH 성공 후 재시도, 응답 유실 재조회, 충돌 확인과 명시적 재저장, 최신 version과 요청 순서                                           |
| `confirm-lost`, `confirm-503`, `confirm-invalid-receipt`, `confirm-back-in-flight`, `confirm-*` | 기존 키와 동일 본문, 이미 확정된 배치의 replay, 오류 코드, 잘못된 응답에서 완료 차단, 레이아웃 내 화면 이동                                |
| `image-*`, `response-*`, `read-*`, `session-*`                                                  | 이미지 만료·갱신·placeholder, 비정상 초안, 401·404·409·422·429·503, 재선택·새로고침·완료 이력·계정 전환·로그아웃 및 지연 응답              |
| `closet_registration.py`                                                                        | 사진 선택 및 데모 검수·저장, AI 고지, 업로드, 분석 시작·대기·재시도, 5분 시간 제한, 계정 격리와 서버 검수 진입                             |

정적 검증은 `npm run typecheck`, `npm run lint`, `npm run format:check`, `npm run build`, `git diff --check`를 사용한다. 빌드에 Vite의 500 kB 청크 크기 경고가 있다.

### STEP 2 동기화 후 검증

`npm ci`, 위 정적 검사, 캐시된 diff 검사와 검수 스위트 39개를 다시 실행했다. #89 의류 상세와 검수 카드, 8대분류·36소분류의 두께 적용 대상도 모바일 Chromium에서 확인했다. 등록 스위트의 첫 실행은 22개 통과 후 데모의 초과 용량 fixture를 Playwright로 전송하다 시간 초과가 발생했다. 같은 20 MiB + 1바이트 파일을 디스크에서 읽도록 바꿔 데모부터 재실행했다.

```sh
PYTHONDONTWRITEBYTECODE=1 python tests/closet_registration.py \
  demo profile consent_cancel consent_accept consent_failure consent_unconfirmed \
  consent_unknown consent_unknown_accepted consent_unknown_unavailable consent_switch \
  consent_logout notice notice_retry jpeg webp heic heif photo_prepare_race
```

재실행 18개가 통과해 등록 시나리오 40개를 모두 확인했다. 검수 스위트 39개도 통과했다. 목록 갱신과 UUID 상세 이동을 검사하는 `--integration`은 #94가 포함된 STEP 4 체크아웃에서 다시 실행한다.

## #94 목록 통합과 병합 순서

- #102 브랜치는 #95 `66548ac13b9a07bbf04ff33ebe4c7e3681f23729`에서 시작했고, #89 `42977afc3e8706267063bfc33b51ed84e4ccbf6b`를 병합 커밋 `c2e6bb2721396fa0f969e51ce042d82ad6d3a9fa`으로 통합했다. Draft PR의 최초 Base는 `feat/93-closet-analysis-api`다. [#89](https://github.com/My-Fit-Core/My-Fit-Core-Front/pull/89) · [#95](https://github.com/My-Fit-Core/My-Fit-Core-Front/pull/95)
- STEP 2의 #95 `b0394a8d1941bccd9a7ab1a059867d1930b0af88`을 #104에 병합했다. HEIC/HEIF 변환 후 JPEG 미리보기, 배치 MIME·크기와 Storage PUT 바이트, 같은 `ServerReview`의 초안 조회를 한 흐름에서 검증한다. #94·#103을 포함한 목록·상세 검증은 STEP 4의 별도 로컬 통합에서 수행한다.
- #94 `e85c6290fe114919d722f96a766bd3a90ecc7deb`를 별도 검증 체크아웃에 통합했다. confirm 성공 후 `/closet` 재마운트가 `GET /garments`를 호출하고 새 행이 실제 garment UUID의 상세 URL을 여는 것을 확인했다. 등록 브랜치에 #94 코드를 병합할 필요 없이 두 변경이 develop에 반영되면 연결된다. #94의 이미지 갱신 리뷰 코멘트와 후속 수정 커밋을 확인했다. #94의 기존 브라우저 회귀 8개와 저장→목록→상세 통합 1개를 통과했다. [#94](https://github.com/My-Fit-Core/My-Fit-Core-Front/pull/94)
- #89와 #95를 develop에 반영한 뒤 커밋·파일 diff로 중복 반영 여부를 확인하고 최종 Base를 develop으로 조정한다. squash merge로 선행 코드의 SHA가 달라졌으면 내용까지 비교해야 한다. #94와 함께 최종 통합 검수를 진행한다. Stacked 상태에서는 `Refs #102`로 연결한다. develop 대상에서 종료 조건을 충족하면 `Closes #102`로 조정한다.

통합을 재현할 때 작업 브랜치에서 임시 검증 체크아웃을 만든 뒤 #94의 해당 head를 적용하고, 위 API 서버를 검증 체크아웃에서 실행한다. `python tests/closet_review_api.py --integration`으로 저장부터 목록·상세 UUID까지 확인한다. 다른 포트를 사용할 경우 서버 주소를 `MAPIKO_REVIEW_TEST_URL`에 넣는다. #94의 기존 목록 회귀는 [목록 인수인계](https://github.com/My-Fit-Core/My-Fit-Core-Front/blob/e85c6290fe114919d722f96a766bd3a90ecc7deb/docs/verification/closet-list-api.md)의 `tests/closet_list_browser.py`로 실행한다.

## 승인된 운영 데이터가 제공된 뒤 확인할 항목

1. 백엔드 팀과 배포 SHA, 8종·36종 마이그레이션, 대상 승인 테스트 계정, 사진과 배치의 소유 범위를 확인한다. `GET /analysis-jobs/{jobId}`의 완료 상태와 `batch_id`, `GET /garment-batches/{batchId}/drafts`의 검수 가능 여부를 그 계정으로 확인한다.
2. 인증 설정을 사용해 테스트 계정으로 로그인하고 `/closet`의 등록 메뉴에서 승인된 사진으로 분석한다. 이미 완료된 배치는 같은 계정의 살아 있는 등록 세션에서 작업 3의 **분석 상태 확인** 또는 **검수 계속하기**를 사용한다. 기존 세션이 없으면 새로 등록을 진행하거나 별도 시험 환경에서 승인된 배치의 API 계약을 확인한다.
3. 기존 분류 및 모자 소분류, 적용↔미적용 두께, 제외 항목을 확인하고 저장한다. 개발자 도구에서 PATCH·확정 요청의 상태와 version, 201의 실제 garment UUID를 확인한다. #94가 적용된 옷장에서 새 카드와 같은 UUID의 상세가 열리는지 다시 접속해 확인한다.
4. 백엔드 담당자는 BE #48의 AI 결과 형식 호환 수정과 운영 재배포를 보고했다. 멈췄던 `f1a07cd2…` 작업은 새 사진으로 분석을 시작해 검증한다. 운영 AI 분석과 초안 조회·수정·확정, 실기기 카메라와 HEIC 선택은 승인된 시험으로 확인한다. [백엔드 후속 코멘트](https://github.com/My-Fit-Core/My-Fit-Core-Front/pull/95#issuecomment-7650550935)
