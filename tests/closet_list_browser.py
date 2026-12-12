"""Run against the mock-auth and demo Vite servers documented in docs/verification/closet-list-api.md."""

import argparse
import base64
import json
import time
from datetime import datetime, timedelta, timezone
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import expect, sync_playwright

ACCOUNT_A = "00000000-0000-4000-8000-000000000001"
ACCOUNT_B = "00000000-0000-4000-8000-000000000002"
STAMP = "2026-12-11T00:00:00Z"
SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><rect width="40" height="40" fill="green"/></svg>'
PNG = base64.b64decode(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR4nGNgAAAAAgAB"
    "SK+kcQAAAABJRU5ErkJggg=="
)


def session(account, token_suffix=""):
    return {
        "access_token": f"fixture-{account}{token_suffix}",
        "refresh_token": "fixture-refresh",
        "token_type": "bearer",
        "expires_in": 3600,
        "expires_at": int(time.time()) + 3600,
        "user": {"id": account, "aud": "authenticated", "app_metadata": {}, "user_metadata": {}},
    }


def garment(number, category="top", subcategory=None, version=1, **attributes):
    return {
        "id": f"01000000-0000-4000-8000-{number:012d}",
        "attributes": {"category": category, "subcategory": subcategory, **attributes},
        "version": version,
        "created_at": STAMP,
        "updated_at": STAMP,
    }


def page_of(*items, cursor=None):
    return {"items": list(items), "next_cursor": cursor}


def asset(name, seconds=60):
    expiry = datetime.now(timezone.utc) + timedelta(seconds=seconds)
    return {"url": "/fixture-api/image/" + name, "expires_at": expiry.isoformat()}


class Fixture:
    def __init__(self, page, listing):
        self.page = page
        self.listing = listing
        self.calls = []
        self.refresh_calls = 0
        self.unknown_requests = []
        self.detail = garment(1, subcategory="shirt", name="서버 셔츠", version=7)
        self.phase = session(ACCOUNT_A)
        page.add_init_script(
            "localStorage.setItem('sb-127-auth-token', " + json.dumps(json.dumps(self.phase)) + ")"
        )
        page.route("**/fixture-api/**", self.api)
        page.route("**/fixture-auth/**", self.auth)

    def auth(self, route):
        path = urlsplit(route.request.url).path
        query = parse_qs(urlsplit(route.request.url).query)
        if path.endswith("/token"):
            if query.get("grant_type") == ["refresh_token"]:
                self.refresh_calls += 1
                self.phase = session(ACCOUNT_A, "-refreshed")
            else:
                self.phase = session(ACCOUNT_B)
            route.fulfill(json=self.phase)
        elif path.endswith("/logout"):
            route.fulfill(status=204)
        elif path.endswith("/user"):
            route.fulfill(json=self.phase["user"])
        else:
            self.unknown_requests.append(path)
            route.fulfill(status=404, json={})

    def api(self, route):
        url = urlsplit(route.request.url)
        path = url.path.removeprefix("/fixture-api")
        is_b = ACCOUNT_B in route.request.headers.get("authorization", "")
        account = ACCOUNT_B if is_b else ACCOUNT_A
        if path == "/me":
            route.fulfill(
                json={
                    "id": account,
                    "onboarding_completed": True,
                    "display_name": "Fixture",
                    "avatar": None,
                    "sns_links": {},
                    "preferences": [],
                }
            )
        elif path == "/aesthetics":
            route.fulfill(json={"items": []})
        elif path == "/garments":
            query = parse_qs(url.query)
            assert set(query) <= {"limit", "cursor"}, "Unexpected list filter"
            assert query.get("limit") == ["50"]
            cursor = query.get("cursor", [None])[0]
            self.calls.append((account, cursor))
            response = self.listing(account, cursor)
            if response == "hold":
                self.held = route
            elif isinstance(response, int):
                route.fulfill(status=response, json={"error": {"code": "FIXTURE_ERROR"}})
            else:
                route.fulfill(json=response)
        elif path == "/garments/" + self.detail["id"]:
            route.fulfill(json=self.detail)
        elif path == "/closet/statistics":
            assert parse_qs(url.query) == {"report": ["wear_30d"]}
            card = {**self.detail["attributes"], "garment_id": self.detail["id"], "wear_count": 2}
            route.fulfill(
                json={
                    "period": {"start_date": "2026-11-12", "end_date": "2026-12-11"},
                    "top": {"registered_count": 1, "most_worn": [card], "least_worn": []},
                    "bottom": {"registered_count": 0, "most_worn": [], "least_worn": []},
                }
            )
        elif path == "/image/broken":
            route.fulfill(status=404)
        elif path.startswith("/image/"):
            route.fulfill(content_type="image/svg+xml", body=SVG)
        else:
            self.unknown_requests.append(path)
            route.fulfill(status=404, json={})


