# 디지털 옷장 의류 상세·수정·삭제 API 검증

## 구현 범위

개발 데모는 기존 Mock 옷장에서 상세 조회, 수정, 삭제를 처리합니다. 인증 모드는 서버 UUID의 의류를 조회하고 수정·삭제합니다. 옷장 및 착용 통계의 카드와 상세·수정 직접 경로를 지원합니다. 인증 모드의 Mock ID는 의류 없음 화면으로 이어집니다.

선행 PR #94의 `feat/91-closet-list-api` 및 커밋 `e85c6290fe114919d722f96a766bd3a90ecc7deb`를 기준으로 작업했습니다. 선행 PR #89의 커밋 `42977afc3e8706267063bfc33b51ed84e4ccbf6b`는 별도 통합 커밋 `b6137a4bd90edde8b30584d7ef7f3204f67daf9d`에 들어 있습니다. [PR #94](https://github.com/My-Fit-Core/My-Fit-Core-Front/pull/94) · [PR #89](https://github.com/My-Fit-Core/My-Fit-Core-Front/pull/89)

PR #94의 리뷰에서는 다음 페이지 조회가 이미지 갱신을 취소할 때 재시도할 수 있어야 한다는 의견이 있었습니다. 기준 커밋 `e85c629`의 수정과 기존 브라우저 경합 테스트 통과를 확인했습니다. GitHub의 리뷰 스레드는 열린 상태입니다. [리뷰 코멘트](https://github.com/My-Fit-Core/My-Fit-Core-Front/pull/94#discussion_r4887436606)

