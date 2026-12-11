"""API-mode registration review tests. See docs/verification/closet-review-api.md."""
import re
from copy import deepcopy
from datetime import datetime, timedelta, timezone
from pathlib import Path
from shutil import which
from urllib.parse import urlsplit
from uuid import uuid4

from playwright.sync_api import expect, sync_playwright

from closet_registration import Backend, LIVE, PNG, button, choose, garment_draft, mobile, switch_account


class ReviewBackend(Backend):
    """Implements the HTTP review contract and records writes for assertions."""

    def __init__(self):
        super().__init__("review")
        self.drafts = [garment_draft(self.batch)]
        self.patch_calls = []
        self.confirms = []
        self.saved = []
        self.events = []
        self.committed_request = None
        self.list_reads = 0
        self.draft_fault = None
        self.patch_fault = None
        self.confirm_fault = None
        self.image_reads = []
        self.image_fixtures = {}

    @staticmethod
    def error(route, status, code, headers=None):
        route.fulfill(status=status, headers=headers or {}, json={"error": {"code": code}})

    def respond(self, route):
        req = route.request
        path = urlsplit(req.url).path
        batch = f"/api/v1/garment-batches/{self.batch}"
        if path.startswith("/review-image/"):
            self.image_reads.append(path)
            assert "authorization" not in req.headers
            return route.fulfill(body=self.image_fixtures.get(path, PNG), content_type="image/png")
        if path.startswith("/api/v1/garments") and req.method == "DELETE":
            raise AssertionError("Review exclusions cannot delete garments")
        if path == "/api/v1/garments":
            assert req.method == "GET" and req.headers.get("authorization", "").startswith("Bearer ")
            self.list_reads += 1
            return route.fulfill(json={"items": self.saved, "next_cursor": None})
        if path.startswith("/api/v1/garments/"):
            garment = next(item for item in self.saved if path.endswith(item["id"]))
            assert req.method == "GET"
            return route.fulfill(json=garment)
        if path == batch and self.committed_request is not None:
            return route.fulfill(json={"id": self.batch, "status": "confirmed"})
        if path not in (batch + "/drafts", batch + "/confirm") and not path.startswith("/api/v1/garment-drafts/"):
            return super().respond(route)

        assert req.headers.get("authorization", "").startswith("Bearer ")
        if path == batch + "/drafts":
            assert req.method == "GET"
            assert self.terminal in ("succeeded", "partial_failed") and self.calls["poll"] >= 1
            self.calls["drafts"] += 1
            self.events.append("get")
            if self.draft_fault and self.draft_fault(route):
                return
            if self.committed_request:
                return self.error(route, 409, "INVALID_BATCH_STATE")
            return route.fulfill(json={"items": self.drafts})

        body = req.post_data_json
        if path.startswith("/api/v1/garment-drafts/"):
            assert req.method == "PATCH" and "idempotency-key" not in req.headers
            item = next(draft for draft in self.drafts if path.endswith(draft["id"]))
            assert item["status"] in ("predicted", "edited") and not self.committed_request
            assert set(body) == {"expected_version", "attributes"} and body["attributes"]
            assert set(body["attributes"]) <= {"category", "subcategory", "warmth"}
            self.patch_calls.append((item["id"], deepcopy(body)))
            self.events.append(("patch", item["id"]))
            if self.patch_fault and self.patch_fault(route, item, body):
                return
            if body["expected_version"] != item["version"]:
                return self.error(route, 409, "VERSION_CONFLICT")
            return route.fulfill(json=self.apply_patch(item, body))

        assert req.method == "POST"
        key = req.headers["idempotency-key"]
        assert len(key) >= 8
        ids, versions = body["draft_ids"], body["draft_versions"]
        assert 1 <= len(ids) <= 6 and len(ids) == len(set(ids)) and set(ids) == set(versions)
        assert all(type(version) is int and version > 0 for version in versions.values())
        self.confirms.append((key, deepcopy(body), req.post_data))
        self.events.append("confirm")
        if self.confirm_fault and self.confirm_fault(route, ids, versions):
            return
        if self.committed_request:
            if self.confirms[-1] == self.committed_request:
                return self.receipt(route)
            return self.error(route, 409, "INVALID_BATCH_STATE")
        selected = [item for item in self.drafts if item["id"] in ids]
        assert len(selected) == len(ids)
        if any(versions[item["id"]] != item["version"] for item in selected):
            return self.error(route, 409, "VERSION_CONFLICT")
        self.apply_confirm(selected)
        return self.receipt(route)

    @staticmethod
    def apply_patch(item, body):
        item["current_attributes"].update(body["attributes"])
        item.update(status="edited", version=item["version"] + 1)
        return item

    def apply_confirm(self, items):
        self.committed_request = self.confirms[-1]
        now = datetime.now(timezone.utc).isoformat()
        for item in self.drafts:
            item["status"] = "confirmed" if item in items else "rejected"
            item["version"] += 1
        self.saved = [
            {"id": str(uuid4()), "attributes": deepcopy(item["current_attributes"]),
             "image": item["image"], "original_image": None, "version": 1,
             "created_at": now, "updated_at": now}
            for item in items
        ]

    def receipt(self, route):
        return route.fulfill(status=201, json={"batch_id": self.batch, "garments": self.saved})