def cards(page):
    return page.get_by_role("list", name="내 옷 목록").get_by_role("button")


def label(page, name):
    return page.get_by_role("button", name=name, exact=True)


def choose(page, trigger, category, member):
    label(page, trigger).click()
    back = label(page, "대분류 목록으로 돌아가기")
    if back.is_visible():
        back.click()
    label(page, category).click()
    label(page, member).click()


def verify_pagination(page, url):
    first = {**garment(1, subcategory="shirt", name="서버 셔츠", version=7), "image": asset("broken")}
    other = garment(2)
    hat = garment(3, category="hat", subcategory="beanie", name=None)
    jeans = garment(4, category="bottom", subcategory="jeans")
    listing = {
        None: page_of(first, other, cursor="two"),
        "two": page_of(garment(1, subcategory="shirt", name="이전 버전"), hat, cursor="three"),
        "three": page_of(cursor="four"),
        "four": page_of(jeans),
    }
    fixture = Fixture(page, lambda _, cursor: listing[cursor])
    page.goto(url + "/closet")
    expect(label(page, "전체 카테고리 (총수 미확인)")).to_be_visible()
    expect(label(page, "의류 더 불러오기")).to_be_visible()
    assert len(fixture.calls) == 3
    expect(cards(page)).to_have_count(3)
    expect(label(page, "서버 셔츠 상세 보기").locator("img")).to_have_count(0)
    expect(label(page, "상의 상세 보기")).to_be_visible()
    expect(label(page, "비니 상세 보기")).to_be_visible()
    positions = cards(page).evaluate_all("(cards) => cards.slice(0, 2).map(card => card.offsetTop)")
    assert len(positions) == 2 and positions[0] == positions[1]
    choose(page, "전체 카테고리 (총수 미확인)", "하의", "청바지")
    expect(page.get_by_text("받은 목록에 해당하는 옷이 없어요.", exact=False)).to_be_visible()
    expect(page.get_by_text("청바지에 해당하는 옷이 없어요")).to_have_count(0)
    label(page, "의류 더 불러오기").click()
    expect(label(page, "청바지 상세 보기")).to_be_visible()
    expect(page.get_by_text("필터 결과 1벌, 옷장 전체 4벌")).to_have_count(1)
    label(page, "하의 > 청바지").click()
    label(page, "대분류 목록으로 돌아가기").click()
    label(page, "전체").click()
    expect(label(page, "전체 카테고리 (총 4벌)")).to_be_visible()
    choose(page, "전체 카테고리 (총 4벌)", "상의", "상의 전체")
    expect(cards(page)).to_have_count(2)
    label(page, "서버 셔츠 상세 보기").click()
    expect(page).to_have_url(url + "/closet/" + first["id"])
    expect(page.get_by_text("서버 셔츠", exact=True)).to_be_visible()
    label(page, "뒤로 가기").click()
    expect(page).to_have_url(url + "/closet?category=top")
    expect(label(page, "서버 셔츠 상세 보기")).to_be_visible()
    label(page, "의류 더 불러오기").click()
    choose(page, "상의 전체", "가방", "가방 전체")
    expect(page.get_by_text("가방에 해당하는 옷이 없어요")).to_be_visible()
    assert fixture.unknown_requests == []


