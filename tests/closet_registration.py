"""Mobile Chromium checks against two local Vite servers. See docs/verification/closet-analysis.md."""
import base64
import json
import re
from collections import Counter, defaultdict
from contextlib import contextmanager
from os import environ
from urllib.parse import urlsplit
from uuid import uuid4

from playwright.sync_api import expect, sync_playwright

LIVE = environ.get("MAPIKO_REVIEW_TEST_URL", "http://localhost:5174")
DEMO = "http://localhost:5173"
# 240 × 360 synthetic portrait for checking normalized overlap coordinates.
PNG = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAPAAAAFoAQAAAABBbEulAAAAN0lEQVR42u3JQQEAAAQEsKN/ZxpQYPuuJpeO1lprrbXWWmuttdZaa6211lprrbXWWmuttdb67QXq2QPPT0NYSwAAAABJRU5ErkJggg==")

ACCEPTED_AT = "2026-12-12T00:00:00Z"
CONSENT_CASES = ("consent_cancel", "consent_accept", "consent_failure", "consent_unconfirmed",
                 "consent_unknown", "consent_unknown_accepted", "consent_unknown_unavailable",
                 "consent_switch", "consent_logout", "notice", "notice_retry")


def garment_draft(batch, index=0, *, category="top", subcategory="shirt", name=None,
                  warmth="normal", status="predicted", image=None):
    return {
        "id": str(uuid4()), "batch_id": batch, "client_item_key": f"item-{index}",
        "status": status, "version": 1, "prediction_confidence": 0.92,
        "predicted_attributes": {"category": "top", "subcategory": "shirt"},
        "current_attributes": {
            "category": category, "subcategory": subcategory, "name": name,
            "warmth": warmth, "note": None,
        },
        "image": image,
    }