def cards(page):
    return page.get_by_role("list", name="검출 의류").get_by_role("listitem")


def category(page, index, main, sub):
    cards(page).nth(index).get_by_role("button", name="카테고리 수정").click()
    sheet = page.get_by_role("dialog")
    if not sheet.get_by_role("heading", name=f"{main} 세부 분류").is_visible():
        back = sheet.get_by_role("button", name="대분류 목록으로 돌아가기")
        if back.is_visible():
            back.click()
        button(sheet, main).click()
    button(sheet, sub).click()
    button(sheet, "적용하기").click()
    expect(sheet).to_have_count(0)


def thickness(page, index, label):
    expect(button(cards(page).nth(index), label)).to_have_attribute("aria-pressed", "true")


def analyze(page):
    primary = button(page, "이 사진 분석하기")
    expect(primary).to_be_enabled()
    primary.click()
    expect(page.get_by_role("heading", name="AI 분석을 기다리고 있어요")).to_be_visible()
    page.clock.fast_forward(2100)
    page.wait_for_url("**/closet/review")


def start(page, from_closet=False):
    page.goto(LIVE + ("/closet" if from_closet else "/closet/add"))
    if from_closet:
        page.get_by_label("옷 등록하기", exact=True).click()
    choose(page)
    page.clock.install()
    analyze(page)
    page.evaluate("""async () => {
      const {getClosetItems} = await import('/src/mocks/closetItems.ts');
      window.mockClosetBeforeReview = getClosetItems().map(({id}) => id);
    }""")


def check_return(page, be):
    page.wait_for_url("**/closet")
    assert be.saved and all(item["id"] not in {d["id"] for d in be.drafts} for item in be.saved)
    mock_ids = page.evaluate("""async () => {
      const {getClosetItems} = await import('/src/mocks/closetItems.ts');
      return getClosetItems().map(({id}) => id);
    }""")
    assert mock_ids == page.evaluate("window.mockClosetBeforeReview")
    assert all(d["id"] not in mock_ids for d in be.drafts)
    assert all(garment["id"] not in mock_ids for garment in be.saved)
    return mock_ids