def verify_errors_and_empty(page, url):
    def listing(_, cursor):
        if cursor is None:
            return "hold" if len(fixture.calls) == 1 else page_of(garment(1), cursor="two")
        attempts = sum(called == cursor for _, called in fixture.calls)
        return {1: 503, 2: page_of(garment(2), cursor="two"), 3: page_of(garment(2))}[attempts]

    fixture = Fixture(page, listing)
    with page.expect_request(lambda request: request.url.endswith("/garments?limit=50")):
        page.goto(url + "/closet")
    expect(page.get_by_text("옷장을 불러오는 중이에요.", exact=True)).to_be_visible()
    fixture.held.fulfill(status=429, json={"error": {"code": "FIXTURE_RATE_LIMIT"}})
    expect(page.get_by_role("alert")).to_contain_text("요청이 많아요")
    label(page, "다시 시도").click()
    expect(page.get_by_role("alert")).to_contain_text("더 불러오지 못했어요")
    expect(cards(page)).to_have_count(1)
    label(page, "다시 시도").click()
    expect(page.get_by_role("alert")).to_contain_text("같은 목록이 반복")
    expect(label(page, "전체 카테고리 (총수 미확인)")).to_be_visible()
    label(page, "다시 시도").click()
    expect(label(page, "전체 카테고리 (총 2벌)")).to_be_visible()
    assert [cursor for _, cursor in fixture.calls] == [None, None, "two", "two", "two"]
    fixture.listing = lambda *_: page_of()
    page.reload()
    expect(page.get_by_text("옷장이 아직 비어 있어요")).to_be_visible()
    page.get_by_role("main").get_by_role("button", name="옷 등록하기", exact=True).click()
    expect(page.get_by_role("dialog")).to_be_visible()


def verify_images(page, url):
    def listing(*_):
        match len(fixture.calls):
            case 1:
                return page_of({**garment(1), "image": asset("first")})
            case 2:
                return page_of({**garment(1), "image": asset("second", 120)})
            case _:
                return 503

    fixture = Fixture(page, listing)
    page.clock.install()
    page.goto(url + "/closet")
    img = cards(page).locator("img")
    expect(img).to_have_attribute("src", "/fixture-api/image/first")
    page.wait_for_function("document.querySelector('img[src$=\"/image/first\"]')?.naturalWidth > 0")
    page.clock.fast_forward(65_000)
    expect(img).to_have_attribute("src", "/fixture-api/image/second")
    with page.expect_response(
        lambda response: response.url.endswith("/garments?limit=50") and response.status == 503
    ):
        page.clock.fast_forward(65_000)
    expect(img).to_have_count(0)
    expect(label(page, "전체 카테고리 (총 1벌)")).to_be_visible()
    expect(page.get_by_role("alert")).to_have_count(0)
    page.clock.fast_forward(60_000)
    assert len(fixture.calls) == 3


def verify_image_renewal_after_pagination(page, url):
    original = garment(1, name="갱신 검수")
    later_pages = {
        "two": page_of(garment(2), cursor="three"),
        "three": page_of(garment(3), cursor="four"),
        "four": page_of(garment(4)),
    }

    def listing(_, cursor):
        if cursor is None:
            match sum(called is None for _, called in fixture.calls):
                case 1:
                    return page_of({**original, "image": asset("original")}, cursor="two")
                case 2:
                    return "hold"
                case _:
                    return page_of({**original, "image": asset("renewed", 180)}, cursor="two")
        if cursor == "four" and sum(called == "four" for _, called in fixture.calls) == 1:
            return "hold"
        return later_pages[cursor]

    fixture = Fixture(page, listing)
    page.clock.install()
    page.goto(url + "/closet")
    more = label(page, "의류 더 불러오기")
    expect(more).to_be_visible()
    img = label(page, "갱신 검수 상세 보기").locator("img")
    expect(img).to_have_attribute("src", "/fixture-api/image/original")

    def first_page(request):
        return request.url.endswith("/garments?limit=50")

    with page.expect_request(first_page):
        page.clock.fast_forward(65_000)
    expect(img).to_have_count(0)
    cancelled = fixture.held
    with page.expect_event("requestfailed", predicate=first_page):
        with page.expect_request(lambda request: "cursor=four" in request.url):
            more.click()
    cancelled.fulfill(json=page_of({**original, "image": asset("cancelled", 180)}, cursor="two"))
    expect(page.get_by_text("다음 의류를 불러오는 중이에요.")).to_be_visible()
    page.clock.fast_forward(1_000)
    assert [cursor for _, cursor in fixture.calls] == [None, "two", "three", None, "four"]
    fixture.held.fulfill(json=later_pages["four"])

    expect(label(page, "전체 카테고리 (총 4벌)")).to_be_visible()
    expect(img).to_have_attribute("src", "/fixture-api/image/renewed")
    page.clock.fast_forward(60_000)
    assert [cursor for _, cursor in fixture.calls] == [
        None, "two", "three", None, "four", None, "two", "three", "four",
    ]


