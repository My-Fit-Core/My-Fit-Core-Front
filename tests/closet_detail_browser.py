"""Exercise the garment HTTP contract using the Vite servers documented in closet-detail-api.md."""

import argparse
import re
from collections import defaultdict, deque
from copy import deepcopy
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import expect, sync_playwright

from closet_list_browser import ACCOUNT_A, ACCOUNT_B, Fixture, asset, cards, garment, label, page_of

FIRST = garment(1)["id"]
SECOND = garment(2)["id"]
MOCK = "/closet/mock-striped-shirt"
ERROR_CODES = {
    401: "INVALID_ACCESS_TOKEN",
    404: "GARMENT_NOT_FOUND",
    409: "IDEMPOTENCY_CONFLICT",
    422: "VALIDATION_ERROR",
    429: "RATE_LIMITED",
    503: "SERVICE_UNAVAILABLE",
}


class Wardrobe(Fixture):
    def __init__(self, page, url):
        self.url = url
        self.records = {
            ACCOUNT_A: {
                FIRST: {
                    **garment(1, subcategory="shirt", version=7, name="서버 셔츠",
                              warmth="warm", note="봄 메모"),
                    "image": asset("cutout"),
                    "original_image": asset("original"),
                },
                SECOND: garment(2, category="bottom", subcategory="jeans", name="서버 데님"),
            },
            ACCOUNT_B: {
                FIRST: garment(1, subcategory="knit", version=5, name="다른 계정 니트"),
            },
        }
        self.reads = []
        self.image_requests = []
        self.patches = []
        self.deletions = []
        self.reports = []
        self.get_plan = defaultdict(deque)
        self.patch_plan = deque()
        self.delete_plan = deque()
        self.held_mutation = None
        self.receipts = set()
        super().__init__(page, self.listing)

    def listing(self, account, cursor):
        assert cursor is None
        return page_of(*self.records[account].values())

    def open(self, path="/closet", garment_id=None):
        if garment_id:
            path = f"/closet/{garment_id}{path}"
        self.page.goto(self.url + path)

    def edit(self, garment_id=FIRST):
        self.open("/edit", garment_id)

    def open_detail(self, garment_id=FIRST):
        self.open("", garment_id)

    @staticmethod
    def error(route, status, code=None):
        route.fulfill(status=status, json={
            "error": {"code": code or ERROR_CODES[status], "retryable": status >= 500}
        }, headers={"Retry-After": "1"} if status == 429 else {})

    def api(self, route):
        request = route.request
        url = urlsplit(request.url)
        path = url.path.removeprefix("/fixture-api")
        token = request.headers.get("authorization")
        if path.startswith("/image/"):
            self.image_requests.append(path)
            super().api(route)
            return
        if path == "/aesthetics":
            super().api(route)
            return
        assert token and token.startswith("Bearer fixture-"), (request.method, path)
        account = ACCOUNT_B if ACCOUNT_B in token else ACCOUNT_A
        if path == "/closet/statistics":
            assert parse_qs(url.query) == {"report": ["wear_30d"]}
            self.reports.append(account)
            self.report(route, account)
        elif path.startswith("/garments/"):
            assert not url.query
            garment_id = path.removeprefix("/garments/")
            assert garment_id in (FIRST, SECOND), path
            if request.method == "GET":
                self.read(route, account, garment_id)
            elif request.method == "PATCH":
                self.patch(route, account, garment_id)
            else:
                assert request.method == "DELETE"
                self.delete(route, account, garment_id)
        else:
            super().api(route)

    def report(self, route, account):
        groups = {}
        for category in ("top", "bottom"):
            records = [x for x in self.records[account].values()
                       if x["attributes"]["category"] == category]
            groups[category] = {
                "registered_count": len(records),
                "most_worn": [
                    {**x["attributes"], "garment_id": x["id"], "image": x.get("image"),
                     "wear_count": 2}
                    for x in records
                ],
                "least_worn": [],
            }
        route.fulfill(json={
            "period": {"start_date": "2026-11-12", "end_date": "2026-12-11"}, **groups,
        })

    def read(self, route, account, garment_id):
        self.reads.append((account, garment_id))
        plan = self.get_plan[account, garment_id]
        result = plan.popleft() if plan else self.records[account].get(garment_id)
        if result == "hold":
            self.held_read = route
        elif isinstance(result, int) or result is None:
            self.error(route, result or 404)
        else:
            route.fulfill(json=result)

    def patch(self, route, account, garment_id):
        body = route.request.post_data_json
        assert set(body) == {"expected_version", "attributes"}
        assert body["attributes"] and set(body["attributes"]) <= {
            "name", "category", "subcategory", "warmth", "note",
        }
        self.patches.append((account, garment_id, body))
        plan = self.patch_plan.popleft() if self.patch_plan else None
        if isinstance(plan, int):
            self.error(route, plan)
        elif plan == "drop":
            route.abort()
        elif plan == "hold":
            self.held_mutation = route
        else:
            record = self.records[account].get(garment_id)
            if not record:
                self.error(route, 404)
                return
            if body["expected_version"] != record["version"]:
                self.error(route, 409, "VERSION_CONFLICT")
                return
            record["attributes"].update(body["attributes"])
            record["version"] += 1
            if plan == "apply-drop":
                route.abort()
            elif plan == "apply-503":
                self.error(route, 503)
            else:
                route.fulfill(json=record)

    def delete(self, route, account, garment_id):
        key = route.request.headers.get("idempotency-key")
        assert key and re.fullmatch(r"[A-Za-z0-9._:-]{8,128}", key)
        assert route.request.post_data is None
        self.deletions.append((account, garment_id, key))
        plan = self.delete_plan.popleft() if self.delete_plan else None
        if isinstance(plan, int):
            self.error(route, plan)
        elif plan == "hold":
            self.held_mutation = route
        elif plan == "malformed":
            other_id = SECOND if garment_id == FIRST else FIRST
            route.fulfill(status=202, json={"id": other_id, "status": "deletion_pending"})
        else:
            self.accept_delete(route, account, garment_id, key, drop=plan == "apply-drop")

    def accept_delete(self, route, account, garment_id, key, drop=False):
        receipt = (account, garment_id, key)
        if receipt not in self.receipts:
            if self.records[account].pop(garment_id, None) is None:
                self.error(route, 404)
                return
            self.receipts.add(receipt)
        if drop:
            route.abort()
        else:
            route.fulfill(status=202, json={"id": garment_id, "status": "deletion_pending"})

    def expect_patch(self, version, **attributes):
        assert self.patches[-1] == (
            ACCOUNT_A, FIRST, {"expected_version": version, "attributes": attributes}
        ), self.patches