def edit_and_save(browser, width):
    be = ReviewBackend()
    be.terminal = "partial_failed"
    be.drafts = [
        garment_draft(be.batch, 0, name="서버 이름", subcategory="knit", warmth=None),
        garment_draft(be.batch, 1, category="shoes", subcategory="boots", warmth="warm"),
        garment_draft(be.batch, 2, category="top", subcategory=None, warmth=None),
        garment_draft(be.batch, 3, category="accessory", subcategory="hat", warmth="thin"),
        garment_draft(be.batch, 4, category="future-category", subcategory="future-item", warmth=None),
        garment_draft(be.batch, 5, category="top", subcategory="jeans", status="rejected"),
    ]
    with mobile(browser, be, width=width, probe=False) as page:
        start(page)
        expect(cards(page)).to_have_count(5)
        expect(page.get_by_text("일부 옷의 분석이 끝나지 않았어요.", exact=False)).to_be_visible()
        expect(cards(page).nth(0)).to_contain_text("서버 이름")
        expect(cards(page).nth(0)).to_contain_text("상의 > 니트")
        expect(cards(page).nth(2)).to_contain_text("상의 > 세부 분류 미확정")
        expect(cards(page).nth(3)).to_contain_text("액세서리 > 세부 분류 미확정")
        expect(cards(page).nth(4)).to_contain_text("카테고리 미확정")
        expect(button(page, "저장하기")).to_be_disabled()
        thickness(page, 0, "보통")
        thickness(page, 1, "두꺼움")

        category(page, 1, "아우터", "가디건")
        thickness(page, 1, "두꺼움")
        category(page, 2, "가방", "백팩")
        expect(button(cards(page).nth(2), "보통")).to_have_count(0)
        category(page, 2, "원피스", "롱 원피스")
        thickness(page, 2, "보통")
        category(page, 3, "모자", "비니")
        expect(button(cards(page).nth(3), "얇음")).to_have_count(0)
        cards(page).nth(4).get_by_role("button", name=re.compile(r" 제외$")).click()
        expect(cards(page)).to_have_count(4)
        assert not be.patch_calls and not be.confirms
        assert page.evaluate("document.documentElement.scrollWidth === innerWidth")
        button(page, "저장하기").evaluate("(el) => { el.click(); el.click(); }")
        check_return(page, be)
        ids = [d["id"] for d in be.drafts]
        assert be.patch_calls == [
            (ids[0], {"expected_version": 1, "attributes": {"warmth": "normal"}}),
            (ids[1], {"expected_version": 1, "attributes": {"category": "outerwear", "subcategory": "cardigan"}}),
            (ids[2], {"expected_version": 1, "attributes": {"category": "dress", "subcategory": "long_dress", "warmth": "normal"}}),
            (ids[3], {"expected_version": 1, "attributes": {"category": "hat", "subcategory": "beanie", "warmth": None}}),
        ]
        assert len(be.confirms) == 1 and be.events[-1] == "confirm"
        assert be.confirms[0][1] == {"draft_ids": ids[:4], "draft_versions": dict.fromkeys(ids[:4], 2)}
        assert be.saved[1]["attributes"]["name"] is None
        assert [d["status"] for d in be.drafts] == ["confirmed"] * 4 + ["rejected"] * 2


def review_count_and_empty(browser):
    for count in (0, 1, 2, 3, 4, 5, 6):
        be = ReviewBackend()
        be.drafts = [garment_draft(be.batch, index, name=f"결과 {index}") for index in range(count)]
        with mobile(browser, be, probe=False) as page:
            start(page)
            if count == 0:
                expect(page.get_by_role("heading", name="옷을 인식하지 못했어요")).to_be_visible()
                expect(button(page, "저장하기")).to_have_count(0)
                button(page, "다른 사진 선택").click()
                expect(page.get_by_label("갤러리 사진", exact=True)).to_be_attached()
            else:
                expect(cards(page)).to_have_count(count)
                for _ in range(count):
                    cards(page).first.get_by_role("button", name=re.compile(r" 제외$")).click()
                expect(button(page, "저장하기")).to_be_disabled()
                expect(button(page, "다른 사진 선택")).to_be_visible()
            assert not be.confirms and not be.patch_calls


def unchanged_and_back(browser):
    be = ReviewBackend()
    be.drafts.append(garment_draft(be.batch, 1, name="제외할 옷"))
    with mobile(browser, be, probe=False) as page:
        start(page, from_closet=True)
        cards(page).nth(1).get_by_role("button", name=re.compile(r" 제외$")).click()
        button(page, "뒤로 가기").click()
        button(page, "검수 계속하기").click()
        expect(cards(page)).to_have_count(1)
        assert be.calls["drafts"] == 1
        button(page, "저장하기").click()
        check_return(page, be)
        assert not be.patch_calls and len(be.confirms) == 1
        assert be.confirms[0][1] == {"draft_ids": [be.drafts[0]["id"]], "draft_versions": {be.drafts[0]["id"]: 1}}
        page.go_forward()
        page.wait_for_url("**/closet")
        assert len(be.confirms) == 1