class Backend:
    """Records endpoint names and logical keys only. All credentials and photos are synthetic."""

    def __init__(self, scenario):
        self.scenario = scenario
        self.user, self.batch, self.job = (str(uuid4()) for _ in range(3))
        self.calls = Counter()
        self.keys = defaultdict(list)
        self.uploaded = self.completed = False
        self.terminal = "succeeded"
        self.hold = None
        self.accepted_at = None if scenario in CONSENT_CASES and not (
            scenario.startswith("notice") or scenario == "consent_unknown_accepted"
        ) else ACCEPTED_AT
        self.display_name = "기존 닉네임"
        self.patches = []

    def profile(self):
        return {
            "id": self.user, "onboarding_completed": True, "preferences": [],
            "display_name": self.display_name, "avatar": None,
            "sns_links": {"instagram": "https://example.com/existing"},
            "ai_notice_accepted_at": self.accepted_at,
        }

    def respond(self, route):
        req = route.request
        path = urlsplit(req.url).path
        if path == "/auth/v1/user":
            return route.fulfill(json={"id": self.user})
        if path == "/auth/v1/token":
            return route.fulfill(status=400, json={"error": "invalid_grant"})
        if path == "/auth/v1/logout":
            return route.fulfill(status=204)
        if path == "/api/v1/me":
            assert req.headers.get("authorization", "").startswith("Bearer ")
            profile = self.profile()
            if req.method == "GET":
                self.calls["profile_get"] += 1
                if self.scenario.startswith("consent_unknown") and (
                    self.calls["profile_get"] == 1 or self.scenario == "consent_unknown_unavailable"
                ):
                    profile.pop("ai_notice_accepted_at")
                return route.fulfill(json=profile)
            assert req.method == "PATCH"
            patch = req.post_data_json
            self.patches.append(patch)
            if self.scenario == "profile":
                assert patch == {"display_name": "수정된 닉네임"}
                self.display_name = patch["display_name"]
                return route.fulfill(json=self.profile())
            assert patch == {"ai_notice_accepted": True}
            if self.scenario in ("consent_switch", "consent_logout"):
                self.hold = route
                return
            if self.scenario == "consent_failure" and len(self.patches) == 1:
                return route.fulfill(status=503, json={"error": {"code": "SUPABASE_UNAVAILABLE"}})
            if self.scenario == "consent_unconfirmed" and len(self.patches) == 1:
                return route.fulfill(json=profile)
            self.accepted_at = ACCEPTED_AT
            return route.fulfill(json=self.profile())
        if path == "/api/v1/aesthetics":
            return route.fulfill(json={"items": []})
        if path == f"/api/v1/garment-batches/{self.batch}/drafts":
            assert req.method == "GET" and req.headers.get("authorization", "").startswith("Bearer ")
            self.calls["drafts"] += 1
            assert self.terminal in ("succeeded", "partial_failed")
            return route.fulfill(json={"items": [garment_draft(self.batch)]})
        names = {
            "/api/v1/garment-batches": "batch",
            f"/api/v1/garment-batches/{self.batch}": "read_batch",
            f"/api/v1/garment-batches/{self.batch}/upload-url": "renew",
            f"/api/v1/garment-batches/{self.batch}/complete-upload": "complete",
            f"/api/v1/garment-batches/{self.batch}/analysis-jobs": "start",
            f"/api/v1/analysis-jobs/{self.job}": "poll",
            f"/api/v1/analysis-jobs/{self.job}/retry": "retry",
            "/storage-fixture": "put",
        }
        name = names[path]
        self.calls[name] += 1
        n = self.calls[name]
        if name == "put":
            assert "authorization" not in req.headers and req.method == "PUT"
            assert req.headers["x-test-upload"] == "photo" and req.post_data_buffer == PNG
        else:
            assert req.headers.get("authorization", "").startswith("Bearer ")
            assert req.method == ("GET" if name in ("poll", "read_batch") else "POST")
            if name != "batch":
                assert req.post_data_buffer is None
        if name in ("batch", "start", "retry", "complete"):
            self.keys[name].append(req.headers["idempotency-key"])
        upload = {"url": LIVE + "/storage-fixture", "method": "PUT",
                  "headers": {"Content-Type": "image/png", "x-test-upload": "photo"},
                  "expires_at": "2099-01-01T00:00:00Z"}
        batch = {"id": self.batch, "status": "uploaded" if self.completed else "awaiting_upload"}

        def error(status, code, retryable=False, headers=None):
            return route.fulfill(status=status, headers=headers or {}, json={
                "error": {"code": code, "message": "시험 오류", "retryable": retryable}})

        if name == "batch":
            assert req.post_data_json == {"content_type": "image/png", "file_size": len(PNG)}
            if self.scenario == "lost_create" and n == 1:
                return route.abort()
            return route.fulfill(status=201, json={"batch": batch, "upload": upload})
        if name == "put":
            if self.scenario in ("expired", "renew_race") and n == 1:
                return route.fulfill(status=403, body="expired")
            self.uploaded = True
            if self.scenario == "lost_put":
                return route.abort()
            return route.fulfill(status=200)
        if name == "read_batch":
            return route.fulfill(json=batch)
        if name == "renew":
            assert not self.uploaded
            if self.scenario == "renew_race":
                self.uploaded = True
                return error(409, "INVALID_BATCH_STATE")
            return route.fulfill(json=upload)
        if name == "complete":
            if not self.uploaded:
                return error(409, "UPLOAD_NOT_FOUND", True)
            self.completed = True
            if self.scenario == "lost_complete" and n == 1:
                return route.abort()
            return route.fulfill(json={**batch, "status": "uploaded"})
        assert self.completed
        job = {"id": self.job, "batch_id": self.batch, "status": "queued", "attempt": 1,
               "max_attempts": 3, "retryable": False, "error": None}
        if name == "start":
            if n == 1:
                if self.scenario == "lost_job":
                    return route.abort()
                if self.scenario == "notice":
                    self.accepted_at = None
                    return error(403, "AI_NOTICE_REQUIRED")
                if self.scenario in ("429", "503"):
                    return error(int(self.scenario), "RATE_LIMITED" if self.scenario == "429" else "SUPABASE_UNAVAILABLE",
                                 True, {"Retry-After": "2"})
                if self.scenario == "401":
                    return error(401, "AUTH_REQUIRED")
            assert self.accepted_at
            return route.fulfill(status=202, json=job)
        if name == "retry":
            assert self.scenario in ("retry", "lost_retry", "accepted_retry", "notice_retry")
            if self.scenario == "notice_retry" and n == 1:
                self.accepted_at = None
                return error(403, "AI_NOTICE_REQUIRED")
            assert self.accepted_at
            if self.scenario in ("lost_retry", "accepted_retry") and n == 1:
                return route.abort()
            return route.fulfill(status=202, json=job)
        if self.scenario in ("delay", "switch") and n == 1:
            self.hold = route
            return
        if self.scenario == "reselect" and n == 1:
            return route.fulfill(json={**job, "status": "cancelled"})
        if self.scenario == "running" and n == 1:
            return route.fulfill(json={**job, "status": "running"})
        if self.scenario == "timeout" and self.terminal == "queued":
            return route.fulfill(json=job)
        if self.scenario in ("overlap", "last_attempt", "failed", "retry", "lost_retry", "accepted_retry", "notice_retry") and (
                self.calls["retry"] < (2 if self.scenario in ("lost_retry", "notice_retry") else 1)):
            job.update(status="failed", error={"code": "ANALYSIS_FAILED", "message": "분석 실패"})
            job["retryable"] = self.scenario in ("last_attempt", "retry", "lost_retry", "accepted_retry", "notice_retry")
            if self.scenario == "last_attempt":
                job["attempt"] = 3
            if self.scenario == "overlap":
                job["error"]["code"] = "GARMENTS_OVERLAP"
                job["overlap_regions"] = [{"bbox": [0.1, 0.2, 0.6, 0.8], "category": "top", "overlapped_by_count": 1}]
            return route.fulfill(json=job)
        return route.fulfill(json={**job, "status": self.terminal})


