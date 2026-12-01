# Issue #16 옷장 컴포넌트 사용법

- 기준: 2026-11-27 사용자 결정 8개 대분류·36개 소분류, Figma 최종 디자인 `2:6`.
- 구현: `src/constants/clothingCategories.ts`, `src/types/clothing.ts`, `src/components/closet/`.
- 데이터는 프론트엔드 UI용이며 실제 백엔드·AI API 응답 계약은 미확정이다.

## 개발 미리보기

`npm run dev` 실행 후 개발 서버 주소의 `/dev/closet-components`에 접속한다. 기본 Vite 포트라면 `http://localhost:5173/dev/closet-components`다. 375px 기준 폭에서 실제 컴포넌트만 나열하며 모바일 브라우저 폭에 따라 줄어든다. 필터 Trigger에서 8개 대분류와 36개 소분류를 직접 탐색하고 선택할 수 있다. 수정 Trigger에서는 임시 선택, 취소, 적용을 확인한다. Disabled 예시에서는 Trigger가 비활성화되어 시트를 열 수 없다. 미리보기 라우트는 `import.meta.env.DEV`에서만 생성되며 프로덕션 빌드에는 포함되지 않는다. 제거할 때는 `src/routes/AppRoutes.tsx`의 개발 전용 라우트와 `ClosetComponentsPreviewPage.tsx`, `src/mocks/clothingPreview.ts`, 미리보기 전용 의류 이미지만 정리한다. 실제 컴포넌트와 카테고리 정의는 유지한다.

## 카테고리와 타입

`CLOTHING_CATEGORIES`가 식별자·한글 표시명·소분류·두께 적용 여부의 단일 데이터 소스다. 대분류는 상의, 하의, 원피스, 아우터, 신발, 가방, 모자, 액세서리 순서다. 가방은 4종, 모자는 5종, 액세서리는 2종이다. 모자·가방·액세서리에는 두께 태그를 표시하지 않는다.

```tsx
import type {
  ClothingCategoryFilter,
  ClothingClassification,
  ClothingItem,
} from '@/types/clothing';

const classification: ClothingClassification = { category: 'hat', subcategory: 'baseball_cap' };
const filter: ClothingCategoryFilter = { kind: 'category', category: 'hat' }; // 모자 전체
const item: ClothingItem = { id: 'example', name: '볼캡', imageUrl: null, classification };
```

`ClothingClassification`은 유효한 대분류·소분류 쌍만 허용한다. `ClothingCategoryFilter`의 `{kind:'all'}`과 `{kind:'category', category:'hat'}`는 각각 전체 카테고리와 모자 전체 필터다. 이 필터 전용 값은 실제 의류 저장 분류에 넣지 않는다.

## 컴포넌트 Props와 예시

```tsx
import CategoryFilterTrigger from '@/components/closet/CategoryFilterTrigger';
import CategoryBottomSheet from '@/components/closet/CategoryBottomSheet';
import CategoryRow from '@/components/closet/CategoryRow';
import ClosetEmptyState from '@/components/closet/ClosetEmptyState';
import ClosetItemCard from '@/components/closet/ClosetItemCard';

<ClosetItemCard item={item} onOpen={(id) => openDetail(id)} />;
<ClosetItemCard
  item={item}
  mode="select"
  selected={isSelected}
  onToggleSelect={(id) => toggleItem(id)}
/>;
<ClosetItemCard item={item} mode="display" />;

<CategoryFilterTrigger value={filter} onOpen={() => openCategorySheet()} />;
<CategoryBottomSheet
  mode="filter"
  open={isOpen}
  value={filter}
  onChange={setFilter}
  onClose={() => setIsOpen(false)}
/>;
<CategoryBottomSheet
  mode="edit"
  open={isEditOpen}
  value={classification}
  onApply={setClassification}
  onClose={() => setIsEditOpen(false)}
/>;
<CategoryRow label="모자 전체" state="selected" onClick={() => selectCategory(filter)} />;
<CategoryRow label="모자" state="drilldown" onClick={() => openHatSubcategories()} />;
<CategoryRow label="볼캡" state="default" onClick={() => selectSubcategory(classification)} />;

<ClosetEmptyState onRegister={() => openRegistration()} />;
```