def patch_retry(browser, failure):
    be = ReviewBackend()
    be.drafts = [garment_draft(be.batch, index, name=f"옷 {index}", warmth=None) for index in range(2)]
    a, b = (item["id"] for item in be.drafts)
    seen = False

    def fault(route, item, body):
        nonlocal seen
        if item["id"] != b or seen:
            return False
        seen = True
        if failure == "503":
            be.error(route, 503, "SUPABASE_UNAVAILABLE")
        elif failure == "422":
            be.error(route, 422, "VALIDATION_ERROR")
        else:
            be.apply_patch(item, body)
            route.abort()
        return True

    be.patch_fault = fault
    with mobile(browser, be, probe=False) as page:
        start(page)
        button(cards(page).nth(0), "얇음").click()
        button(cards(page).nth(1), "두꺼움").click()
        button(page, "저장하기").click()
        if failure != "lost":
            dialog = page.get_by_role("dialog", name="옷장에 저장하지 못했어요")
            expect(dialog).to_be_visible()
            assert not be.confirms and be.drafts[0]["version"] == 2 and be.drafts[1]["version"] == 1
            button(dialog, "취소").click()
            thickness(page, 0, "얇음")
            thickness(page, 1, "두꺼움")
            button(page, "저장하기").click()
        check_return(page, be)
        assert [did for did, _ in be.patch_calls] == [a, b] + ([] if failure == "lost" else [b])
        assert be.calls["drafts"] == (1 if failure == "422" else 2)
        assert be.confirms[0][1]["draft_versions"] == {a: 2, b: 2}
        assert [item["attributes"]["warmth"] for item in be.saved] == ["thin", "warm"]


def version_conflict(browser, during_confirm=False):
    be = ReviewBackend()
    be.drafts.append(garment_draft(be.batch, 1, name="제외할 옷"))
    draft = be.drafts[0]

    def change_draft():
        draft["version"] += 1
        draft["current_attributes"].update(subcategory="tshirt", name="동시에 수정된 이름")

    with mobile(browser, be, probe=False) as page:
        start(page)
        cards(page).nth(1).get_by_role("button", name=re.compile(r" 제외$")).click()
        if during_confirm:
            change_draft()
        else:
            button(cards(page).first, "두꺼움").click()
            def conflict(route, _item, _body):
                change_draft()
                be.error(route, 409, "VERSION_CONFLICT")
                be.patch_fault = None
                return True
            be.patch_fault = conflict
        button(page, "저장하기").click()
        accept = button(page, "변경 확인하고 검수 계속하기")
        expect(accept).to_be_visible()
        expect(page.get_by_text("서버 분류 상의 > 티셔츠", exact=False)).to_be_visible()
        expect(button(page, "저장하기")).to_be_disabled()
        expect(cards(page)).to_have_count(1)
        assert not be.saved
        if not during_confirm:
            thickness(page, 0, "두꺼움")
            assert not be.confirms
        accept.click()
        expect(cards(page).first).to_contain_text("동시에 수정된 이름")
        if not during_confirm:
            thickness(page, 0, "두꺼움")
        button(page, "저장하기").click()
        check_return(page, be)
        if during_confirm:
            assert len(be.confirms) == 2 and be.confirms[0][0] != be.confirms[1][0]
            assert be.confirms[1][1]["draft_versions"] == {draft["id"]: 2}
        else:
            assert [body["expected_version"] for _, body in be.patch_calls] == [1, 2]
            assert be.confirms[0][1]["draft_versions"] == {draft["id"]: 3}


def confirm_replay(browser, error, back=False):
    be = ReviewBackend()
    def response(route, ids, versions):
        assert versions == {ids[0]: 1}
        be.apply_confirm(be.drafts.copy())
        be.confirm_fault = None
        if error == "lost":
            route.abort()
        elif error == "hold":
            be.hold = route
        elif error == "receipt":
            route.fulfill(status=201, json={"batch_id": be.batch, "garments": [{"id": ids[0]}]})
        else:
            be.error(route, 503, "SUPABASE_UNAVAILABLE")
        return True
    be.confirm_fault = response
    with mobile(browser, be, probe=False) as page:
        start(page, from_closet=True)
        button(page, "저장하기").click()
        if error == "hold":
            expect(button(page, "저장중…")).to_be_disabled()
            page.wait_for_timeout(100)
            assert be.hold and len(be.confirms) == 1
            page.go_back()
            page.wait_for_url("**/closet/add")
            page.go_back()
            page.wait_for_url("**/closet")
            page.go_forward()
            page.wait_for_url("**/closet/add")
            button(page, "저장 결과 확인").click()
            page.wait_for_url("**/closet/review")
            expect(cards(page)).to_have_count(1)
            be.receipt(be.hold)
            expect(button(page, "저장 결과 확인")).to_be_visible()
        else:
            dialog = page.get_by_role("dialog", name="옷장에 저장하지 못했어요")
            expect(dialog).to_be_visible()
            if back:
                button(dialog, "취소").click()
                expect(cards(page).first.get_by_role("button", name=re.compile(r" 제외$"))).to_be_disabled()
                button(page, "뒤로 가기").click()
                page.wait_for_url("**/closet/add")
                button(page, "저장 결과 확인").click()
                page.wait_for_url("**/closet/review")
        target = page if error == "hold" or back else dialog
        button(target, "저장 결과 확인").click()
        check_return(page, be)
        assert len(be.saved) == 1 and be.confirms[0] == be.confirms[1]
        assert be.calls["drafts"] == 1