@contextmanager
def mobile(browser, backend=None, *, width=375, probe=True):
    ctx = browser.new_context(viewport={"width": width, "height": 640 if width == 320 else 812},
                              is_mobile=True, has_touch=True)
    try:
        page = ctx.new_page()
        page.set_default_timeout(8000)
        if backend:
            # Seed the SDK's local test session. Exercise the real AccountGate and auth provider.
            ctx.add_init_script("""(() => {
              const user = { id: USER_ID };
              localStorage.setItem('sb-localhost-auth-token', JSON.stringify({
                user, access_token: crypto.randomUUID(), refresh_token: crypto.randomUUID(),
                expires_at: Math.floor(Date.now()/1000)+86400, token_type:'bearer'
              }));
            })()""".replace("USER_ID", json.dumps(backend.user)))
            for pattern in ["**/api/v1/**", "**/storage-fixture", "**/auth/v1/**", "**/review-image/*"]:
                page.route(pattern, backend.respond)
            # Observe the public Context from the real review route without changing application code.
            def observe(route):
                route.fulfill(content_type="application/javascript", body="""
import React from '/node_modules/.vite/deps/react.js';
import RealReview from '/src/pages/closet/ClosetReviewPage.tsx?original';
import {useClosetRegistration} from '/src/pages/closet/closetRegistration.ts';
export default function ReviewProbe() {
  window.reviewHandoff = useClosetRegistration().serverReview;
  return React.createElement(RealReview);
}
""")
            if probe:
                # Vite can add an HMR timestamp to the normal route import.
                page.route(re.compile(r"/src/pages/closet/ClosetReviewPage\.tsx(?:\?t=\d+)?$"), observe)
        yield page
    finally:
        ctx.close()


def choose(page, data=PNG, mime="image/png", label="갤러리 사진"):
    page.get_by_label(label, exact=True).set_input_files({"name": "photo." + mime.split("/")[-1],
                                                         "mimeType": mime, "buffer": data})


def button(page, label):
    return page.get_by_role("button", name=label, exact=True)


