# 공통 의류 목록 조회

## 화면에서 사용하기

`AccountGate` 아래의 화면에서 `useClosetItems()`를 호출하면 옷장을 볼 수 있습니다. 스타일믹서·소셜 피드·캘린더에서 실제 옷을 선택할 때 `items`의 `id`를 사용하세요.

```tsx
import { useClosetItems } from '@/hooks/useClosetItems';

function GarmentPicker({ onPick }: { onPick: (garmentId: string) => void }) {
  const {
    mode,
    status,
    items,
    totalCount,
    hasNextPage,
    isLoadingMore,
    paginationError,
    loadMore,
    retry,
  } = useClosetItems();

  if (status === 'idle') return <p>로그인하면 옷을 고를 수 있어요.</p>;
  if (status === 'loading') return <p>옷을 불러오는 중이에요.</p>;
  if (status === 'error') return <button onClick={retry}>다시 시도</button>;

  return (
    <>
      <p>{totalCount === null ? '전체 수량 확인 중' : `전체 ${totalCount}벌`}</p>
      {items.map((item) => (
        <button key={item.id} disabled={mode === 'demo'} onClick={() => onPick(item.id)}>
          {item.name}
        </button>
      ))}
      {paginationError ? (
        <button onClick={retry}>다시 시도</button>
      ) : hasNextPage ? (
        <button disabled={isLoadingMore} onClick={loadMore}>
          더 불러오기
        </button>
      ) : null}
    </>
  );
}
```

| 반환값                                           | 사용 방법                                                                                                                                                        |
| ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `mode`                                           | `api`는 계정별 서버 조회, `demo`는 인증 설정이 없는 개발 서버의 Mock 조회입니다. 서버 저장에는 `api` 모드의 UUID를 사용하세요.                                   |
| `status`, `error`                                | `idle`은 계정 없음, `loading`은 첫 조회 중, `error`는 첫 조회 실패, `success`는 한 페이지 이상을 확보한 상태입니다.                                              |
| `items`, `garments`                              | `items`는 `ClothingDisplayItem[]`입니다. `garments`의 `Garment[]`에는 UUID와 원본 속성, `version`, 이미지 및 시간이 남습니다. 데모의 `garments`는 비어 있습니다. |
| `totalCount`, `pageCount`, `hasNextPage`         | 마지막 페이지까지 읽으면 고유 UUID 수를 반환합니다. 조회 중인 전체 수량은 `null`입니다. 필터 결과는 소비 화면에서 계산합니다.                                    |
| `loadMore()`, `isLoadingMore`, `paginationError` | 다음 커서를 사용합니다. 같은 커서의 중복 요청을 막고 실패하면 이미 읽은 목록을 계속 표시합니다.                                                                  |
| `refresh()`, `isRefreshing`, `refreshError`      | 새 커서 체인으로 지금까지 열어 본 페이지 수만큼 재조회합니다. 등록·수정·삭제 성공 후 호출하세요. 실패하면 기존 스냅샷을 유지합니다.                              |
| `retry()`                                        | 최초 조회, 다음 페이지, 수동 갱신 중 마지막으로 실패한 작업을 다시 실행합니다.                                                                                   |

`getGarments(options: GarmentListOptions): Promise<GarmentPage>`로 페이지를 직접 조회할 수도 있습니다.

```ts
import { getGarments } from '@/apis/closet';

const page = await getGarments({ userId, signal, limit: 50, cursor });
const nextCursor = page.next_cursor;
```

- 분류 쿼리는 대상 서버가 값과 파라미터를 지원할 때만 전달하세요. `subcategory`는 같은 대분류의 `category`와 함께 사용해야 하며, 커서는 같은 필터로 이어서 요청합니다.
- 옷장 메인은 최대 세 페이지를 자동 조회하고 이후에는 더 불러오기 버튼을 표시합니다. 필터는 받은 전체 목록에 적용하며, 마지막 페이지를 확인한 후에 필터 결과 없음과 전체 수량을 확정합니다.
- 카드에는 만료를 확인한 `items[].imageUrl`을 사용하세요. 원본 사진이 필요하면 `getSignedImageUrl(garment.original_image)`를 사용하세요. 배경 갱신은 이미 읽은 페이지를 순차 재조회하고 UUID·버전이 같은 항목의 사진만 교체합니다. 갱신에 실패하면 카드와 목록은 유지되고 만료된 이미지는 숨겨집니다.
- 계정 전환·로그아웃 시 진행 중인 요청을 취소하고 이전 계정의 응답을 버립니다. 호출 컴포넌트 밖에 원본 의류나 서명 URL을 저장할 필요가 없습니다.

## 작업 2 인수인계

수정 화면에서는 `getGarment(id, { userId, signal })`로 최신 DTO를 조회하고 응답의 `version`을 `expected_version`으로 사용하세요. `attributes`에는 `category`, nullable `subcategory`, `name`, `warmth`, `note`가 남습니다. 일부 구버전에서는 선택 필드가 생략됩니다. 기존 목록을 유지하는 화면에서 수정·삭제했다면 성공 후 `refresh()`를 호출하세요. 상세 화면에서 목록으로 돌아오면 옷장 메인은 마운트 시 새로 조회합니다.

BE #26은 `feat/11-overlap-reject`에 반영됐습니다. BE `main`의 조회 OpenAPI와 FE #68이 가리키는 배포 기록, BE #26의 8개 대분류·36개 소분류에는 차이가 있습니다. 옷장 메인은 공통인 `limit`·`cursor`만 전송합니다. 등록 및 수정에서 쓸 8개·36개 분류, 마이그레이션, 운영 배포 SHA는 백엔드 팀 확인이 필요합니다. [BE #26](https://github.com/My-Fit-Core/My-fit-core-BE/pull/26) · [FE #68](https://github.com/My-Fit-Core/My-Fit-Core-Front/issues/68)

## 모바일 Chromium 재현

Python 3.10 이상과 Playwright, Chromium이 필요합니다. 이 검증은 Vite 개발 서버 두 개에서 실행하며 브라우저가 모의 인증·API·이미지 요청에 응답합니다. 사용하는 주소와 자격 정보는 모두 테스트용입니다.

```sh
# 터미널 1
VITE_API_BASE_URL=http://127.0.0.1:5173/fixture-api \
VITE_SUPABASE_URL=http://127.0.0.1:5173/fixture-auth \
VITE_SUPABASE_PUBLISHABLE_KEY=fixture-key \
npm run dev -- --host 127.0.0.1 --port 5173 --strictPort

# 터미널 2
VITE_API_BASE_URL= VITE_SUPABASE_URL= VITE_SUPABASE_PUBLISHABLE_KEY= \
npm run dev -- --host 127.0.0.1 --port 5175 --strictPort

# 터미널 3
python tests/closet_list_browser.py --chromium /usr/bin/chromium
```

운영 검수는 팀에서 제공한 로그인 설정으로 `npm run dev`를 실행한 후 `/closet`에서 진행하세요. 같은 계정의 의류 UUID·이름·이미지와 끝까지 이어 본 수량, 필터 후 상세 이동과 뒤로가기, 사진 등록 진입을 확인합니다. `/mypage/statistics`에서도 착용 통계의 카드와 상세 이동을 확인합니다.