def confirm_rejected(browser, error):
    be = ReviewBackend()

    def fault(route, _ids, _versions):
        if error == "422":
            be.confirm_fault = None
            be.error(route, 422, "VALIDATION_ERROR")
        elif error == "429":
            be.confirm_fault = None
            be.error(route, 429, "RATE_LIMITED", {"Retry-After": "2"})
        else:
            be.error(route, 409, error)
        return True

    be.confirm_fault = fault
    with mobile(browser, be, probe=False) as page:
        start(page)
        button(page, "저장하기").click()
        dialog = page.get_by_role("dialog", name="옷장에 저장하지 못했어요")
        expect(dialog).to_be_visible()
        assert not be.saved
        if error == "422":
            button(dialog, "취소").click()
            button(cards(page).first, "두꺼움").click()
            button(page, "저장하기").click()
            check_return(page, be)
            assert be.confirms[0][0] != be.confirms[1][0]
            assert be.confirms[1][1]["draft_versions"] == {be.drafts[0]["id"]: 2}
        elif error == "429":
            retry = button(dialog, "저장 결과 확인")
            expect(retry).to_be_disabled()
            page.clock.fast_forward(2200)
            retry.click()
            check_return(page, be)
            assert be.confirms[0] == be.confirms[1]
        else:
            button(dialog, "저장 결과 확인").click()
            expect(dialog).to_be_visible()
            assert "/closet/review" in page.url and not be.saved
            assert be.confirms[0] == be.confirms[1]
            button(dialog, "취소").click()
            button(page, "검수 취소").click()
            exit_dialog = page.get_by_role("dialog", name="검수를 종료할까요?")
            button(exit_dialog, "검수 종료").click()
            page.wait_for_url("**/closet")
            assert len(be.confirms) == 2

def image_refresh(browser, result):
    be = ReviewBackend()
    expiry = (datetime.now(timezone.utc) + timedelta(seconds=12)).isoformat()
    be.drafts[0]["image"] = {"url": LIVE + "/review-image/first", "expires_at": expiry}
    be.drafts.append(garment_draft(be.batch, 1, name="제외한 이미지"))

    def renew(route):
        if be.calls["drafts"] == 1:
            return False
        if result == "failure":
            be.error(route, 503, "SUPABASE_UNAVAILABLE")
            return True
        if result == "changed":
            be.drafts[0]["version"] += 1
        be.drafts[0]["image"] = {
            "url": LIVE + "/review-image/second",
            "expires_at": (datetime.now(timezone.utc) + timedelta(minutes=5)).isoformat(),
        }
        return False

    be.draft_fault = renew
    with mobile(browser, be, probe=False) as page:
        start(page)
        expect(cards(page).first.locator("img").first).to_have_attribute("src", LIVE + "/review-image/first")
        page.wait_for_function("""() => document.querySelector('img[src$="/review-image/first"]')?.naturalWidth > 0""")
        cards(page).nth(1).get_by_role("button", name=re.compile(r" 제외$")).click()
        button(cards(page).first, "두꺼움").click()
        page.clock.fast_forward(13000)
        if result == "failure":
            expect(page.get_by_text("일부 누끼 이미지를 다시 불러오지 못했어요.")).to_be_visible()
            expect(cards(page).first.get_by_text("등록된 누끼 이미지가 없어요")).to_be_visible()
            page.clock.fast_forward(60000)
        else:
            expect(cards(page).first.locator("img").first).to_have_attribute("src", LIVE + "/review-image/second")
            page.wait_for_function("""() => document.querySelector('img[src$="/review-image/second"]')?.naturalWidth > 0""")
            assert "/review-image/second" in be.image_reads
        assert be.calls["drafts"] == 2
        expect(cards(page)).to_have_count(1)
        thickness(page, 0, "두꺼움")
        assert not be.patch_calls
        if result == "changed":
            expect(button(page, "저장하기")).to_be_disabled()
            button(page, "변경 확인하고 검수 계속하기").click()
            thickness(page, 0, "두꺼움")
        button(page, "저장하기").click()
        check_return(page, be)
        assert be.patch_calls[0][1]["expected_version"] == (2 if result == "changed" else 1)