def check_scenario(browser, scenario):
    be = Backend(scenario)
    if scenario in ("partial_failed", "cancelled"):
        be.terminal = scenario
    if scenario == "timeout":
        be.terminal = "queued"
    with mobile(browser, be) as page:
        page.goto(LIVE + "/closet/add?mock=empty")
        choose(page)
        analyze = button(page, "이 사진 분석하기")
        expect(analyze).to_be_enabled()
        page.clock.install()
        analyze.evaluate("(el) => { el.click(); el.click(); }")
        heading = page.get_by_role("heading", level=1)
        resume = button(page, "분석 상태 확인")
        if scenario in ("lost_create", "lost_job", "429", "503"):
            expect(resume).to_be_visible()
            if scenario in ("429", "503"):
                resume.click()
                assert be.calls["start"] == 1
                page.clock.fast_forward(2100)
            resume.click()
        if scenario == "401":
            expect(page.get_by_text("로그인 정보를 확인", exact=False).first).to_be_visible()
            assert not be.calls["retry"]
            return
        expect(heading).to_have_text("AI 분석을 기다리고 있어요")
        page.clock.fast_forward(2001)
        if scenario == "reselect":
            expect(heading).to_have_text("분석이 중단됐어요")
            button(page, "다른 사진 선택").click()
            be.batch, be.job = str(uuid4()), str(uuid4())
            be.completed = be.uploaded = False
            choose(page)
            analyze.click()
            expect(heading).to_have_text("AI 분석을 기다리고 있어요")
            page.clock.fast_forward(2001)
            expect(heading).to_have_text("1벌의 옷을 찾았어요")
            assert page.evaluate("window.reviewHandoff.jobId") == be.job
            assert all(len(keys) == len(set(keys)) == 2 for keys in be.keys.values())
            return
        if scenario in ("delay", "switch"):
            page.wait_for_timeout(100)
            assert be.hold
            page.clock.fast_forward(20000)
            assert be.calls["poll"] == 1
            if scenario == "switch":
                be.user = str(uuid4())
                switch_account(page, be.user)
                expect(heading).to_have_text("옷 등록하기")
            else:
                button(page, "뒤로 가기").click()
                expect(resume).to_be_visible()
            be.hold.fulfill(json={"id": be.job, "batch_id": be.batch, "status": "succeeded",
                                  "attempt": 1, "max_attempts": 3, "retryable": False, "error": None})
            if scenario == "switch":
                expect(heading).to_have_text("옷 등록하기")
                assert "/review" not in page.url and be.calls["start"] == 1
                return
            resume.click()
        if scenario == "running":
            expect(heading).to_have_text("AI가 옷을 분리하고 있어요")
            page.clock.fast_forward(4001)
        if scenario == "timeout":
            page.clock.fast_forward(300001)
            expect(heading).to_have_text("응답을 기다리고 있어요")
            be.terminal = "succeeded"
            resume.click()
        if scenario in ("failed", "cancelled", "last_attempt", "overlap"):
            expect(heading).to_have_text({"cancelled": "분석이 중단됐어요", "overlap": "옷이 서로 겹쳐 있어요"}.get(scenario, "분석을 완료하지 못했어요"))
            expect(button(page, "다시 분석하기")).to_have_count(0)
            if scenario == "overlap":
                image = page.get_by_alt_text("옷이 겹친 원본 사진")
                region = image.locator("../span").bounding_box()
                original = image.bounding_box()
                assert abs(region["width"] / original["width"] - .5) < .01
                assert abs(region["y"] - original["y"] - original["height"] * .2) < 1
            assert be.calls["retry"] == 0
            return
        if scenario in ("retry", "lost_retry", "accepted_retry"):
            button(page, "다시 분석하기").click()
            if scenario in ("lost_retry", "accepted_retry"):
                resume.click()
                if scenario == "lost_retry":
                    button(page, "다시 분석하기").click()
            if scenario != "accepted_retry":
                expect(heading).to_have_text("AI 분석을 기다리고 있어요")
                page.clock.fast_forward(2001)
        expect(heading).to_have_text("1벌의 옷을 찾았어요")
        if scenario == "partial_failed":
            expect(page.get_by_text("일부 옷의 분석이 끝나지 않았어요.", exact=False)).to_be_visible()
        assert page.evaluate("window.reviewHandoff") == {
            "mode": "server", "userId": be.user, "batchId": be.batch, "jobId": be.job, "status": be.terminal}
        expect(button(page, "저장하기")).to_be_enabled()
        expect(page.get_by_text("시연용 Mock 분석 결과예요")).to_have_count(0)
        assert be.calls["drafts"] == 1
        before = be.calls["poll"]
        page.clock.fast_forward(30000)
        assert be.calls["poll"] == before
        assert be.calls["put"] == (2 if scenario == "expired" else 1)
        assert be.calls["batch"] == (2 if scenario == "lost_create" else 1)
        assert be.calls["start"] == (2 if scenario in ("lost_job", "429", "503") else 1)
        if scenario in ("expired", "lost_put", "lost_complete"):
            assert be.calls["read_batch"] == 1
        assert be.calls["renew"] == (1 if scenario in ("expired", "renew_race") else 0)
        if scenario in ("lost_retry", "accepted_retry"):
            assert be.calls["retry"] == (2 if scenario == "lost_retry" else 1)
        assert all(len(set(keys)) == 1 for keys in be.keys.values())
        assert len({keys[0] for keys in be.keys.values()}) == len(be.keys)


