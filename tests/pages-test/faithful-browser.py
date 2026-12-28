"""Run the original catalog's visual journeys against the generated TEST replica."""
import importlib.util
import json
from pathlib import Path
import sys
import tempfile
from urllib.parse import quote
from playwright.sync_api import sync_playwright, expect

root=Path(__file__).resolve().parents[2]
path=Path(sys.argv[1])
spec=importlib.util.spec_from_file_location("visual",root/"tests/visual/run.py")
visual=importlib.util.module_from_spec(spec)
spec.loader.exec_module(visual)
# Same synthetic SVG as the existing test, matching encodeURIComponent's encoding.
old_image=visual.image
from urllib.parse import unquote
visual.image=lambda color: "data:image/svg+xml,"+quote(unquote(old_image(color).split(",",1)[1]),safe="-_.!~*'()")
html=(path/"index.html").read_text()
assert "AMBIENTE TESTE" in html
reports=[]
with tempfile.TemporaryDirectory(prefix="elody-faithful-captures-") as directory:
    visual.OUT=Path(directory)
    (visual.OUT/"current").mkdir()
    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path=sys.argv[2] if len(sys.argv)>2 else None,args=["--no-sandbox"])
        for size,viewport in visual.VIEWPORTS.items():
            for theme in ("light","dark"):
                res=visual.scenario(browser,size,viewport,theme,html)
                assert res["status"]=="passed",res
                assert res["blocked_requests"]==0,res
                reports.append(res)
        assert len(list((visual.OUT/"current").glob("*.png")))==28
        # Fresh browser context: no injected fixture or prior stored data.
        ctx=browser.new_context(viewport={"width":390,"height":844},service_workers="block")
        external=[]
        def route(r):
            if r.request.url==visual.URL:
                r.fulfill(status=200,content_type="text/html",body=html)
            else:
                external.append(r.request.method)
                r.abort()
        ctx.route("**/*",route)
        page=ctx.new_page()
        page.goto(visual.URL)
        card=page.locator('#catalog details.card[data-product-id="901"]')
        expect(card).to_be_visible()
        card.locator(".compactProductName").click()
        page.locator("#productDetailOptions .colorOption").first.locator(".plus").click()
        page.locator("#productDetailAddBtn").click()
        page.locator("#floatingCartBubble").click()
        expect(page.locator("#customerName")).to_have_attribute("readonly","")
        expect(page.locator("#customerName")).to_have_value("CLIENTE TESTE")
        page.get_by_role("button",name="SIMULAR PEDIDO TESTE").click()
        expect(page.locator("#appModalTitle")).to_have_text("AMBIENTE TESTE")
        expect(page.locator("#appModalMessage")).to_contain_text("Pedido simulado localmente")
        page.reload()
        expect(page.locator("#floatingCartCount")).to_have_text("0")
        assert page.evaluate("window.localStorage.length")==0
        assert not external,external
        ctx.close()
        browser.close()
print(json.dumps({"visual":reports,"captures":28,"isolated_checkout":"passed","external_requests":0},ensure_ascii=False))