def verify_auth_and_account(page, url):
    def listing(account, cursor):
        if account == ACCOUNT_B:
            return page_of(garment(2, name="두 번째 계정 옷"))
        if cursor:
            return "hold"
        if fixture.refresh_calls == 0:
            return 401
        return page_of(garment(1, name="첫 번째 계정 옷"), cursor="pending")

    fixture = Fixture(page, listing)
    with page.expect_request(lambda request: "cursor=pending" in request.url):
        page.goto(url + "/closet")
    expect(label(page, "첫 번째 계정 옷 상세 보기")).to_be_visible()
    expect(page.get_by_text("다음 의류를 불러오는 중이에요.")).to_be_visible()
    assert fixture.refresh_calls == 1
    page.evaluate(
        """async () => {
            const {auth} = await import('/src/services/auth.ts');
            await auth.signInWithPassword({email:'fixture@example.test',password:'synthetic'});
        }"""
    )
    expect(label(page, "두 번째 계정 옷 상세 보기")).to_be_visible()
    fixture.held.fulfill(json=page_of(garment(3, name="지연된 첫 계정 옷")))
    expect(label(page, "지연된 첫 계정 옷 상세 보기")).to_have_count(0)
    expect(label(page, "첫 번째 계정 옷 상세 보기")).to_have_count(0)
    page.evaluate("async () => (await import('/src/services/auth.ts')).auth.signOut({scope:'local'})")
    expect(page).to_have_url(url + "/login")
    expect(label(page, "두 번째 계정 옷 상세 보기")).to_have_count(0)

    # A second 401 after the shared token refresh takes the existing reauthentication path.
    fixture.listing = lambda *_: 401
    page.goto(url + "/closet")
    expect(label(page, "다시 로그인")).to_be_visible()
    label(page, "다시 로그인").click()
    expect(page).to_have_url(url + "/login?oauth=reauth")


def verify_report(page, url):
    fixture = Fixture(page, lambda *_: page_of())
    page.goto(url + "/mypage/statistics")
    card = page.get_by_role("button", name="서버 셔츠 상세 보기, 2회 착용")
    expect(card).to_be_visible()
    card.click()
    expect(page).to_have_url(url + "/closet/" + fixture.detail["id"])
    label(page, "뒤로 가기").click()
    expect(card).to_be_visible()


