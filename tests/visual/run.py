"""Offline UI smoke tests, screenshots and explicit reference comparison."""
import argparse
from io import BytesIO
import json
import re
import sys
import traceback
from pathlib import Path
from html.parser import HTMLParser
from urllib.parse import quote, urlparse

from PIL import Image, ImageChops
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / ".visual-output"
BASELINES = Path(__file__).with_name("baselines")
URL = "http://catalogo.test/index.html"
VIEWPORTS = {"mobile": {"width": 390, "height": 844},
             "desktop": {"width": 1280, "height": 900}}
SCENES = ("inicio", "favoritos", "filtros", "detalle", "color", "guia", "carrito", "menu")
EXPECTED = {f"{size}-{theme}-{scene}.png" for size in VIEWPORTS
            for theme in ("light", "dark") for scene in SCENES}
# Reference tolerance: pixel is different if any RGB channel changes by >16.
MAX_DIFFERENCE = 0.005


def image(color):
    # Intentionally synthetic image, no external resources or customer data.
    return "data:image/svg+xml," + quote(
        f'<svg xmlns="http://www.w3.org/2000/svg" width="320" height="420">'
        f'<rect width="320" height="420" fill="#e6e1dc"/>'
        f'<path d="M130 44 L150 70 170 70 190 44 206 126 186 164 245 373 75 373 134 164 114 126Z" fill="{color}"/>'
        "</svg>"
    )


def fixture():
    result = []
    for pid, name, color in [(901, "Modelo Teste A", "#78334e"), (902, "Modelo Teste B", "#24668c")]:
        sizes = ["P = 36", "M = 38", "G = 40"]
        colors = [("Marsala", "#78334e"), ("Royal", "#24668c")]
        variants = [{"name": n, "color": h, "image": image(h), "centralRows": {
            size: {"id": f"test-{pid}-{n}-{i}", "stock_reservado": 0, "activo": True}
            for i, size in enumerate(sizes)}} for n, h in colors]
        result.append({"id": pid, "name": name, "image": image(color),
                       "gallery": [image("#535353")], "variants": variants,
                       "sizes": sizes, "retailPrice": 200, "wholesalePrice": 160,
                       "wholesaleMinQty": 3, "stock": {f"{n}|||{s}": 4
                       for n, _ in colors for s in sizes}})
    return result


def visible(page, selector):
    expect(page.locator(selector)).to_be_visible()


def hidden(page, selector):
    expect(page.locator(selector)).to_be_hidden()


def capture(page, name):
    # Animations/transient toasts do not form part of approved references.
    page.evaluate("document.fonts.ready")
    page.screenshot(path=str(OUT / "current" / name), animations="disabled",
                    caret="hide", style="#toast { visibility: hidden !important; }")


def check_initial_profile(html):
    class ProfileParser(HTMLParser):
        def __init__(self):
            super().__init__()
            self.tags = {}
            self.texts = {}
            self.current = None
        def handle_starttag(self, tag, attrs):
            a = dict(attrs)
            if a.get("id") in {"accountAvatarImg", "accountEditAvatarImg",
                               "drawerClientName", "drawerClientDocument", "drawerClientRank",
                               "drawerSessionLabel", "clientAccountBar"}:
                self.tags[a["id"]] = a
                self.current = a["id"]
            else:
                self.current = None
        def handle_endtag(self, tag):
            self.current = None
        def handle_data(self, data):
            if self.current:
                self.texts[self.current] = data.strip()
    parser = ProfileParser()
    parser.feed(html.split("<script>\n\nlet appModalResolver", 1)[0])
    assert "src" not in parser.tags["accountAvatarImg"]
    assert "src" not in parser.tags["accountEditAvatarImg"]
    assert parser.texts["drawerClientName"] == "Visitante"
    assert parser.texts["drawerClientDocument"] == "Documento: —"
    assert parser.texts["drawerClientRank"] == "Sem sessão"
    assert parser.texts.get("clientAccountBar", "") == ""