def name_field(page):
    return page.get_by_label("이름", exact=True)


def note_field(page):
    return page.get_by_label("비고 (선택)", exact=True)


def save(page):
    label(page, "저장하기").click()


def open_delete(page):
    label(page, "삭제").click()
    expect(page.get_by_role("dialog", name="이 옷을 삭제할까요?")).to_be_visible()


def confirm_delete(page):
    label(page, "삭제하기").click()


def select_category(page, current, category, subcategory):
    label(page, current).click()
    back = label(page, "대분류 목록으로 돌아가기")
    if back.is_visible():
        back.click()
    label(page, category).click()
    label(page, subcategory).click()
    label(page, "적용하기").click()


def expect_no_overflow(page):
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")


def detail_screen(page):
    # The URL can change before React replaces the list and the detail GET completes.
    heading = page.get_by_role("heading", name="의류 상세 정보", exact=True)
    screen = page.get_by_role("main").filter(has=heading)
    expect(screen).to_be_visible()
    return screen


def verify_detail_and_edit(page, url):
    f = Wardrobe(page, url)
    path = "/closet?category=top&subcategory=shirt"
    detail_url = url + "/closet/" + FIRST
    f.open(path)
    expect(cards(page)).to_have_count(1)
    f.get_plan[ACCOUNT_A, FIRST].append("hold")
    with page.expect_request(
        lambda req: req.method == "GET" and req.url == url + "/fixture-api/garments/" + FIRST
    ):
        label(page, "서버 셔츠 상세 보기").click()
        expect(page).to_have_url(detail_url)
    expect(page.get_by_role("main").get_by_text("의류 정보를 불러오는 중이에요.")).to_be_visible()
    f.held_read.fulfill(json=f.records[ACCOUNT_A][FIRST])

    detail = detail_screen(page)
    info = detail.locator("dl")
    for value in ("서버 셔츠", "상의 > 셔츠", "두꺼움", "봄 메모"):
        expect(info.get_by_text(value, exact=True)).to_be_visible()
    expect(detail.get_by_role("img", name="누끼 이미지")).to_be_visible()
    expect(detail.get_by_role("img", name="원본 사진")).to_have_count(0)
    expect(detail.get_by_text("색상", exact=True)).to_have_count(0)
    assert "/image/original" not in f.image_requests
    expect_no_overflow(page)

    label(detail, "수정하기").click()
    expect(name_field(page)).to_have_value("서버 셔츠")
    name_field(page).fill("수정 셔츠")
    f.patch_plan.append("hold")
    with page.expect_request(lambda req: req.method == "PATCH"):
        page.locator("form").evaluate("(form) => { form.requestSubmit(); form.requestSubmit(); }")
    expect(label(page, "저장 결과 확인 중…")).to_be_disabled()
    assert len(f.patches) == 1
    f.expect_patch(7, name="수정 셔츠")
    record = f.records[ACCOUNT_A][FIRST]
    record["attributes"]["name"] = "수정 셔츠"
    record["version"] += 1
    f.held_mutation.fulfill(json=record)
    expect(info.get_by_text("수정 셔츠", exact=True)).to_be_visible()
    assert f.reads.count((ACCOUNT_A, FIRST)) == 3
    for value in ("상의 > 셔츠", "두꺼움", "봄 메모"):
        expect(info.get_by_text(value, exact=True)).to_be_visible()

    label(detail, "수정하기").click()
    save(page)
    expect(page).to_have_url(detail_url)
    label(detail, "수정하기").click()
    name_field(page).fill("취소할 이름")
    label(page, "뒤로 가기").click()
    expect(info.get_by_text("수정 셔츠", exact=True)).to_be_visible()
    label(detail, "수정하기").click()
    note_field(page).fill("브라우저 뒤로가기로 폐기")
    page.go_back()
    expect(info.get_by_text("봄 메모", exact=True)).to_be_visible()
    assert len(f.patches) == 1

    label(page, "뒤로 가기").click()
    expect(page).to_have_url(url + path)
    expect(label(page, "수정 셔츠 상세 보기")).to_be_visible()
    expect(page.get_by_text("필터 결과 1벌, 옷장 전체 2벌")).to_have_count(1)