def bad_drafts(browser, case):
    be = ReviewBackend()
    if case == "duplicate":
        be.drafts.append(deepcopy(be.drafts[0]))
        be.drafts[1]["id"] = be.drafts[0]["id"].upper()
    if case == "wrong-batch":
        be.drafts[0]["batch_id"] = str(uuid4())
    if case == "invalid-version":
        be.drafts[0]["version"] = 0
    if case == "too-many":
        be.drafts = [garment_draft(be.batch, index) for index in range(7)]
    if case == "closed":
        be.drafts[0]["status"] = "confirmed"
    with mobile(browser, be, probe=False) as page:
        start(page)
        if case == "closed":
            expect(page.get_by_role("heading", name="이미 검수가 끝난 사진이에요")).to_be_visible()
        else:
            expect(page.get_by_role("alert")).to_be_visible()
        expect(button(page, "저장하기")).to_have_count(0)
        assert not be.confirms


def read_errors(browser, code):
    be = ReviewBackend()
    def fault(route):
        if be.calls["drafts"] > 1:
            return False
        errors = {401: "AUTH_REQUIRED", 404: "BATCH_NOT_FOUND", 409: "INVALID_BATCH_STATE",
                  422: "VALIDATION_ERROR", 429: "RATE_LIMITED", 503: "SUPABASE_UNAVAILABLE"}
        be.error(route, code, errors[code], {"Retry-After": "2"} if code == 429 else None)
        return True
    be.draft_fault = fault
    with mobile(browser, be, probe=False) as page:
        start(page)
        expect(page.get_by_role("alert")).to_be_visible()
        expect(button(page, "저장하기")).to_have_count(0)
        if code == 401:
            button(page, "다시 로그인").click()
            page.wait_for_url("**/login?oauth=reauth")
        else:
            if code == 429:
                button(page, "다시 시도").click()
                assert be.calls["drafts"] == 1
                page.clock.fast_forward(2200)
            button(page, "다시 시도").click()
            expect(cards(page)).to_have_count(1)
        assert not be.confirms and not be.patch_calls


def session_cleanup(browser, case):
    be = ReviewBackend()
    with mobile(browser, be, probe=False) as page:
        if case == "direct":
            page.goto(LIVE + "/closet/review")
            page.wait_for_url("**/closet/add")
            assert not be.calls["drafts"]
            return
        start(page, from_closet=True)
        if not case.endswith("-confirm"):
            button(cards(page).first, "두꺼움").click()
        if case == "reselect":
            button(page, "뒤로 가기").click()
            button(page, "다른 사진 선택").click()
            choose(page)
            be.batch, be.job = str(uuid4()), str(uuid4())
            be.completed = be.uploaded = False
            be.drafts = [garment_draft(be.batch, name="새 사진의 의류")]
            analyze(page)
            expect(cards(page).first).to_contain_text("새 사진의 의류")
            thickness(page, 0, "보통")
            assert be.calls["drafts"] == 2 and not be.patch_calls
            return
        if case == "refresh":
            page.reload()
            page.wait_for_url("**/closet/add")
            assert be.calls["drafts"] == 1 and not be.confirms
            return
        if case == "cancel":
            button(page, "검수 취소").click()
            page.wait_for_url("**/closet")
            page.go_forward()
            page.wait_for_url("**/closet")
            assert be.calls["drafts"] == 1 and not be.confirms
            return

        def hold_patch(route, item, body):
            be.hold = route
            return True

        def hold_confirm(route, ids, versions):
            be.apply_confirm(be.drafts.copy())
            be.hold = route
            return True

        if case.endswith("-confirm"):
            be.confirm_fault = hold_confirm
        else:
            be.patch_fault = hold_patch
        button(page, "저장하기").click()
        expect(button(page, "저장중…")).to_be_disabled()
        page.wait_for_timeout(100)
        assert be.hold
        if case.startswith("switch"):
            be.user = str(uuid4())
            switch_account(page, be.user)
            page.wait_for_url("**/closet/add")
        else:
            page.evaluate("""async () => {
              const {auth} = await import('/src/services/auth.ts');
              await auth.signOut({scope: 'local'});
            }""")
            page.wait_for_url("**/login")
        if case.endswith("-confirm"):
            be.receipt(be.hold)
        else:
            be.hold.fulfill(json=be.apply_patch(be.drafts[0], be.patch_calls[0][1]))
        expect(cards(page)).to_have_count(0)
        assert len(be.confirms) == (1 if case.endswith("-confirm") else 0)
        assert "/closet/review" not in page.url