def scenario(browser, size, viewport, theme, html):
    blocked = []
    writes = []
    errors = []
    interaction_failures = []
    context = browser.new_context(viewport=viewport, device_scale_factor=1,
                                  locale="pt-BR", timezone_id="America/Sao_Paulo",
                                  color_scheme=theme, service_workers="block",
                                  reduced_motion="reduce")
    try:
        # No server, no environment variables or secrets. Every request is intercepted.
        def route_handler(route):
            req = route.request
            if req.url == URL and req.method == "GET":
                route.fulfill(status=200, content_type="text/html; charset=utf-8", body=html)
            else:
                # Record only counts/host, never URLs, headers, bodies or tokens.
                blocked.append(urlparse(req.url).hostname or "other")
                if req.method not in ("GET", "HEAD", "OPTIONS"):
                    writes.append(req.method)
                route.abort()
        context.route("**/*", route_handler)
        context.add_init_script(script=f"""
          localStorage.clear();
          localStorage.setItem('br_products_cache', JSON.stringify({json.dumps(fixture())}));
          localStorage.setItem('catalog_dark_mode_v1', {json.dumps(theme)});
        """)
        page = context.new_page()
        page.set_default_timeout(6000)
        page.on("pageerror", lambda error: errors.append(type(error).__name__))
        page.goto(URL, wait_until="domcontentloaded")
        card = page.locator('#catalog details.card[data-product-id="901"]')
        expect(card).to_be_visible()
        expect(page.locator("#catalog details.card")).to_have_count(2)
        expect(page.locator("#drawerClientName")).to_have_text("Visitante")
        expect(page.locator("body")).to_have_class(
            re.compile(r"\bcatalog-dark-mode\b") if theme == "dark" else
            re.compile(r"^(?!.*\bcatalog-dark-mode\b).*$"))
        visible(page, "#floatingCartBubble")
        bubble = page.locator("#floatingCartBubble").bounding_box()
        assert bubble and bubble["x"] + bubble["width"] <= viewport["width"] + 1
        assert bubble["y"] + bubble["height"] <= viewport["height"] + 1
        assert bubble["x"] > viewport["width"] * .65 and bubble["y"] > viewport["height"] * .65
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"), "Desbordamiento horizontal"
        prefix = f"{size}-{theme}"
        shot = lambda scene: capture(page, f"{prefix}-{scene}.png")
        # Verify actual rendered contrast/brand color in both themes, not only stored tokens.
        for selector in ("#catalogQuickFilters button.active","#floatingCartBubble"):
            expect(page.locator(selector)).to_have_css("background-color","rgb(143, 15, 37)")
            expect(page.locator(selector)).to_have_css("color","rgb(255, 255, 255)")
        shot("inicio")
        # Navigate through both advanced filters and the regular catalog without changing stock.
        page.locator("#advancedFilterButton").click()
        visible(page,"#catalogFilterModal")
        hidden(page,"#floatingCartBubble")
        page.locator("#catalogFilterSizes .catalogSizeChoice").first.click()
        page.locator("#catalogFilterColors .catalogColorChoice").first.click()
        expect(page.locator("#advancedFilterCount")).to_have_text("2")
        assert page.locator(".catalogFilterCard").evaluate("el => el.scrollWidth <= el.clientWidth + 2")
        shot("filtros")
        page.locator(".catalogApplyFilters").click()
        hidden(page,"#catalogFilterModal")
        page.locator("#advancedFilterButton").click()
        page.locator(".catalogClearFilters").click()
        page.locator(".catalogApplyFilters").click()
        hidden(page,"#advancedFilterCount")
        expect(page.locator("#catalog details.card")).to_have_count(2)

        card.locator(".compactFavoriteBtn").click()
        expect(page.locator("#favoritesCount")).to_have_text("1")
        page.locator("#favoritesHeaderBtn").click()
        expect(page.locator("#catalog details.card")).to_have_count(1)
        shot("favoritos")
        page.locator("#favoritesHeaderBtn").click()
        expect(page.locator("#catalog details.card")).to_have_count(2)

        card.locator(".compactProductName").click()
        visible(page, "#productDetailModal")
        hidden(page, "#floatingCartBubble")
        expect(page.locator("#productDetailTitle")).to_have_text("Modelo Teste A")
        expect(page.locator("#productDetailStage img")).to_have_attribute("src", image("#78334e"))
        expect(page.locator("#productDetailOptions .sizeBtn.active")).to_have_css("background-color","rgb(143, 15, 37)")
        expect(page.locator("#productDetailOptions .sizeBtn.active")).to_have_css("color","rgb(255, 255, 255)")
        shot("detalle")
        royal = page.locator("#productDetailOptions .colorOption").filter(has_text="Royal")
        expect(royal.locator(".colorSwatch")).to_have_css("background-color", "rgb(36, 102, 140)")
        royal.locator(".colorName").click()
        expect(page.locator("#productDetailStage img")).to_have_attribute("src", image("#24668c"))
        royal.locator(".plus").click()
        expect(page.locator("#cq901_1")).to_have_value("1")
        shot("color")

        try:
            page.locator("#productDetailModal .modelGuideOpenBtn").click()
        except Exception:
            # Known or new UI defect: record FAILED action, open solely for a
            # diagnostic screenshot and continue other independent checks.
            interaction_failures.append("guia: control no accionable")
            page.evaluate("openModelSizeGuide(901)")
        visible(page, "#modelSizeGuideModal")
        expect(page.locator("#modelGuideRows tr")).to_have_count(3)
        shot("guia")
        page.locator("#modelSizeGuideModal button[aria-label='Fechar']").click()
        hidden(page, "#modelSizeGuideModal")
        page.locator("#productDetailAddBtn").click()
        hidden(page, "#productDetailModal")
        expect(page.locator("#floatingCartCount")).to_have_text("1")
        page.locator("#floatingCartBubble").click()
        visible(page, "#pedido")
        hidden(page, "#floatingCartBubble")
        expect(page.locator("#pedido")).to_have_attribute("data-order-step","review")
        for field in ("#customerName","#customerPhone","#customerNotes"):
            hidden(page, field)
        hidden(page, "#orderSubmit")
        visible(page, "#orderContinue")
        expect(page.locator(".orderQtyInput")).to_have_value("1")
        page.locator(".orderQtyEditor .plus").click()
        expect(page.locator(".orderQtyInput")).to_have_value("2")
        assert page.locator("#pedido").evaluate("el => el.scrollWidth <= el.clientWidth + 2")
        total=page.locator("#pedidoTotais .totalLine.big").inner_text()
        shot("carrito")
        page.locator("#orderContinue").click()
        expect(page.locator("#pedido")).to_have_attribute("data-order-step","checkout")
        visible(page,"#orderCheckout")
        visible(page,"#customerName")
        hidden(page,"#orderReview")
        visible(page,"#orderSubmit")
        assert page.locator("#pedidoTotais .totalLine.big").inner_text()==total
        assert page.locator("#pedido").evaluate("el => el.scrollWidth <= el.clientWidth + 2")
        page.locator("#pedido .orderBack").click()
        expect(page.locator("#pedido")).to_have_attribute("data-order-step","review")
        hidden(page,"#customerName")
        expect(page.locator(".orderQtyInput")).to_have_value("2")
        assert page.locator("#pedidoTotais .totalLine.big").inner_text()==total
        try:
            page.locator("#pedido .orderBack").click()
        except Exception:
            interaction_failures.append("carrito: botón volver no accionable")
            page.evaluate("closeOrder()")
        hidden(page, "#pedido")
        visible(page, "#floatingCartBubble")

        page.get_by_role("button", name="Menu da conta").click()
        visible(page, "#accountDrawer")
        hidden(page, "#floatingCartBubble")
        expect(page.locator("#drawerClientName")).to_have_text("Visitante")
        expect(page.locator("#drawerAccountItem")).to_be_hidden()
        panel = page.locator(".accountDrawerPanel").bounding_box()
        assert panel and panel["x"] <= 5 and panel["width"] < viewport["width"], "Menú no lateral"
        shot("menu")
        page.locator("#darkModeRow").click()
        expect(page.locator("#darkModeRow")).to_have_attribute("aria-checked", "false" if theme == "dark" else "true")
        page.locator("#accountDrawer .accountDrawerClose").click()
        hidden(page, "#accountDrawer")
        # Branding editing is tested with an isolated role fixture only in the raw source.
        # The public Pages demo remains read-only.
        if "AMBIENTE TESTE · DADOS FICTÍCIOS" not in html:
            assert not page.evaluate("canEditVisualIdentity()")
            assert not page.evaluate("storeVisualIdentity({brandName:'Denied'})")
            page.evaluate("window.almamackAccess={role:'admin_total'};openVisualIdentitySettings()")
            visible(page,"#visualIdentityAdmin")
            page.locator("#visualBrandName").fill("Atelier Teste")
            page.locator("#visualPrimaryColor").fill("#d9e8ff")
            page.locator("#visualSecondaryColor").fill("#13487f")
            page.locator("#visualGoldColor").fill("#c4a66c")
            stream=BytesIO()
            Image.new("RGB",(60,40),(45,80,120)).save(stream,format="PNG")
            logo={"name":"logo-teste.png","mimeType":"image/png","buffer":stream.getvalue()}
            page.locator("#visualLogoFile").set_input_files(logo)
            visible(page,"#visualLogoPreviewImg")
            page.locator("#visualIdentityAdmin button[onclick='clearVisualLogo()']").click()
            hidden(page,"#visualLogoPreviewImg")
            page.locator("#visualLogoFile").set_input_files(logo)
            visible(page,"#visualLogoPreviewImg")
            page.locator("#visualIdentityAdmin button[onclick='saveVisualIdentity()']").click()
            hidden(page,"#visualIdentityAdmin")
            expect(page.locator("#catalogBrandName")).to_have_text("Atelier Teste")
            visible(page,"#catalogBrandLogo")
            assert page.evaluate("currentVisualIdentity().logo.startsWith('data:image/png;base64,')")
            assert page.evaluate("currentVisualIdentity().secondary==='#13487f' && currentVisualIdentity().gold==='#c4a66c'")
            expect(page.locator("#catalogQuickFilters button.active")).to_have_css("background-color","rgb(217, 232, 255)")
            expect(page.locator("#catalogQuickFilters button.active")).to_have_css("color","rgb(0, 0, 0)")
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
            # Reapply the persisted branding and check both light/dark contrast decisions.
            page.evaluate("applyVisualIdentity(currentVisualIdentity());openVisualIdentitySettings()")
            expect(page.locator("#visualBrandName")).to_have_value("Atelier Teste")
            visible(page,"#visualLogoPreviewImg")
            page.locator("#visualIdentityAdmin button[onclick='resetVisualIdentity()']").click()
            hidden(page,"#visualLogoPreviewImg")
            page.locator("#visualIdentityAdmin .adminBack").click()
            expect(page.locator("#catalogBrandName")).to_have_text("ELODY ESSÊNCIA")
            hidden(page,"#catalogBrandLogo")
            expect(page.locator("#catalogQuickFilters button.active")).to_have_css("color","rgb(255, 255, 255)")
            page.evaluate("window.almamackAccess={}")
        assert not writes, "Se intentó una escritura: bloqueada"
        assert not errors, f"Errores JS: {len(errors)}"
        return {"scenario": prefix, "status": "failed" if interaction_failures else "passed",
                "interaction_failures": interaction_failures,
                "blocked_requests": len(blocked)}
    finally:
        context.close()