def verify_categories(page, url):
    f = Wardrobe(page, url)
    path = "/closet?category=top"
    f.open(path)
    label(page, "서버 셔츠 상세 보기").click()
    detail = detail_screen(page)
    info = detail.locator("dl")
    label(detail, "수정하기").click()
    select_category(page, "상의 > 셔츠", "아우터", "가디건")
    expect(label(page, "두꺼움")).to_have_attribute("aria-pressed", "true")
    note_field(page).fill("")
    save(page)
    expect(info.get_by_text("아우터 > 가디건", exact=True)).to_be_visible()
    f.expect_patch(7, category="outerwear", subcategory="cardigan", note=None)

    label(page, "수정하기").click()
    select_category(page, "아우터 > 가디건", "모자", "비니")
    expect(label(page, "보통")).to_have_count(0)
    f.patch_plan.append(422)  # Older deployment rejects hat/beanie without changing the draft.
    save(page)
    expect(page.get_by_role("status")).to_contain_text("입력값")
    expect(label(page, "모자 > 비니")).to_be_visible()
    expect(name_field(page)).to_have_value("서버 셔츠")
    save(page)
    expect(info.get_by_text("모자 > 비니", exact=True)).to_be_visible()
    f.expect_patch(8, category="hat", subcategory="beanie", warmth=None)
    assert f.patches[-1] == f.patches[-2]

    label(page, "뒤로 가기").click()
    expect(page).to_have_url(url + path)
    expect(page.get_by_text("필터 결과 0벌, 옷장 전체 2벌")).to_have_count(1)
    expect(label(page, "서버 셔츠 상세 보기")).to_have_count(0)
    f.open()
    card = label(page, "서버 셔츠 상세 보기")
    expect(card.get_by_text("모자 > 비니", exact=True)).to_be_visible()

    card.click()
    label(detail, "수정하기").click()
    select_category(page, "모자 > 비니", "가방", "백팩")
    expect(label(page, "얇음")).to_have_count(0)
    save(page)
    expect(info.get_by_text("가방 > 백팩", exact=True)).to_be_visible()
    f.expect_patch(9, category="bag", subcategory="backpack")

    label(page, "수정하기").click()
    select_category(page, "가방 > 백팩", "상의", "셔츠")
    expect(label(page, "보통")).to_have_attribute("aria-pressed", "true")
    save(page)
    expect(info.get_by_text("보통", exact=True)).to_be_visible()
    f.expect_patch(10, category="top", subcategory="shirt", warmth="normal")

    label(page, "수정하기").click()
    select_category(page, "상의 > 셔츠", "상의", "블라우스")
    label(page, "얇음").click()
    save(page)
    expect(info.get_by_text("얇음", exact=True)).to_be_visible()
    f.expect_patch(11, subcategory="blouse", warmth="thin")

    label(page, "수정하기").click()
    label(page, "두꺼움").click()
    save(page)
    expect(info.get_by_text("두꺼움", exact=True)).to_be_visible()
    f.expect_patch(12, warmth="warm")