def integration(browser):
    be = ReviewBackend()
    be.drafts[0]["current_attributes"]["name"] = "실제 목록으로 읽은 셔츠"
    with mobile(browser, be, probe=False) as page:
        start(page, from_closet=True)
        assert be.list_reads >= 1
        start_reads = be.list_reads
        button(page, "저장하기").click()
        check_return(page, be)
        expect(page.get_by_text("실제 목록으로 읽은 셔츠", exact=True)).to_be_visible()
        assert be.list_reads > start_reads
        page.get_by_text("실제 목록으로 읽은 셔츠", exact=True).click()
        page.wait_for_url("**/closet/" + be.saved[0]["id"])


def capture(browser, screenshot):
    be = ReviewBackend()
    be.drafts = [
        garment_draft(be.batch, index, name=name, category=classification[0], subcategory=classification[1],
                      image={"url": LIVE + f"/review-image/{index}", "expires_at": "2099-01-01T00:00:00Z"})
        for index, (name, classification) in enumerate([
            ("스트라이프 셔츠", ("top", "shirt")), ("와이드 데님", ("bottom", "jeans")),
            ("크림 가디건", ("outerwear", "cardigan")),
        ])
    ]
    samples = Path(__file__).resolve().parents[1] / "public" / "closet-demo"
    for index, name in enumerate(("striped-shirt", "denim", "cardigan")):
        be.image_fixtures[f"/review-image/{index}"] = (samples / f"{name}.png").read_bytes()
    with mobile(browser, be, probe=False) as page:
        start(page)
        expect(cards(page)).to_have_count(3)
        page.wait_for_function("""() => {
            const images = [...document.querySelectorAll('img[src*="/review-image/"]')];
            return images.length === 3 && images.every((image) => image.complete && image.naturalWidth);
        }""")
        page.screenshot(path=str(screenshot))
        assert len(be.image_reads) == 3


if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser()
    parser.add_argument("cases", nargs="*")
    parser.add_argument("--integration", action="store_true")
    parser.add_argument("--screenshot", type=Path)
    args = parser.parse_args()
    cases = {
        "edit-375": (edit_and_save, 375), "edit-320": (edit_and_save, 320),
        "count-0-to-6": (review_count_and_empty,), "unchanged-back": (unchanged_and_back,),
        "patch-503": (patch_retry, "503"), "patch-422": (patch_retry, "422"),
        "patch-lost": (patch_retry, "lost"), "patch-conflict": (version_conflict, False),
        "confirm-conflict": (version_conflict, True), "confirm-lost": (confirm_replay, "lost", True),
        "confirm-503": (confirm_replay, "503"), "confirm-invalid-receipt": (confirm_replay, "receipt"),
        "confirm-back-in-flight": (confirm_replay, "hold"),
        **{f"confirm-{case}": (confirm_rejected, case) for case in
           ("422", "429", "INVALID_BATCH_STATE", "IDEMPOTENCY_CONFLICT")},
        **{f"image-{case}": (image_refresh, case) for case in ("ok", "failure", "changed")},
        **{f"response-{case}": (bad_drafts, case) for case in ("duplicate", "wrong-batch", "invalid-version", "too-many", "closed")},
        **{f"read-{code}": (read_errors, code) for code in (401, 404, 409, 422, 429, 503)},
        **{f"session-{case}": (session_cleanup, case) for case in ("direct", "reselect", "refresh", "cancel", "switch", "logout", "switch-confirm", "logout-confirm")},
    }
    with sync_playwright() as runner:
        browser = runner.chromium.launch(executable_path=which("chromium"), args=["--no-sandbox"])
        try:
            if args.integration:
                integration(browser)
                print("PASS #94 registration → GET /garments → actual garment detail")
            elif not args.screenshot or args.cases:
                for case in args.cases or cases:
                    check, *parameters = cases[case]
                    check(browser, *parameters)
                    print(f"PASS {case}")
            if args.screenshot:
                capture(browser, args.screenshot)
        finally:
            browser.close()
