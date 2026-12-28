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
        # Administration is a local, read-only preview, not an auth bypass for the commercial app.
        admin_reports=[]
        for size,viewport in visual.VIEWPORTS.items():
            for theme in ("light","dark"):
                ctx=browser.new_context(viewport=viewport,color_scheme=theme,service_workers="block")
                extr=[]; errors=[]
                def admin_route(r):
                    if r.request.url==visual.URL:
                        r.fulfill(status=200,content_type="text/html",body=html)
                    else:
                        extr.append(r.request.method);r.abort()
                ctx.route("**/*",admin_route)
                page=ctx.new_page()
                page.on("pageerror",lambda e:errors.append(str(e)))
                page.goto(visual.URL)
                page.get_by_role("button",name="Menu da conta").click()
                page.get_by_role("button",name="Acesso administrativo TESTE").click()
                expect(page.locator("#privatePanel")).to_be_visible()
                expect(page.locator("#loginBox")).to_be_hidden()
                expect(page.locator("#privatePanel .testAdminBadge")).to_contain_text("SOMENTE CONSULTA")
                expect(page.locator("#supabaseSettingsHint")).to_contain_text("desativada")
                for label,panel,marker in [
                    ("Produtos","admin","Modelo Teste A"),
                    ("Pedidos / faturamento","ordersAdmin","TEST-001"),
                    ("Clientes / permissões","clientsAdmin","CLIENTE TESTE 01"),
                    ("Identidade visual","visualIdentityAdmin","Salvar identidade"),
                    ("Catálogo Visual","visualMediaAdmin","Portada"),
                    ("Owner / segurança","ownerSecurityModal","Nenhuma conta Owner autenticada"),
                ]:
                    page.locator("#privatePanel").get_by_role("button",name=label).click()
                    scope=page.locator("#"+panel)
                    expect(scope).to_be_visible()
                    expect(scope).to_contain_text(marker)
                    expect(scope.locator(".testAdminBadge")).to_be_visible()
                    for selector in {"admin":["#newName","button[onclick='addProduct()']"],"ordersAdmin":["button[onclick*='catalogV13AdminAction']"],"clientsAdmin":["input[type=checkbox]","button[onclick*='saveClientCustomPrices']"],"visualIdentityAdmin":["#visualBrandName","button[onclick='saveVisualIdentity()']"],"visualMediaAdmin":["input[type=file]","button[onclick*='deleteVisualMedia']"],"ownerSecurityModal":["#staffEmail","#ownerNewRecoveryKey","button[onclick='saveStaffAccess()']"]}[panel]:
                        expect(scope.locator(selector).first).to_be_disabled()
                    assert scope.evaluate("""el => Array.from(el.querySelectorAll('input,textarea,select')).every(x=>x.disabled||x.id==='visualMediaProduct')""")
                    assert scope.evaluate("""el => el.scrollWidth <= el.clientWidth + 2"""), (size,theme,panel)
                    page.screenshot(path=str(visual.OUT/"current"/("admin-"+size+"-"+theme+"-"+panel+".png")))
                    if panel=="ownerSecurityModal":
                        scope.get_by_role("button",name="Fechar",exact=True).click()
                    else:
                        scope.locator(".adminBack").click()
                    expect(scope).to_be_hidden()
                assert page.evaluate("centralAdminToken() === '' && !clientSession && !centralAdminSession")
                assert page.evaluate("""async () => { for (const call of [()=>almamackRpc('catalog_v13_admin_action'),()=>api('rpc/almamack_admin_set_client_vip')]) { try {await call();return false} catch(e){} } return true }""")
                page.locator("#privatePanel").get_by_role("button",name="Sair").click() if page.locator("#privatePanel").get_by_role("button",name="Sair").count()==1 else page.locator("#privatePanel .adminBack").click()
                expect(page.locator("#privatePanel")).to_be_hidden()
                expect(page.locator("#catalog details.card[data-product-id='901']")).to_be_visible()
                assert page.evaluate("window.localStorage.length")==0
                assert not extr,extr
                assert not errors,errors
                page.reload()
                expect(page.locator("#privatePanel")).to_be_hidden()
                assert not page.evaluate("adminUnlocked")
                ctx.close()
                admin_reports.append({"viewport":size,"theme":theme,"panels":6,"external_requests":0,"status":"passed"})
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
print(json.dumps({"visual":reports,"admin":admin_reports,"captures":52,"isolated_checkout":"passed","external_requests":0},ensure_ascii=False))