예시의 `openDetail`, `toggleItem` 등은 사용 페이지에서 제공하는 콜백이다. 컴포넌트는 API 요청이나 라우트 이동을 직접 수행하지 않는다. `ClosetItemCard` 기본 조회에는 체크가 없고, 선택 모드에서 `selected=true`일 때만 체크가 나온다. `ClosetEmptyState`는 옷장 전체가 비었을 때 사용한다. 필터 결과 0건은 별도 화면 상태로 처리한다. 모든 CTA는 현재 공통 `Button` 규격을 따른다.

`CategoryBottomSheet`의 `mode="filter"`는 전체·대분류 전체·소분류 선택을 즉시 `onChange`로 확정하고 닫는다. `mode="edit"`는 유효한 소분류만 임시 선택하며 `onApply` 전에는 외부 `value`를 바꾸지 않는다. 닫기·Escape·바깥 클릭은 임시 선택을 취소한다. 다시 열면 외부 확정값이 체크된 상태로 시작한다. 브라우저 네이티브 `<dialog>`로 모달 포커스와 배경 차단을 처리하며 OS 제스처 표시를 별도로 렌더링하지 않는다.

## Figma 근거와 후속 범위

- 구현 원본: ClosetItemCard `1039:19987`, CategoryFilterTrigger `1039:19985`, CategoryRow `587:10687`·`587:10689`·`587:10694`, ClosetEmptyState `1039:19986`.
- 닫기 글리프는 25px이며 터치 영역은 44×44px이다. [필터 닫기 `1083:15359`](https://www.figma.com/design/XhhPLJSwkdCMAJgzqFLELf/마피코?node-id=1083-15359) · [편집 닫기 `1083:15417`](https://www.figma.com/design/XhhPLJSwkdCMAJgzqFLELf/마피코?node-id=1083-15417)
- 최신 분류 원본: 최상위 필터 `1083:14300`, 편집 `787:12842`; 상의 `1083:14336`·`1083:14366`, 하의 `1083:14395`·`1083:14421`, 원피스 `1083:14446`·`1083:14466`, 아우터 `1083:14485`·`1083:14511`, 신발 `1083:14536`·`1083:14564`, 가방 `1083:14591`·`1083:14615`, 액세서리 `1083:14638`·`1083:14660`, 모자 `1134:16510`·`1134:16523`.
- 사용 화면: 옷장 `1134:16823`, 갤러리 `1134:16895`, AI 검수 `1134:16967`, 정보 수정 `1134:17004`; 두께 QA `1084:18341`.
- 옷장 메인·AI 검수 페이지·실제 API 매핑은 후속 Issue다. 착용 아이템 선택 페이지 담당자에게 본 문서의 타입과 카드 Props를 전달한다.

Figma가 제공한 카드 이미지 자리표시 SVG는 경로가 비어 있어 브라우저에서 깨진 이미지로 표시됐다. 원본 참조 화면에는 안내 문구가 보이므로 현재는 `이미지 슬롯` 문구만 표시한다. 유효한 자리표시 원본이 제공되면 해당 아이콘을 추가 확인한다.

## 개별 의류 상세·수정·삭제

이 기능은 [이슈 #38](https://github.com/My-Fit-Core/My-Fit-Core-Front/issues/38)과 CLO-005에 해당한다. 독립 검증 기준은 선행 옷장 등록 흐름이 통합된 `e0715e2fba1baaed96ed6eb486ac49090d0501dc`다.

| 확인 경로                         | 재현 방법                                                                              |
| --------------------------------- | -------------------------------------------------------------------------------------- |
| `/closet/mock-striped-shirt`      | 옷장 카드에서 상세 진입, 누끼 확인, 원본 누락 안내 확인, 삭제 확인창 취소              |
| `/closet/mock-striped-shirt/edit` | 초기값 확인, 카테고리 임시 선택 및 적용, 두께·비고 편집, 저장 또는 뒤로 가기           |
| `/closet/missing-item`            | 존재하지 않는 의류의 안내와 옷장 복귀                                                  |
| `/closet/add`                     | 사진 선택 → 분석 → 일부 검출 제외 → 저장 → 새 의류 상세에서 원본 보기와 누끼 보기 전환 |
| `/closet/add?mock=error`          | 분석 실패 후 같은 사진으로 다시 분석                                                   |
| `/closet/add?mock=save-error`     | 저장 실패 후 검수값을 확인하고 저장 재시도, 저장한 의류의 원본 보기                    |

목록은 `ClosetItemCard`의 `browse` 모드로 ID를 전달한다. 수정 화면은 `CategoryFilterTrigger`와 카테고리 시트의 `edit` 모드를 사용한다. 시트 적용은 편집 폼에 반영된다. 최종 저장에서 공용 Mock의 한 항목을 같은 순서와 ID로 갱신한다. 이름과 비고는 앞뒤 공백을 정리하고, 미입력 비고와 두께 미지원 카테고리의 두께는 저장 항목에서 제거한다. 두께를 지원하는 기존 항목에 값이 없으면 편집 초기값은 검수와 같은 `보통`이다.

사진 선택과 검수 사이에는 등록 라우트의 메모리에서 선택한 `File`을 공유한다. 검수에서 확정한 항목은 모두 그 파일을 참조하며, `imageUrl`은 누끼 이미지용으로 유지한다. 원본 보기의 Object URL은 이미지가 마운트될 때 만들고, 보기 전환이나 페이지 이동 시 해제한다. 같은 원본을 참조하는 다른 의류는 계속 원본을 열 수 있다. 새로고침 시 Mock은 초기 의류 목록으로 돌아간다.

### Figma 구현 및 임시 결정

| 화면 노드   | 적용 내용                                                                                                               |
| ----------- | ----------------------------------------------------------------------------------------------------------------------- |
| `793:13332` | 375px에서 335×260px 이미지, 정보 행, 뒤로 가기, 삭제 및 수정 CTA. `PhotoModeTabs` 원본 `792:13338`은 이미지 아래에 배치 |
| `879:3576`  | 이 프레임의 어두운 배경과 `ConfirmationDialog` 원본 `792:13341`의 중앙 배치를 사용. 문구는 옷장에서의 삭제를 안내       |
| `794:13358` | 130×154px 미리보기, `TextField`, 카테고리 트리거, `StyleTag` 두께 선택, 여러 줄 비고, 저장 CTA                          |
| `795:13409` | 기존 편집 시트의 대분류 목록과 닫기 동작 재사용. 확정 분류가 있는 경우 그 대분류의 소분류 목록부터 열림                 |
| `795:13553` | 기존 편집 시트의 소분류 선택 표시와 적용 버튼 재사용                                                                    |

`CategoryFilterTrigger` 원본 `587:10698`은 조회가 막혔으며, 수정 화면 인스턴스 `883:13862`와 참조 인스턴스 `1039:19985`를 비교했다. 상세·수정의 상단 영역은 #29 병합 전 옷장 화면에서만 쓰이는 구성이다. 공통 레이아웃 통합 시 옷장 메인의 NavBar와 상세·수정 화면의 뒤로 가기·삭제 액션, 공통 여백 중복을 확인해야 한다.

### 독립 검증

Chromium 156의 320×568과 375×812에서 상세·수정·삭제, 빈 상태, 직접 진입과 새로고침, 일반 등록, 분석·저장 실패 후 재시도, 검수 취소, 0벌·미확정 분류의 저장 차단을 확인했다. 같은 원본을 쓰는 항목에 동일한 `File` 참조가 들어가며, 한 항목을 삭제한 후에도 다른 항목의 원본이 열렸다. 사진 전환 키보드 조작과 대화상자 취소 후 포커스 복귀를 확인했다. 작은 키보드 영역은 뷰포트 높이를 줄여 검증했다.