def verify_sparse_and_validation(page, url):
    f = Wardrobe(page, url)
    f.records[ACCOUNT_A][FIRST] = garment(1, subcategory="retired", name=None, warmth=None)
    f.records[ACCOUNT_A][SECOND] = garment(2, category="__proto__", name=" ")
    f.open()
    expect(label(page, "미확정 상세 보기")).to_be_visible()
    label(page, "미확정 상세 보기").click()
    detail = detail_screen(page)
    info = detail.locator("dl")
    expect(info.get_by_text("미확정", exact=True)).to_have_count(2)
    expect(info.get_by_text("두께", exact=True)).to_have_count(0)

    f.open_detail()
    expect(info.get_by_text("상의", exact=True)).to_have_count(2)
    expect(info.get_by_text("retired", exact=False)).to_have_count(0)
    expect(info.get_by_text("미설정", exact=True)).to_be_visible()
    expect(detail.get_by_text("등록된 누끼 이미지가 없어요", exact=True)).to_be_visible()
    expect(info.get_by_text("등록된 메모가 없어요", exact=True)).to_be_visible()
    label(page, "수정하기").click()
    expect(name_field(page)).to_have_value("")
    expect(name_field(page)).to_have_attribute("placeholder", "상의")
    expect(label(page, "저장하기")).to_be_disabled()
    select_category(page, "상의 전체", "상의", "셔츠")
    expect(label(page, "저장하기")).to_be_enabled()
    name_field(page).fill("  ")
    expect(label(page, "저장하기")).to_be_enabled()
    name_field(page).fill("")
    note_field(page).fill("이름 없이 수정한 비고")
    save(page)
    expect(info.get_by_text("이름 없이 수정한 비고", exact=True)).to_be_visible()
    f.expect_patch(1, subcategory="shirt", note="이름 없이 수정한 비고")
    assert f.records[ACCOUNT_A][FIRST]["attributes"]["name"] is None

    label(page, "수정하기").click()
    expect(name_field(page)).to_have_value("")
    expect(name_field(page)).to_have_attribute("placeholder", "셔츠")
    name_field(page).fill("👕" * 41)
    expect(page.get_by_text("이름을 40자 이하로 입력해 주세요.")).to_be_visible()
    name_field(page).fill("👕" * 40)
    note_field(page).fill("옷" * 1001)
    expect(page.get_by_text("비고를 1,000자 이하로 입력해 주세요.")).to_be_visible()
    expect(label(page, "저장하기")).to_be_disabled()
    note_field(page).fill("👕" * 1000)
    expect(label(page, "저장하기")).to_be_enabled()
    assert len(f.patches) == 1
    expect_no_overflow(page)
    save(page)
    expect(info.get_by_text("미설정", exact=True)).to_be_visible()
    f.expect_patch(2, name="👕" * 40, note="👕" * 1000)

    label(page, "수정하기").click()
    expect(name_field(page)).to_have_value("👕" * 40)
    for blank_name in ("", "  "):
        name_field(page).fill(blank_name)
        expect(label(page, "저장하기")).to_be_disabled()
    assert len(f.patches) == 2


