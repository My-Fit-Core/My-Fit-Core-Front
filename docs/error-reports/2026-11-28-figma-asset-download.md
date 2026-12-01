# Error Report: Figma 원본 에셋 다운로드 403

## 1. Basic Information

- Date and time: 2026-11-28 (Asia/Seoul)
- Task: Issue #23 마이페이지 잔여 기능
- Branch: Cloud 내부 `work` (기준: `feat/23-mypage-styles`의 `24d8de5`)
- Related files: `src/mocks/archive.ts`, `src/components/mypage/ArchiveEmptyState.tsx`, `src/components/mypage/NotificationToggle.tsx`, `src/pages/mypage/MyPage.tsx`, `src/components/mypage/AccountConfirmationDialog.tsx`
- Occurrence count: 5회 이상 동일한 HTTP 403
- Status: Blocked (원본 파일 접근)

## 2. Error Details

- Error message: `curl: (22) The requested URL returned error: 403`
- Location: Figma MCP가 반환한 `https://www.figma.com/api/mcp/asset/...` 임시 URL의 로컬 다운로드
- Reproduction conditions: Figma `get_design_context` 및 `download_assets`로 받은 URL을 Cloud 작업 공간의 `curl -fL`로 요청
- Expected behavior: PNG/SVG 원본 파일 다운로드
- Actual behavior: HTTP 403, 로컬 원본 파일 없음

## 3. Previous Resolution Attempts

| Attempt | Action                                           | Result | Reason for failure         |
| ------- | ------------------------------------------------ | ------ | -------------------------- |
| 1       | NotificationToggle SVG 두 상태 URL 다운로드      | 403    | URL 접근 거부; 원인 미확정 |
| 2       | `download_assets`에서 새로 받은 SVG URL 다운로드 | 403    | URL 접근 거부; 원인 미확정 |
| 3       | 두 Archive Empty State PNG URL 다운로드          | 403    | URL 접근 거부; 원인 미확정 |

## 4. Root Cause Analysis

- Verified facts: Figma 디자인 컨텍스트와 스크린샷 조회는 성공했다. Cloud 셸의 임시 에셋 URL 다운로드는 반복해서 403을 반환했다.
- Root cause: 이 실행 환경에서 Figma 임시 에셋 URL에 접근할 수 없음. 서버가 거부한 세부 이유는 확인되지 않았다.
- Hypotheses and outstanding checks: URL 발급 범위 또는 셸 인증 맥락 차이 가능성. 확인되지 않은 가설이다.
- Impact: 코디 이미지 12개, Empty State 원본 2개, 알림 벨 Vector, 회원탈퇴 경고 Vector, 토글 원본 SVG를 로컬에 배치하지 못했다.

## 5. Resolution Plan

- Recommended solution: 접근 가능한 공식 Figma 원본 PNG/SVG 파일을 확보한 후 `src/assets/images/mypage/`에 저장한다.
- Related files to change: `src/mocks/archive.ts`, `src/components/mypage/ArchiveEmptyState.tsx`, `src/pages/mypage/MyPage.tsx`, `src/components/mypage/AccountConfirmationDialog.tsx`, 필요 시 `NotificationToggle.tsx`.
- Resolution steps: 원본 파일의 비어 있지 않음과 치수를 확인하고 각 디자인 슬롯에 연결한 뒤 375×812 및 320×568에서 렌더링을 비교한다.
- Alternatives and precautions: Figma 화면 전체 스크린샷을 개별 에셋으로 잘라 쓰지 않는다. 임시 URL을 런타임 코드에 넣지 않는다.

## 6. Verification Plan

- Error reproduction check: 공식 원본 파일을 로컬에서 열 수 있는지 확인
- Related feature tests: 이미지 비율, `object-fit: cover`, Empty State 두 종류, 알림 벨 및 경고 아이콘 배치 확인
- Regression tests: `typecheck`, `lint`, `format:check`, `build`, 모바일 뷰포트 브라우저 확인
- Acceptance criteria: 모든 원본 파일이 로컬에 존재하고 각 Figma 슬롯과 일치

## 7. Resume Point

- Interrupted task: Figma 이미지 및 Vector 최종 적용
- Completed prerequisites: 4개 기능 단계와 통합 브라우저 검증
- Resume location: [아카이브 에셋 메모](../screenshots/issue-23/archive/README.md)
- Remaining work: 공식 원본 확보와 시각 검증

## 8. Final Resolution

- Solution applied: 미적용. 에셋 의존성을 별도 기록하고 기능 흐름은 Mock으로 검증했다.
- Verification results: 임시 슬롯의 목록·Empty State·반응형과 접근성 동작은 통과. 원본 에셋 시각 검증은 미실행.
- Final status: Blocked (원본 파일 접근)
- Resolution date and time: 미정

## 2026-12-01 재검증

- 기준 브랜치 `feat/23-mypage-styles`의 시작 SHA는 `3f10b26caf916c50a1cfa17d41a1823032ef04db`다.
- 최신 디자인 컨텍스트와 캡처를 조회했다. 현재 저장소에는 해당 코디·마스코트 이미지 및 벨·경고·토글 원본과 일치하는 파일이 없다.
- 새로 발급된 에셋 URL로 좋아요 마스코트, 벨, 첫 좋아요 코디를 각각 요청했다. 세 요청 모두 HTTP 403을 반환해 URL 다운로드를 중단했다. 응답만으로 인증과 네트워크 중 어느 단계에서 거부됐는지는 확인할 수 없었다.
- 공식 Figma Plugin API의 요소 내보내기를 평가한다. 사용할 수 없으면 기존 대체 표시를 유지하고 Mock 동작 검증을 계속한다.
- Plugin API에서 원본 레이어와 이미지 해시를 조회했다. 단일 응답은 48,000바이트를 넘을 수 없어 45,000자 단위로 나눴다. 분할 응답을 한 셸 명령으로 합치자 실행 환경의 인자 길이 제한에 걸렸다. 큰 명령 전송을 중단하고 조각별 임시 파일 기록 후 로컬에서 조합해 바이트 수와 형식을 확인한다.
- 최종 결과: 임시 URL 다운로드는 403 상태다. 공식 Plugin API는 읽기 전용으로 SVG 및 개별 이미지 레이어를 내보냈다. 이미지 조각을 로컬에서 조합하고 형식·크기·바이트 수를 검증했다.
- 좋아요 마지막 두 썸네일의 직접 내보내기는 부모 프레임의 클리핑으로 320×285px만 반환했다. 동일한 원본 해시, 크기, 채우기 설정을 가진 게시물 슬롯에서 전체 320×427px를 내보내 양쪽에 연결했다.
- 작업 상태: 원본 디자인 레이어 적용 완료. 목록 12개 슬롯, 빈 상태 2개, 벨·경고·토글 2상태에 미확보 항목이 없다. [노드별 파일 대응](../screenshots/issue-23/archive/README.md)
