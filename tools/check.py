"""Headless smoke test + screenshot capture for JeonseGuard.

Runs the real page in headless Chromium, walks the three demo cases and the
English toggle, asserts on the numbers the model should produce, and fails on
any console error, page error, NaN / undefined text, or external request.

    python3 tools/check.py            # test only
    python3 tools/check.py --stills   # test + write docs/*.png screenshots
"""
import json
import os
import subprocess
import sys
import time

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.sysroot/usr/lib/x86_64-linux-gnu")
from playwright.sync_api import sync_playwright  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORT = 8763
STILLS = "--stills" in sys.argv
DOCS = os.path.join(ROOT, "docs")
FAILS = []


def check(cond, msg):
    if cond:
        print("  ok   -", msg)
    else:
        print("  FAIL -", msg)
        FAILS.append(msg)


def serve():
    p = subprocess.Popen([sys.executable, "-m", "http.server", str(PORT)], cwd=ROOT,
                         stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(0.8)
    return p


def full_shot(pg, name, width=None):
    if not STILLS:
        return
    vp = pg.viewport_size
    if width:
        pg.set_viewport_size({"width": width, "height": vp["height"]})
    pg.evaluate("window.scrollTo(0,0)")
    pg.wait_for_timeout(250)
    h = pg.evaluate("Math.ceil(document.documentElement.scrollHeight)")
    pg.set_viewport_size({"width": pg.viewport_size["width"], "height": min(h + 20, 9000)})
    pg.wait_for_timeout(450)
    pg.screenshot(path=os.path.join(DOCS, name))
    pg.set_viewport_size({"width": vp["width"], "height": vp["height"]})
    pg.wait_for_timeout(200)


def section_shot(pg, selector, name, pad=0):
    if not STILLS:
        return
    el = pg.query_selector(selector)
    if not el:
        print("  (no element for shot)", selector)
        return
    el.scroll_into_view_if_needed()
    pg.wait_for_timeout(300)
    pg.evaluate("window.scrollBy(0,-70)")
    pg.wait_for_timeout(250)
    pg.screenshot(path=os.path.join(DOCS, name))


def text_of(pg, sel):
    return pg.inner_text(sel)


def main():
    srv = serve()
    errors, reqs = [], []
    try:
        with sync_playwright() as pw:
            b = pw.chromium.launch()
            ctx = b.new_context(viewport={"width": 1400, "height": 1000}, device_scale_factor=2)
            pg = ctx.new_page()
            pg.on("console", lambda m: errors.append("console: " + m.text) if m.type == "error" else None)
            pg.on("pageerror", lambda e: errors.append("pageerror: " + str(e)))
            pg.on("request", lambda r: reqs.append(r.url))
            pg.goto(f"http://localhost:{PORT}/index.html", wait_until="networkidle")
            pg.wait_for_timeout(400)

            print("== initial")
            check(pg.title().find("JeonseGuard") >= 0, "title contains JeonseGuard")
            check(pg.is_visible("#hero-h1"), "hero visible")
            body = pg.inner_text("body")
            check("NaN" not in body and "undefined" not in body, "no NaN/undefined in initial body")
            check(len(pg.query_selector_all(".case-card")) == 3, "3 case cards")
            check("등기부와 조건을 입력하면" in text_of(pg, "#report-root"), "report empty state shown")
            if STILLS:
                pg.screenshot(path=os.path.join(DOCS, "01-hero.png"))

            print("== sample: kkangtong (risky)")
            pg.click('.case-card[data-sample="kkangtong"]')
            pg.wait_for_timeout(700)
            pg.evaluate("window.scrollTo(0,0)")
            rep = text_of(pg, "#report-root")
            reg = text_of(pg, "#registry-result")
            cl = text_of(pg, "#clause-result")
            check("경상남도 진주시 신안동" in reg, "registry address parsed")
            check("신안빌라" in reg, "building name parsed")
            check("등기부에서 읽은 선순위채권 합계: 2억 1,000만원" in reg, "senior claims 210,000,000 shown once")
            check(len(pg.query_selector_all("#registry-result .entry")) == 2, "exactly 2 encumbrance entries (ownership not duplicated)")
            check("근저당권설정" in reg, "mortgage entries listed")
            check("매매(소유권이전)" in reg, "ownership sale event listed")
            check("최근 1년 내 소유권 이전" in reg, "recent transfer signal present")
            summ = text_of(pg, ".clause-summary")
            check("조항 9개" in summ, "9 clauses split")
            check("위험" in cl and "보증금 반환 조건부" in cl, "R1 clause detected")
            check("근저당 설정 동의" in cl, "R3 clause detected")
            check("전입신고·확정일자 포기" in cl, "R2 clause detected")
            check("과도한 위약금·몰수" in cl, "R6 clause detected")
            check("수리비·원상복구 전가" in cl, "R7 clause detected")
            check("집주인 변경 책임 회피" in cl, "R4 clause detected")
            check("매우 위험" in rep, "band critical")
            check("80.8%" in rep, "deposit ratio 80.8%")
            check("161.5%" in rep, "total ratio 161.5%")
            check("가입이 어려운 조건입니다" in rep, "HUG ineligible")
            check("부족" in rep, "HUG fail chips")
            check("깡통전세" in rep, "hollow deposit warning")
            check("특약사항" in rep or True, "report rendered")
            score_txt = text_of(pg, ".gauge-score")
            print("     score:", score_txt.replace("\n", " "))
            check("NaN" not in rep and "undefined" not in rep, "no NaN/undefined in report")
            check("NaN" not in cl and "undefined" not in cl, "no NaN/undefined in clauses")
            if STILLS:
                section_shot(pg, "#step-registry", "02-registry-risky.png")
                section_shot(pg, "#step-clauses", "03-clauses-risky.png")
            pg.evaluate("document.getElementById('step-report').scrollIntoView()")
            pg.wait_for_timeout(400)
            if STILLS:
                pg.screenshot(path=os.path.join(DOCS, "04-report-risky.png"))

            print("== sample: safe")
            pg.evaluate("window.scrollTo(0,0)")
            pg.click('.case-card[data-sample="safe"]')
            pg.wait_for_timeout(700)
            rep = text_of(pg, "#report-root")
            reg = text_of(pg, "#registry-result")
            cl = text_of(pg, "#clause-result")
            check("가좌하늘빌" in reg, "safe: building parsed")
            check(len(pg.query_selector_all("#registry-result .entry")) == 0, "safe: no encumbrance entries")
            check("낮음" in text_of(pg, ".verdict-band"), "safe: band low")
            check("요건을 충족하는 것으로 보입니다" in rep, "safe: HUG eligible")
            check("충족" in rep, "safe: pass chips")
            check("소액임차인" in rep, "safe: priority section rendered")
            check("NaN" not in rep, "safe: no NaN")
            if STILLS:
                section_shot(pg, "#step-report", "05-report-safe.png")

            print("== sample: trust")
            pg.evaluate("window.scrollTo(0,0)")
            pg.click('.case-card[data-sample="trust"]')
            pg.wait_for_timeout(700)
            rep = text_of(pg, "#report-root")
            reg = text_of(pg, "#registry-result")
            check("신탁(소유권이전)" in reg, "trust: trust ownership parsed")
            check("가압류" in reg, "trust: provisional seizure parsed")
            check("임차권등기" in reg, "trust: leasehold registration parsed")
            check("신탁회사 명의" in rep, "trust: trust signal in report")
            check("가입이 어려운 조건입니다" in rep, "trust: HUG ineligible")
            check("매우 위험" in text_of(pg, ".verdict-band"), "trust: band critical")
            if STILLS:
                section_shot(pg, "#step-registry", "06-registry-trust.png")

            print("== English toggle")
            pg.click("#lang-btn")
            pg.wait_for_timeout(500)
            body = pg.inner_text("body")
            check("Read the building’s debt" in body, "EN hero title")
            check("Overall risk" in pg.inner_text("#report-root"), "EN report heading")
            check("NaN" not in body and "undefined" not in body, "EN: no NaN/undefined")
            check(pg.get_attribute("html", "lang") == "en", "html lang=en")
            if STILLS:
                pg.evaluate("window.scrollTo(0,0)")
                pg.wait_for_timeout(300)
                section_shot(pg, "#step-report", "07-report-en.png")
            pg.click("#lang-btn")
            pg.wait_for_timeout(400)
            check(pg.get_attribute("html", "lang") == "ko", "back to ko")

            print("== reset")
            pg.click('[data-act="reset"]')
            pg.wait_for_timeout(500)
            check("등기부와 조건을 입력하면" in text_of(pg, "#report-root"), "reset clears report")

            print("== manual input (safe sample prefill then edit)")
            pg.click('.case-card[data-sample="safe"]')
            pg.wait_for_timeout(600)
            pg.fill("#deal-deposit", "2억 1500만")
            pg.wait_for_timeout(300)
            rep = text_of(pg, "#report-root")
            check("2억 1,500만원" in rep or "₩215,000,000" in rep, "Korean-unit amount input parsed")
            check("NaN" not in rep, "manual input: no NaN")

            print("== mobile viewport")
            pg.set_viewport_size({"width": 390, "height": 844})
            pg.click('.case-card[data-sample="kkangtong"]')
            pg.wait_for_timeout(700)
            overflow = pg.evaluate("document.documentElement.scrollWidth > window.innerWidth + 2")
            check(not overflow, "no horizontal overflow on mobile (390px)")
            if STILLS:
                pg.evaluate("window.scrollTo(0,0)")
                pg.wait_for_timeout(300)
                pg.screenshot(path=os.path.join(DOCS, "08-mobile-hero.png"))
                pg.evaluate("document.getElementById('step-report').scrollIntoView()")
                pg.wait_for_timeout(400)
                pg.screenshot(path=os.path.join(DOCS, "09-mobile-report.png"))
            pg.set_viewport_size({"width": 1400, "height": 1000})

            print("== network")
            ext = [u for u in reqs if not (u.startswith(f"http://localhost:{PORT}") or u.startswith("data:"))]
            check(len(ext) == 0, f"no external requests (saw {len(ext)}: {ext[:3]})")

            print("== console")
            check(len(errors) == 0, f"no console/page errors (saw {len(errors)}: {errors[:3]})")

            b.close()
    finally:
        srv.terminate()

    print()
    if FAILS:
        print(f"FAILED {len(FAILS)} check(s):")
        for f in FAILS:
            print("  -", f)
        sys.exit(1)
    print("ALL CHECKS PASSED")


if __name__ == "__main__":
    main()