def verify_conflict(page, url):
    f = Wardrobe(page, url)
    f.edit()
    name_field(page).fill("내 이름 변경")
    record = f.records[ACCOUNT_A][FIRST]
    record["version"] = 8
    record["attributes"].update(name="다른 화면의 이름", note="다른 화면의 비고")
    save(page)
    expect(page.get_by_role("alert")).to_contain_text("다른 변경이 먼저 저장됐어요")
    expect(name_field(page)).to_have_value("내 이름 변경")
    expect(note_field(page)).to_have_value("봄 메모")
    expect(page.get_by_text("다른 화면의 이름", exact=True)).to_be_visible()
    expect(page.get_by_text("다른 화면의 비고", exact=True)).to_be_visible()
    expect(label(page, "저장하기")).to_be_disabled()
    f.expect_patch(7, name="내 이름 변경")
    label(page, "최신 정보 확인").click()
    expect(note_field(page)).to_have_value("다른 화면의 비고")
    assert len(f.patches) == 1
    save(page)
    expect(detail_screen(page).locator("dl").get_by_text("내 이름 변경", exact=True)).to_be_visible()
    f.expect_patch(8, name="내 이름 변경")


def verify_uncertain_patch(page, url):
    f = Wardrobe(page, url)
    for i, response in enumerate(("apply-drop", "apply-503"), start=7):
        f.edit()
        value = f"서버에 저장된 이름 {i}"
        name_field(page).fill(value)
        f.patch_plan.append(response)
        reads_before = len(f.reads)
        save(page)
        expect(detail_screen(page).locator("dl").get_by_text(value, exact=True)).to_be_visible()
        assert len(f.reads) == reads_before + 2
        f.expect_patch(i, name=value)
    assert len(f.patches) == 2

    f.edit()
    name_field(page).fill("서버 확인 후 재시도")
    f.patch_plan.append("drop")
    f.get_plan[ACCOUNT_A, FIRST].append(503)
    save(page)
    expect(page.get_by_role("alert")).to_contain_text("저장 결과를 확인하지 못했어요")
    expect(name_field(page)).to_have_value("서버 확인 후 재시도")
    expect(label(page, "저장하기")).to_be_disabled()
    assert len(f.patches) == 3
    label(page, "서버 정보 다시 확인").click()
    expect(page.get_by_role("status")).to_contain_text("변경사항을 확인하지 못했어요")
    assert len(f.patches) == 3
    save(page)
    expect(detail_screen(page).locator("dl").get_by_text("서버 확인 후 재시도", exact=True)).to_be_visible()
    assert len(f.patches) == 4
    f.expect_patch(9, name="서버 확인 후 재시도")