Figma의 옷장 섹션 `693:2570`과 옷장 화면 `1211:13019`, 상세 `793:13332`, 수정 `794:13358`, 삭제 `879:3576`, 모자 세부 분류 `1134:17004`를 확인했습니다. 상세의 누끼 이미지, 기존 정보 행, 수정 버튼을 사용합니다. 수정 폼과 분류 시트, 삭제 확인창의 기존 컴포넌트에 API 상태를 연결합니다. [옷장](https://www.figma.com/design/XhhPLJSwkdCMAJgzqFLELf/?node-id=693-2570) · [상세](https://www.figma.com/design/XhhPLJSwkdCMAJgzqFLELf/?node-id=793-13332) · [수정](https://www.figma.com/design/XhhPLJSwkdCMAJgzqFLELf/?node-id=794-13358) · [삭제](https://www.figma.com/design/XhhPLJSwkdCMAJgzqFLELf/?node-id=879-3576) · [모자](https://www.figma.com/design/XhhPLJSwkdCMAJgzqFLELf/?node-id=1134-17004)

## HTTP 계약과 화면 매핑

세 API 모두 기존 인증 클라이언트와 사용자 토큰을 사용합니다. 현재 사용자 ID와 계정·화면의 요청 취소 신호를 전달합니다.

| 요청                           | 입력                                                     | 확인하는 응답                                     |
| ------------------------------ | -------------------------------------------------------- | ------------------------------------------------- |
| `GET /garments/{garmentId}`    | 경로의 의류 UUID                                         | `200`과 `Garment`                                 |
| `PATCH /garments/{garmentId}`  | 편집 시작 시점의 `expected_version`, 변경한 `attributes` | `200`과 같은 의류 UUID 및 증가한 `version`        |
| `DELETE /garments/{garmentId}` | `Idempotency-Key` 헤더                                   | `202`, 같은 의류 UUID, `status: deletion_pending` |

| 화면 요소 | DTO와 입력 처리                                                                                                                                                                                                                                                                                                                            |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 이름      | `attributes.name`. 상세는 빈 이름 대신 소분류, 대분류 또는 ‘미확정’을 표시합니다. 이름 없이 등록된 의류의 수정 폼은 실제 값이 들어갈 때까지 비워 둡니다. 공백만 있는 이름은 금지하며 앞뒤 공백을 제외한 유니코드 코드 포인트를 40개까지 허용합니다.                                                                                        |
| 카테고리  | `attributes.category`와 `attributes.subcategory`. 상세는 알 수 있는 대분류까지 표시합니다. 수정 저장에는 유효한 대·소분류 조합이 필요하며 현재 제품의 8개 대분류와 36개 소분류를 사용합니다.                                                                                                                                               |
| 두께      | `attributes.warmth`. 얇음은 `thin`, 보통은 `normal`, 두꺼움은 `warm`입니다. 상의·하의·원피스·아우터·신발에 적용됩니다. 적용 범위 안에서 이동하면 선택값을 유지합니다. 가방·모자·액세서리로 바꾸면 기존 값이 있을 때 `null`로 정리합니다. 미적용에서 적용으로 바꾸면 보통으로 초기화합니다. 기존 미설정 값은 관련 편집이 없으면 유지합니다. |
| 비고      | `attributes.note`. 최대 1,000 유니코드 코드 포인트입니다. 기존 비고를 비워 저장하면 `null`을 전송합니다.                                                                                                                                                                                                                                   |
| 사진      | `image`의 유효한 서명 URL을 표시합니다. 만료 시 조회해 새 주소를 시도합니다. 만료되거나 조회에 실패하면 기존 대체 표시를 사용합니다. `original_image`와 `created_at`, `updated_at`, `version`은 원본 DTO에 보존합니다.                                                                                                                     |

변경되지 않은 속성은 생략합니다. `null`은 지원되는 속성을 지우는 데 사용합니다. PATCH 요청에 변경 속성이 하나도 없으면 수정 화면을 닫습니다. 서버 핸들러는 이름과 비고의 길이를 유니코드 코드 포인트로 검사하고 NUL 문자를 거절합니다. [연동 명세](https://github.com/My-Fit-Core/My-fit-core-BE/blob/main/spec/frontend-integration.md) · [고정 OpenAPI](https://github.com/My-Fit-Core/My-fit-core-BE/blob/d42ad4d192a24ff16fc4eb33c27bb30081b9aef4/backend/docs/openapi.yaml) · [서버 핸들러](https://github.com/My-Fit-Core/My-fit-core-BE/blob/d42ad4d192a24ff16fc4eb33c27bb30081b9aef4/backend/lib/garments.js)

## 수정 충돌, 응답 유실 및 화면 복귀

- 수정은 편집을 시작할 때 받은 DTO와 사용자 입력을 별도로 보관합니다. 이미지 갱신이나 다른 화면의 저장은 그 편집의 `expected_version`을 변경하지 않습니다.
- `409 VERSION_CONFLICT`가 발생하면 편집값을 보존한 채 최신 서버 값을 조회하고 화면에 표시합니다. 사용자가 최신 정보를 확인하면 변경했던 입력을 최신 버전에 적용할 수 있습니다. 사용자가 다시 저장해야 PATCH를 보냅니다.
- 연결 끊김, 5xx 또는 유효하지 않은 성공 응답을 받으면 현재 의류를 조회합니다. 버전이 진행됐고 의도한 변경값이 반영된 경우 상세로 이동합니다. 같은 버전이거나 확인이 실패하면 입력을 보관합니다. 같은 버전이면 사용자가 다시 저장할 수 있고, 조회 실패 시 먼저 서버 정보를 다시 확인합니다.
- 삭제 확인에서 한 번 발급한 키는 같은 계정·의류 화면의 재시도에 사용합니다. 응답 유실 후 같은 키로 받은 `202`는 삭제 접수를 확인합니다. 처음부터 접근할 수 없는 `404`와 이전 요청 뒤 발생한 불확실한 `404`의 문구를 구분합니다.
- 서버는 삭제 표시 후 의류를 조회 대상에서 제외하고 자산 정리를 예약합니다. `202`는 실제 Storage 객체 정리 완료를 확인하는 응답과 별개입니다.
- 저장 성공 시 다시 마운트되는 상세가 서버에서 조회합니다. 원래 옷장이나 통계 리포트로 복귀하면 해당 화면이 마운트되며 기존 목록·통계 조회를 다시 실행합니다. 옷장은 진입 전 필터 URL을 유지합니다.

## 실행

Node.js 22.12 이상, npm 10 이상, Python 3.10 이상, Playwright와 Chromium이 필요합니다. 브라우저 검증은 [목록 검증 문서](closet-list-api.md)의 모의 인증과 개발 데모 구성을 그대로 사용합니다.

```sh
npm ci
npm run typecheck
npm run lint
npm run format:check
npm run build
git diff --check

# 터미널 1
VITE_API_BASE_URL=http://127.0.0.1:5173/fixture-api \
VITE_SUPABASE_URL=http://127.0.0.1:5173/fixture-auth \
VITE_SUPABASE_PUBLISHABLE_KEY=fixture-key \
npm run dev -- --host 127.0.0.1 --port 5173 --strictPort

# 터미널 2
VITE_API_BASE_URL= VITE_SUPABASE_URL= VITE_SUPABASE_PUBLISHABLE_KEY= \
npm run dev -- --host 127.0.0.1 --port 5175 --strictPort

# 터미널 3
PYTHONDONTWRITEBYTECODE=1 python tests/closet_list_browser.py --chromium /usr/bin/chromium
PYTHONDONTWRITEBYTECODE=1 python tests/closet_detail_browser.py --chromium /usr/bin/chromium
```

Playwright로 설치한 Chromium을 사용하면 `--chromium`을 생략할 수 있습니다. 새 검증은 `--scenario`로 한 흐름을 골라 실행할 수 있습니다.

## 모의 HTTP 검증 항목

| 검증 항목                                                                                                       | 브라우저 시나리오                                                                     |
| --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| UUID 상세, 이름·카테고리·두께·비고, 누락·null·구분류·알 수 없는 분류, 실제 인증 모드의 Mock 배제                | `detail_and_edit`, `sparse_and_validation`, `errors`                                  |
| 이름만 수정, 대·소분류 수정, 두께 적용 전환과 세 값 매핑, 비고 null, 무변경과 취소·뒤로가기, 유니코드 길이 검증 | `detail_and_edit`, `categories`, `sparse_and_validation`                              |
| 버전 충돌 시 편집값과 서버 값 비교, 명시적인 재저장, 네트워크 유실·5xx 후 저장 확인, 저장 중 중복 차단          | `conflict`, `uncertain_patch`, `detail_and_edit`                                      |
| 삭제 취소, 202와 중복 차단, 응답 유실과 같은 키, 다른 의류의 별도 키, 오류 및 응답 ID 검증                      | `delete`, `delete_retry`                                                              |
| 목록 수량·필터·복귀 경로, 통계에서 수정·삭제한 뒤 재조회                                                        | `detail_and_edit`, `categories`, `delete`, `report`                                   |
| 누끼 URL 만료 성공·실패와 편집 기준 유지, 401·404·422·429·503, 계정 전환·로그아웃 중 지연 응답                  | `images`, `errors`, `categories`, `delete_retry`, `account_read`, `account_mutations` |
| 개발 데모 상세·수정·삭제 및 API 미호출, 작업 1 목록·통계·이미지 갱신 회귀                                       | `demo`, `closet_list_browser.py`                                                      |

### 실행 결과

- Chromium 모바일 `375×812`에서 신규 13개 시나리오, `320×640`에서 상세·수정·분류·삭제·데모에 해당하는 4개 시나리오를 확인했습니다. 합계 17개가 통과했습니다.
- 기존 목록 회귀 테스트의 8개 시나리오가 통과했습니다. 목록 페이지네이션, 오류·빈 옷장, 이미지 갱신과 페이지 처리 경합, 계정 전환, 통계, 공통 Hook, 데모를 포함합니다.
- `npm run typecheck`, `npm run lint`, `npm run format:check`, `npm run build` 및 `git diff --check`를 통과했습니다. Vite의 기존 500 kB 초과 경고는 선행 PR 통합 커밋에서도 재현했습니다. 주 JS 청크는 기준 722.91 kB, 변경 후 732.85 kB였습니다.
- 데모 화면을 375px 및 320px에서 캡처해 상세, 수정, 삭제 확인창과 모자 분류를 확인했습니다. Figma의 삭제 참조 프레임은 어두워진 상세와 취소 동작을 보여 주며, 확인창 본문은 기존 `DeleteClothingDialog`를 사용합니다.

## 운영 검수 대기

FE #68의 운영 안내는 `d42ad4d`의 7개 대분류를 가리킵니다. BE #26은 `feat/11-overlap-reject`에 병합됐으며 `23c1d96`부터 8개 대분류·36개 소분류를 제공합니다. BE #36은 통합 시험 Draft입니다. BE `main`과 실제 운영 배포 기준에는 차이가 있어 현재 배포 SHA와 DB 마이그레이션 적용 여부는 백엔드와 확인해야 합니다. 구버전에서 `hat`과 `beanie`가 거절되면 입력은 유지됩니다. [FE #68](https://github.com/My-Fit-Core/My-Fit-Core-Front/issues/68) · [BE #26](https://github.com/My-Fit-Core/My-fit-core-BE/pull/26) · [8개 대분류 OpenAPI](https://github.com/My-Fit-Core/My-fit-core-BE/blob/23c1d963b9b10237c1b19f8a0b1a8f0888806eb8/backend/docs/openapi.yaml) · [BE #36](https://github.com/My-Fit-Core/My-fit-core-BE/pull/36)

실제 등록 의류가 제공되면 승인된 테스트 계정으로 다음을 확인합니다. 수정·삭제는 팀이 지정한 테스트 의류에서 진행합니다.

1. 팀의 로그인 환경 설정으로 앱을 실행합니다. 카카오 로그인 후 `/closet`과 `/mypage/statistics`에서 시험 대상 의류를 찾습니다. 목록·통계에서 상세에 들어가고 상세 URL을 새로고침합니다.
2. 테스트 의류의 이름만 바꾸어 PATCH 200, 새 버전, 다른 속성 보존을 확인합니다. 지원 배포에서 모자·비니와 두께 적용 범위 전환을 확인합니다. 두 탭에서 수정해 충돌 UI와 재저장을 확인합니다.
3. 삭제 확인창을 취소해 요청이 없는지 확인합니다. 확정한 후 DELETE 202와 옷장·통계 재조회, 의류 제외 및 수량 갱신을 확인합니다. 서명 주소가 만료되는 동안 편집값 유지와 대체 이미지 표시도 확인합니다.