def compare():
    result = []
    if not (BASELINES / "APPROVED.md").is_file():
        result.append({"file": "APPROVED.md", "status": "missing"})
    for filename in sorted(EXPECTED):
        expected, actual = BASELINES / filename, OUT / "current" / filename
        if not expected.is_file() or not actual.is_file():
            result.append({"file": filename, "status": "missing"})
            continue
        with Image.open(expected) as e, Image.open(actual) as a:
            e, a = e.convert("RGB"), a.convert("RGB")
            if e.size != a.size:
                result.append({"file": filename, "status": "dimension_mismatch"})
                continue
            diff = ImageChops.difference(e, a)
            maximum = ImageChops.lighter(ImageChops.lighter(diff.getchannel("R"), diff.getchannel("G")), diff.getchannel("B"))
            changed = sum(maximum.histogram()[17:])
            ratio = changed / (e.width * e.height)
            status = "passed" if ratio <= MAX_DIFFERENCE else "different"
            if status == "different":
                diff.save(OUT / "diff" / filename)
            result.append({"file": filename, "ratio": ratio, "status": status})
    return result


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--mode", required=True, choices=["capture", "compare"])
    mode = parser.parse_args().mode
    for dirname in ("current", "diff"):
        directory = OUT / dirname
        directory.mkdir(parents=True, exist_ok=True)
        for filename in EXPECTED:
            (directory / filename).unlink(missing_ok=True)
    report = {"mode": mode, "approval_record_present": (BASELINES / "APPROVED.md").is_file(), "scenarios": [], "comparisons": []}
    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch()
            try:
                html = (ROOT / "index.html").read_text(encoding="utf-8")
                check_initial_profile(html)
                for size, viewport in VIEWPORTS.items():
                    for theme in ("light", "dark"):
                        try:
                            report["scenarios"].append(scenario(browser, size, viewport, theme, html))
                        except Exception as error:
                            # Avoid leaking DOM content or network headers into public logs.
                            report["scenarios"].append({"scenario": f"{size}-{theme}", "status": "failed",
                                                        "error_type": type(error).__name__,
                                                        "test_line": next((f.lineno for f in reversed(traceback.extract_tb(error.__traceback__)) if Path(f.filename).name == "run.py"), None)})
            finally:
                browser.close()
    except Exception as error:
        report["startup_error"] = type(error).__name__
    if mode == "compare":
        report["comparisons"] = compare()
    report["success"] = (len(report["scenarios"]) == 4 and
                         all(s["status"] == "passed" for s in report["scenarios"]) and
                         len(list((OUT / "current").glob("*.png"))) == len(EXPECTED) and
                         (mode == "capture" or all(c["status"] == "passed" for c in report["comparisons"])))
    (OUT / "report.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(json.dumps(report, indent=2))
    return 0 if report["success"] else 1


if __name__ == "__main__":
    sys.exit(main())