def verify_delete(page, url):
    f = Wardrobe(page, url)
    path = "/closet?category=top"
    f.open(path)
    label(page, "서버 셔츠 상세 보기").click()
    open_delete(page)
    expect_no_overflow(page)
    label(page, "취소").click()
    expect(page.get_by_role("dialog")).to_have_count(0)
    assert not f.deletions

    f.delete_plan.append("hold")
    open_delete(page)
    with page.expect_request(lambda req: req.method == "DELETE"):
        label(page, "삭제하기").evaluate("(button) => { button.click(); button.click(); }")
    expect(label(page, "삭제 중…")).to_be_disabled()
    expect(label(page, "취소")).to_be_disabled()
    page.keyboard.press("Escape")
    expect(page.get_by_role("dialog")).to_be_visible()
    assert len(f.deletions) == 1
    f.accept_delete(f.held_mutation, *f.deletions[0])
    expect(page).to_have_url(url + path)
    expect(page.get_by_text("필터 결과 0벌, 옷장 전체 1벌")).to_have_count(1)
    expect(label(page, "서버 셔츠 상세 보기")).to_have_count(0)
    assert len(f.calls) == 2
    f.open_detail()
    expect(page.get_by_text("의류를 찾을 수 없어요.")).to_be_visible()


def verify_delete_retry(page, url):
    f = Wardrobe(page, url)
    f.open_detail()
    open_delete(page)
    f.delete_plan.extend(("apply-drop", 404))
    confirm_delete(page)
    expect(page.get_by_role("alert")).to_contain_text("삭제 결과를 확인하지 못했어요")
    label(page, "취소").click()
    open_delete(page)
    confirm_delete(page)
    expect(page.get_by_role("alert")).to_contain_text("이전 삭제 요청이 처리됐는지")
    confirm_delete(page)
    expect(page).to_have_url(url + "/closet")
    expect(label(page, "전체 카테고리 (총 1벌)")).to_be_visible()
    assert len(f.deletions) == 3 and f.deletions[0] == f.deletions[1] == f.deletions[2]

    label(page, "서버 데님 상세 보기").click()
    open_delete(page)
    for status, text in ((404, "찾을 수 없거나"), (409, "충돌"), (422, "받아들이지"),
                         (429, "요청이 많아요"), (503, "결과를 확인하지"), ("malformed", "결과를 확인하지")):
        f.delete_plan.append(status)
        confirm_delete(page)
        expect(page.get_by_role("alert")).to_contain_text(text)
        expect(page).to_have_url(url + "/closet/" + SECOND)
    assert f.deletions[3][2] != f.deletions[0][2]
    assert all(entry == f.deletions[3] for entry in f.deletions[4:])
    confirm_delete(page)
    expect(page.get_by_text("옷장이 아직 비어 있어요")).to_be_visible()


def verify_report(page, url):
    f = Wardrobe(page, url)
    f.open("/mypage/statistics")
    label(page, "서버 셔츠 상세 보기, 2회 착용").click()
    label(page, "수정하기").click()
    name_field(page).fill("통계 이름 변경")
    save(page)
    expect(detail_screen(page).locator("dl").get_by_text("통계 이름 변경", exact=True)).to_be_visible()
    label(page, "뒤로 가기").click()
    expect(page).to_have_url(url + "/mypage/statistics")
    label(page, "통계 이름 변경 상세 보기, 2회 착용").click()
    open_delete(page)
    confirm_delete(page)
    expect(page).to_have_url(url + "/mypage/statistics")
    expect(label(page, "서버 데님 상세 보기, 2회 착용")).to_be_visible()
    expect(label(page, "통계 이름 변경 상세 보기, 2회 착용")).to_have_count(0)
    assert f.reports == [ACCOUNT_A] * 3