def verify_consumer(page, url):
    item = garment(1, name="공통 Hook 의류", warmth="warm", note="보존", version=7)
    fixture = Fixture(page, lambda _, cursor: page_of() if cursor else page_of(item, cursor="tail"))
    page.route(
        url + "/hook-probe",
        lambda route: route.fulfill(body='<main id="probe"></main>', content_type="text/html"),
    )
    page.goto(url + "/hook-probe")
    page.evaluate(
        r"""async (id) => {
            const entry = await (await fetch('/src/main.tsx')).text();
            const imports = [...entry.matchAll(/from "(\/node_modules\/\.vite\/deps\/(?:react|react-dom_client)\.js\?[^"]+)"/g)];
            const [react, dom] = await Promise.all(imports.map(([, path]) => import(path)));
            const { createElement: h } = react.default;
            const { useClosetItems } = await import('/src/hooks/useClosetItems.ts');
            const { MyProfileContext } = await import('/src/hooks/useMyProfile.ts');
            function Consumer() {
                const list = useClosetItems();
                return h('div', null,
                    h('output', {id:'consumer'}, JSON.stringify({
                        mode:list.mode, status:list.status, totalCount:list.totalCount,
                        id:list.items[0]?.id, garment:list.garments[0], error:!!list.refreshError
                    })),
                    h('button', {onClick: () => { void list.loadMore(); void list.loadMore(); }}, '두 번 호출'),
                    h('button', {onClick: list.refresh}, '새로고침'),
                    h('button', {onClick: list.retry}, '재시도'));
            }
            dom.default.createRoot(document.getElementById('probe')).render(
                h(MyProfileContext.Provider, {
                    value: {account: {id}, signal: new AbortController().signal}
                }, h(Consumer)));
        }""",
        ACCOUNT_A,
    )
    probe = page.locator("#consumer")
    expect(probe).to_contain_text('"status":"success"')
    expect(probe).to_contain_text('"totalCount":null')
    payload = json.loads(probe.text_content())
    assert payload["mode"] == "api" and payload["id"] == item["id"] and payload["garment"] == item
    label(page, "두 번 호출").click()
    expect(probe).to_contain_text('"totalCount":1')
    assert fixture.calls == [(ACCOUNT_A, None), (ACCOUNT_A, "tail")]
    fixture.listing = lambda *_: 503
    label(page, "새로고침").click()
    expect(probe).to_contain_text('"error":true')
    assert json.loads(probe.text_content())["garment"] == item
    fixture.listing = lambda *_: page_of({**item, "version": 8})
    label(page, "재시도").click()
    expect(probe).to_contain_text('"version":8')
    expect(probe).to_contain_text('"error":false')


def verify_demo(page, url):
    list_requests = []

    def block_list(route):
        list_requests.append(route.request.url)
        route.abort()

    page.route("**/garments*", block_list)
    page.goto(url + "/closet")
    expect(cards(page)).to_have_count(4)
    expect(label(page, "전체 카테고리 (총 4벌)")).to_be_visible()
    cards(page).first.click()
    expect(page.get_by_role("heading", name="의류 상세 정보")).to_have_count(1)
    label(page, "뒤로 가기").click()
    label(page, "옷 등록하기").click()
    expect(page.get_by_role("dialog")).to_be_visible()
    page.get_by_label("갤러리 사진").set_input_files(
        {"name": "fixture.png", "mimeType": "image/png", "buffer": PNG}
    )
    expect(page).to_have_url(url + "/closet/add")
    page.goto(url + "/mypage/statistics")
    expect(page.get_by_text("예시 데이터", exact=False)).to_be_visible()
    assert not list_requests


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--api-url", default="http://127.0.0.1:5173")
    parser.add_argument("--demo-url", default="http://127.0.0.1:5175")
    parser.add_argument("--chromium", default="/usr/bin/chromium")
    args = parser.parse_args()
    cases = [
        (verify_pagination, args.api_url, 375),
        (verify_errors_and_empty, args.api_url, 320),
        (verify_images, args.api_url, 375),
        (verify_image_renewal_after_pagination, args.api_url, 375),
        (verify_auth_and_account, args.api_url, 375),
        (verify_report, args.api_url, 375),
        (verify_consumer, args.api_url, 375),
        (verify_demo, args.demo_url, 320),
    ]
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=args.chromium, args=["--no-sandbox"])
        for case, url, width in cases:
            context = browser.new_context(
                viewport={"width": width, "height": 812}, is_mobile=True, has_touch=True
            )
            try:
                case(context.new_page(), url)
                print(f"PASS {case.__name__} ({width}px)", flush=True)
            finally:
                context.close()


if __name__ == "__main__":
    main()