def switch_account(page, user_id):
    page.evaluate(r"""async id => {
      const {auth} = await import('/src/services/auth.ts');
      const enc = x => btoa(JSON.stringify(x)).replace(/=/g,'').replace(/\+/g,'-').replace(/\//g,'_');
      const jwt = [enc({alg:'HS256'}),enc({sub:id,exp:Math.floor(Date.now()/1000)+8000}), 'AAAA'].join('.');
      const {error} = await auth.setSession({access_token:jwt, refresh_token:crypto.randomUUID()});
      if (error) throw Error('local account switch failed');
    }""", user_id)


def check_consent(browser, scenario):
    be = Backend(scenario)
    with mobile(browser, be) as page:
        page.goto(LIVE + "/closet/add")
        choose(page)
        analyze = button(page, "이 사진 분석하기")
        preview = page.get_by_alt_text("선택한 사진 미리보기")
        expect(preview).to_be_visible()
        original = preview.get_attribute("src")
        page.clock.install()
        analyze.click()
        dialog = page.get_by_role("dialog", name="AI 분석 이용 안내")
        if scenario == "notice_retry":
            expect(page.get_by_role("heading", name="AI 분석을 기다리고 있어요")).to_be_visible()
            page.clock.fast_forward(2001)
            button(page, "다시 분석하기").click()
        elif scenario == "consent_unknown_accepted":
            expect(page.get_by_role("heading", name="AI 분석을 기다리고 있어요")).to_be_visible()
            assert be.calls["profile_get"] == 2 and not be.patches
        elif scenario == "consent_unknown_unavailable":
            expect(page.get_by_role("alert")).to_contain_text("동의 상태를 확인하지 못했어요")
            assert be.calls["profile_get"] == 2 and not be.patches and not be.calls["batch"]
            return

        if scenario != "consent_unknown_accepted":
            expect(dialog).to_be_visible()
            assert not be.patches
            if scenario.startswith("consent_"):
                assert not be.calls["batch"] and not be.calls["put"] and not be.calls["start"]
            if scenario == "consent_unknown":
                assert be.calls["profile_get"] == 2
            if scenario == "consent_cancel" or scenario == "notice":
                button(page, "취소").click()
                expect(dialog).to_have_count(0)
                expect(preview).to_have_attribute("src", original)
                assert not be.patches
                if scenario == "consent_cancel":
                    assert not be.calls["batch"] and not be.calls["start"]
                    return
                assert be.calls["batch"] == be.calls["put"] == be.calls["start"] == 1
                analyze.click()
                expect(dialog).to_be_visible()
            consent = button(page, "동의하고 분석하기")
            consent.evaluate("(el) => { el.click(); el.click(); }")
            if scenario in ("consent_failure", "consent_unconfirmed"):
                expect(dialog.get_by_role("alert")).to_contain_text("동의를 저장하지 못했어요")
                assert len(be.patches) == 1 and not be.calls["batch"]
                consent.click()
            if scenario in ("consent_switch", "consent_logout"):
                expect(button(page, "저장 중…")).to_be_disabled()
                page.wait_for_timeout(100)
                assert be.hold and len(be.patches) == 1
                previous_profile = {**be.profile(), "ai_notice_accepted_at": ACCEPTED_AT}
                if scenario == "consent_switch":
                    be.user = str(uuid4())
                    switch_account(page, be.user)
                    expect(page.get_by_role("heading", name="옷 등록하기")).to_be_visible()
                else:
                    page.evaluate("""async () => {
                      const {auth} = await import('/src/services/auth.ts');
                      await auth.signOut({scope: 'local'});
                    }""")
                    page.wait_for_url("**/login")
                be.hold.fulfill(json=previous_profile)
                expect(dialog).to_have_count(0)
                if scenario == "consent_switch":
                    choose(page)
                    analyze.click()
                    expect(dialog).to_be_visible()
                assert len(be.patches) == 1 and not be.calls["batch"] and not be.calls["start"]
                return

        expect(page.get_by_role("heading", name="AI 분석을 기다리고 있어요")).to_be_visible()
        page.clock.fast_forward(2001)
        expect(page.get_by_role("heading", name="1벌의 옷을 찾았어요")).to_be_visible()
        expect(button(page, "저장하기")).to_be_enabled()
        expect(page.get_by_text("시연용 Mock 분석 결과예요")).to_have_count(0)
        assert be.calls["drafts"] == 1
        assert page.evaluate("window.reviewHandoff") == {
            "mode": "server", "userId": be.user, "batchId": be.batch, "jobId": be.job,
            "status": "succeeded",
        }
        assert be.calls["batch"] == be.calls["put"] == be.calls["complete"] == 1
        assert be.calls["start"] == (2 if scenario == "notice" else 1)
        assert be.calls["retry"] == (2 if scenario == "notice_retry" else 0)
        assert len(set(be.keys["start"])) == 1
        if scenario == "notice_retry":
            assert len(set(be.keys["retry"])) == 1
        expected_patches = 2 if scenario in ("consent_failure", "consent_unconfirmed") else 1
        assert len(be.patches) == (0 if scenario == "consent_unknown_accepted" else expected_patches)