def verify_images(page, url):
    f = Wardrobe(page, url)
    page.clock.install()
    record = f.records[ACCOUNT_A][FIRST]
    record["image"] = asset("expires", 12)
    record["original_image"] = asset("original-expires", -60)
    f.edit()
    image = page.get_by_role("img", name="누끼 이미지")
    expect(image).to_have_attribute("src", "/fixture-api/image/expires")
    assert f.reads == [(ACCOUNT_A, FIRST)]
    name_field(page).fill("만료 시에도 편집 보존")
    record["version"] = 8
    record["image"] = asset("renewed", 40)
    record["attributes"]["note"] = "갱신 뒤 서버 비고"
    page.clock.fast_forward(13_000)
    expect(image).to_have_attribute("src", "/fixture-api/image/renewed")
    expect(name_field(page)).to_have_value("만료 시에도 편집 보존")
    expect(note_field(page)).to_have_value("봄 메모")

    f.get_plan[ACCOUNT_A, FIRST].append(503)
    page.clock.fast_forward(42_000)
    expect(page.get_by_text("등록된 누끼 이미지가 없어요")).to_be_visible()
    expect(name_field(page)).to_have_value("만료 시에도 편집 보존")
    page.clock.fast_forward(60_000)
    assert len(f.reads) == 3
    assert "/image/original-expires" not in f.image_requests
    save(page)
    f.expect_patch(7, name="만료 시에도 편집 보존")
    expect(page.get_by_role("alert")).to_contain_text("다른 변경이 먼저 저장됐어요")


def verify_errors(page, url):
    f = Wardrobe(page, url)
    f.open(MOCK)
    expect(page.get_by_role("heading", name="의류를 찾을 수 없어요")).to_be_visible()
    f.open(MOCK + "/edit")
    expect(page.get_by_role("heading", name="의류를 찾을 수 없어요")).to_be_visible()
    assert not f.reads and not f.patches and not f.deletions

    f.get_plan[ACCOUNT_A, FIRST].extend((429, 503))
    f.open_detail()
    expect(page.get_by_role("alert")).to_contain_text("요청이 많아요")
    label(page, "다시 시도").click()
    expect(page.get_by_role("alert")).to_contain_text("불러오지 못했어요")
    label(page, "다시 시도").click()
    label(page, "수정하기").click()
    name_field(page).fill("실패 시 유지할 이름")
    for statuses, message in (((404,), "찾을 수 없거나"), ((429,), "요청이 많아요"),
                              ((401, 401), "다시 로그인")):
        f.patch_plan.extend(statuses)
        save(page)
        expect(page.get_by_role("status")).to_contain_text(message)
        expect(name_field(page)).to_have_value("실패 시 유지할 이름")
    assert f.refresh_calls == 1
    f.get_plan[ACCOUNT_A, FIRST].extend((401, 401))
    f.open_detail()
    expect(label(page, "다시 로그인")).to_be_visible()
    label(page, "다시 로그인").click()
    expect(page).to_have_url(url + "/login?oauth=reauth")


def switch_account(page):
    page.evaluate(
        """async () => {
            const {auth} = await import('/src/services/auth.ts');
            await auth.signInWithPassword({email:'fixture@example.test',password:'synthetic'});
        }"""
    )


def verify_account_read(page, url):
    f = Wardrobe(page, url)
    old_record = deepcopy(f.records[ACCOUNT_A][FIRST])
    f.get_plan[ACCOUNT_A, FIRST].append("hold")
    with page.expect_request(lambda req: req.url.endswith("/garments/" + FIRST)):
        f.open_detail()
    expect(page.get_by_text("의류 정보를 불러오는 중이에요.")).to_be_visible()
    switch_account(page)
    expect(detail_screen(page).locator("dl").get_by_text("다른 계정 니트", exact=True)).to_be_visible()
    f.held_read.fulfill(json=old_record)
    expect(page.get_by_text("서버 셔츠", exact=True)).to_have_count(0)
    assert f.reads == [(ACCOUNT_A, FIRST), (ACCOUNT_B, FIRST)]


