"""Takes the sales screenshots from the demo (node scripts/demo.mjs must be running).
Needs: pip install playwright && playwright install chromium
Output: marketing/screenshots/*.png  (1440x900 at 2x)"""
import os, sys
from playwright.sync_api import sync_playwright

BASE = os.environ.get("DEMO_URL", "http://127.0.0.1:5950")
OUT = os.path.join(os.path.dirname(__file__), "..", "marketing", "screenshots")
os.makedirs(OUT, exist_ok=True)

def shot(page, name, wait=900):
    page.wait_for_timeout(wait)
    page.screenshot(path=os.path.join(OUT, name + ".png"))
    print("saved", name)

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=2, color_scheme="dark")
    ctx.route("**/fonts.g*/**", lambda r: r.abort())
    page = ctx.new_page()
    page.goto(BASE)
    shot(page, "01-sign-in")
    page.get_by_role("link", name="Connect with Fanvue").click()
    page.wait_for_selector("input[name=username]")
    page.fill("input[name=username]", "lunavale")
    page.fill("input[name=password]", "demo-password-2026")
    page.fill("input[name=password2]", "demo-password-2026")
    shot(page, "02-choose-login", 300)
    page.get_by_role("button", name="Create login and open the console").click()
    page.wait_for_selector("#root *")
    # connect an AI model (the demo one) so a draft can be shown
    r = ctx.request.post(BASE + "/api/ai/config", data={"baseUrl": "http://127.0.0.1:5901/v1", "model": "demo-model", "apiKey": "demo-key"}, headers={"origin": BASE})
    print("ai config", r.status)
    routes = [
        ("03-overview", "overview"), ("04-inbox", "inbox"), ("05-fans", "fans"), ("06-vault", "vault"),
        ("07-storefront", "storefront"), ("08-link-page", "links"), ("09-analytics", "analytics"),
        ("10-posting", "posting"), ("11-approvals", "approvals"),
    ]
    for name, route in routes:
        page.goto(f"{BASE}/#{route}")
        page.wait_for_timeout(500)
        if route == "inbox":
            page.wait_for_timeout(1500)
            page.get_by_role("button", name="AI draft").first.click()
            page.wait_for_timeout(2500)
            page.evaluate("window.scrollTo(0,0); document.querySelectorAll('*').forEach(e => { if (e.scrollTop) e.scrollTop = 0 })")
        shot(page, name, 1200)
        if route == "inbox":
            page.evaluate("window.scrollTo(0, document.body.scrollHeight)")
            shot(page, "04b-inbox-ai-draft", 500)
    page.goto(f"{BASE}/#settings")
    page.wait_for_timeout(800)
    shot(page, "12-settings", 600)
    b.close()