def check_profile_edit(browser):
    be = Backend("profile")
    with mobile(browser, be) as page:
        page.goto(LIVE + "/mypage/profile")
        button(page, "프로필 수정").click()
        page.get_by_role("textbox", name="닉네임").fill("수정된 닉네임")
        button(page, "저장하기").click()
        expect(page.get_by_role("heading", name="수정된 닉네임")).to_be_visible()
        expect(page.get_by_role("link", name="인스타그램 · example.com/existing")).to_be_visible()
        assert be.patches == [{"display_name": "수정된 닉네임"}]


def demo_checks(browser):
    with mobile(browser) as page:
        page.goto(DEMO + "/closet")
        button(page, "옷 등록하기").click()
        for data, mime, message in [(b"x", "image/heic", "JPG"), (b"", "image/png", "읽지")]:
            choose(page, data, mime)
            expect(page.get_by_role("alert")).to_contain_text(message)
        result = page.evaluate("""async () => {
          const {checkPhoto} = await import('/src/apis/upload.ts');
          const accepted = (type, size) => {
            try {checkPhoto(new Blob([new Uint8Array(size)],{type})); return true} catch {return false}
          };
          return ['image/jpeg','image/png','image/webp'].every(t => accepted(t, 20*1024*1024)) &&
                 !accepted('image/png', 20*1024*1024+1)
        }""")
        assert result
        expect(page.get_by_label("카메라 사진")).to_have_attribute("accept", "image/*")
        expect(page.get_by_label("갤러리 사진")).to_have_attribute("accept", "image/jpeg,image/png,image/webp")
        choose(page, label="카메라 사진")
        preview = page.get_by_alt_text("선택한 사진 미리보기")
        expect(preview).to_be_visible()
        original = preview.get_attribute("src")
        button(page, "다른 사진 선택").click()
        picker = page.get_by_role("dialog", name="옷 등록하기")
        expect(picker).to_be_visible()
        page.get_by_label("갤러리 사진").dispatch_event("cancel")
        expect(picker).to_have_count(0)
        expect(preview).to_have_attribute("src", original)
        button(page, "다른 사진 선택").click()
        choose(page)
        expect(preview).not_to_have_attribute("src", original)
        assert page.evaluate("async u => {try { await fetch(u); return false } catch { return true }}", original)
        button(page, "이 사진 분석하기").click()
        expect(page.get_by_role("heading", name="3벌의 옷을 찾았어요")).to_be_visible()
        button(page, "저장하기").click()
        page.wait_for_url("**/closet")
        for mock, title in [("empty", "옷을 인식하지 못했어요"), ("error", "분석을 완료하지 못했어요")]:
            page.goto(DEMO + "/closet/add?mock=" + mock)
            choose(page)
            button(page, "이 사진 분석하기").click()
            expect(page.get_by_role("heading", name=title)).to_be_visible()


if __name__ == "__main__":
    import sys
    from shutil import which

    cases = sys.argv[1:] or ["running", "partial_failed", "expired", "lost_put", "lost_complete",
        "renew_race", "accepted_retry", "reselect", "lost_create", "lost_job", "failed", "cancelled", "last_attempt", "retry", "lost_retry",
        "delay", "timeout", "switch", "401", "429", "503", "overlap", "demo", "profile", *CONSENT_CASES]
    with sync_playwright() as runner:
        browser = runner.chromium.launch(executable_path=which("chromium"), args=["--no-sandbox"])
        for case in cases:
            if case == "demo":
                demo_checks(browser)
            elif case == "profile":
                check_profile_edit(browser)
            elif case in CONSENT_CASES:
                check_consent(browser, case)
            else:
                check_scenario(browser, case)
            print("PASS", case, flush=True)
        browser.close()