def verify_account_mutations(page, url):
    f = Wardrobe(page, url)
    f.open_detail()
    open_delete(page)
    f.delete_plan.append(429)
    confirm_delete(page)
    expect(page.get_by_role("alert")).to_contain_text("요청이 많아요")
    label(page, "취소").click()
    label(page, "수정하기").click()
    f.patch_plan.append("hold")
    name_field(page).fill("이전 계정 편집")
    save(page)
    expect(label(page, "저장 결과 확인 중…")).to_be_disabled()
    first_request = f.held_mutation
    switch_account(page)
    expect(name_field(page)).to_have_value("다른 계정 니트")
    record = deepcopy(f.records[ACCOUNT_A][FIRST])
    record["attributes"]["name"] = "이전 계정 편집"
    record["version"] = 8
    first_request.fulfill(json=record)
    expect(name_field(page)).to_have_value("다른 계정 니트")
    expect(page).to_have_url(url + "/closet/" + FIRST + "/edit")
    assert len(f.patches) == 1 and f.patches[0][0] == ACCOUNT_A

    label(page, "뒤로 가기").click()
    expect(detail_screen(page).locator("dl").get_by_text("다른 계정 니트", exact=True)).to_be_visible()
    open_delete(page)
    f.delete_plan.append("hold")
    confirm_delete(page)
    expect(label(page, "삭제 중…")).to_be_disabled()
    page.evaluate("async () => (await import('/src/services/auth.ts')).auth.signOut({scope:'local'})")
    expect(page).to_have_url(url + "/login")
    f.accept_delete(f.held_mutation, *f.deletions[1])
    expect(page).to_have_url(url + "/login")
    expect(page.get_by_text("다른 계정 니트", exact=True)).to_have_count(0)
    assert [(account, garment_id) for account, garment_id, _ in f.deletions] == [
        (ACCOUNT_A, FIRST), (ACCOUNT_B, FIRST),
    ]
    assert f.deletions[0][2] != f.deletions[1][2]


def verify_demo(page, url):
    requests = []
    page.route("**/garments*", lambda route: (requests.append(route.request.url), route.abort()))
    page.goto(url + "/closet")
    expect(label(page, "전체 카테고리 (총 4벌)")).to_be_visible()
    label(page, "스트라이프 셔츠 상세 보기").click()
    detail = detail_screen(page)
    info = detail.locator("dl")
    expect(info.get_by_text("스트라이프 셔츠", exact=True)).to_be_visible()
    label(detail, "수정하기").click()
    name_field(page).fill("데모 이름 편집")
    save(page)
    expect(info.get_by_text("데모 이름 편집", exact=True)).to_be_visible()
    open_delete(page)
    label(page, "취소").click()
    open_delete(page)
    confirm_delete(page)
    expect(label(page, "전체 카테고리 (총 3벌)")).to_be_visible()
    expect(label(page, "데모 이름 편집 상세 보기")).to_have_count(0)
    assert not requests


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--api-url", default="http://127.0.0.1:5173")
    parser.add_argument("--demo-url", default="http://127.0.0.1:5175")
    parser.add_argument("--chromium")
    parser.add_argument("--scenario", choices=[
        "detail_and_edit", "categories", "sparse_and_validation", "conflict", "uncertain_patch",
        "delete", "delete_retry", "report", "images", "errors", "account_read", "account_mutations", "demo",
    ])
    args = parser.parse_args()
    api_checks = (
        verify_detail_and_edit, verify_categories, verify_sparse_and_validation, verify_conflict,
        verify_uncertain_patch, verify_delete, verify_delete_retry, verify_report, verify_images,
        verify_errors, verify_account_read, verify_account_mutations,
    )
    with sync_playwright() as playwright:
        options = {"executable_path": args.chromium} if args.chromium else {}
        browser = playwright.chromium.launch(**options)
        suites = (
            (375, 812, api_checks + (verify_demo,)),
            (320, 640, (verify_detail_and_edit, verify_categories, verify_delete, verify_demo)),
        )
        for width, height, checks in suites:
            for check in checks:
                if args.scenario and check.__name__ != "verify_" + args.scenario:
                    continue
                context = browser.new_context(
                    viewport={"width": width, "height": height}, is_mobile=True, has_touch=True,
                )
                page = context.new_page()
                page.set_default_timeout(6_000)
                errors = []
                page.on("pageerror", lambda error: errors.append(str(error)))
                try:
                    check(page, args.demo_url if check is verify_demo else args.api_url)
                    assert not errors, errors
                    print(f"{width}px {check.__name__}: passed", flush=True)
                finally:
                    context.close()
        browser.close()


if __name__ == "__main__":
    main()
