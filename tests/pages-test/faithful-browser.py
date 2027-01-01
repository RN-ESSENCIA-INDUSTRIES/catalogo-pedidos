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
active_version=json.loads((path/"version.json").read_text())["version"]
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
        assert len(list((visual.OUT/"current").glob("*.png")))==32
        # Administration is a local, read-only preview, not an auth bypass for the commercial app.
        admin_reports=[]
        for size,viewport in visual.VIEWPORTS.items():
            for theme in ("light","dark"):
                ctx=browser.new_context(viewport=viewport,color_scheme=theme,service_workers="block")
                extr=[]; errors=[]
                def admin_route(r):
                    if r.request.url==visual.URL:
                        r.fulfill(status=200,content_type="text/html",body=html)
                    elif r.request.url=="http://catalogo.test/version.json" and r.request.method=="GET":
                        r.fulfill(status=200,json={"version":active_version})
                    else:
                        extr.append(r.request.method);r.abort()
                ctx.route("**/*",admin_route)
                page=ctx.new_page()
                page.on("pageerror",lambda e:errors.append(str(e)))
                page.clock.install()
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
                    for selector in {"admin":["#newName","button[onclick='addProduct()']"],"ordersAdmin":["button[onclick*='catalogV13AdminAction']"],"clientsAdmin":["input[type=checkbox]","button[onclick*='saveClientCustomPrices']"],"visualIdentityAdmin":["#visualBrandName","#visualLogoFile","button[onclick='clearVisualLogo()']","button[onclick='saveVisualIdentity()']"],"visualMediaAdmin":["input[type=file]","button[onclick*='deleteVisualMedia']"],"ownerSecurityModal":["#staffEmail","#ownerNewRecoveryKey","button[onclick='saveStaffAccess()']"]}[panel]:
                        expect(scope.locator(selector).first).to_be_disabled()
                    assert scope.evaluate("""el => Array.from(el.querySelectorAll('input,textarea,select')).every(x=>x.disabled||x.id==='visualMediaProduct')""")
                    assert scope.evaluate("""el => el.scrollWidth <= el.clientWidth + 2"""), (size,theme,panel)
                    page.screenshot(path=str(visual.OUT/"current"/("admin-"+size+"-"+theme+"-"+panel+".png")))
                    if panel=="ownerSecurityModal":
                        scope.get_by_role("button",name="Fechar",exact=True).click()
                    else:
                        scope.locator(".adminBack").click()
                    expect(scope).to_be_hidden()
                panel=page.locator("#testBlingPanel")
                state=panel.locator("#testBlingState")
                capture_date=panel.locator("#testBlingDate")
                rows=panel.locator("#testBlingRows li")
                panel.locator("summary").click()
                expect(state).to_contain_text("Aguardando primeira leitura")
                expect(rows).to_have_count(0)
                before=page.evaluate("JSON.stringify({products,order,reservations:[...testReservations]})")
                panel.get_by_role("button",name="Simular leitura agora").click()
                expect(state).to_contain_text("manual")
                expect(rows).to_have_count(2)
                expect(rows.first).to_contain_text("Modelo Teste A · Marsala · P = 36")
                expect(rows.first).to_contain_text("Físico: 6 · Virtual: 4 · Disponível no TESTE: 4")
                manual_time=capture_date.get_attribute("datetime")
                assert manual_time
                page.clock.fast_forward(61_000)
                expect(state).to_contain_text("automática")
                automatic_time=capture_date.get_attribute("datetime")
                assert automatic_time > manual_time
                assert page.evaluate("JSON.stringify({products,order,reservations:[...testReservations]})")==before
                page.evaluate("""() => {
                    products.find(p=>p.id===902).variants.find(v=>v.name==='Royal').centralRows['M = 38'].id='fixture-inválida';
                }""")
                panel.get_by_role("button",name="Simular leitura agora").click()
                expect(state).to_contain_text("indisponível")
                expect(rows).to_have_count(2)
                expect(capture_date).to_have_attribute("datetime",automatic_time)
                page.evaluate("""() => {
                    products.find(p=>p.id===902).variants.find(v=>v.name==='Royal').centralRows['M = 38'].id='test-902-Royal-1';
                }""")
                panel.get_by_role("button",name="Simular leitura agora").click()
                expect(state).to_contain_text("manual")
                assert panel.evaluate("el => el.scrollWidth <= el.clientWidth + 2")
                page.screenshot(path=str(visual.OUT/"current"/("bling-"+size+"-"+theme+".png")))
                recovered_time=capture_date.get_attribute("datetime")
                panel.locator("summary").click()
                page.clock.fast_forward(61_000)
                expect(capture_date).to_have_attribute("datetime",recovered_time)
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
        update_reports=[]
        next_version=("1" if active_version[0]!="1" else "2")+active_version[1:]
        for size,viewport in visual.VIEWPORTS.items():
            for theme in ("light","dark"):
                ctx=browser.new_context(viewport=viewport,color_scheme=theme,service_workers="block")
                violations=[]; errors=[]; visits=[]; marker_requests=[]
                marker={"version":active_version}
                def update_route(r):
                    if r.request.url==visual.URL:
                        visits.append(r.request.method)
                        current=html if len(visits)==1 else html.replace(active_version,next_version)
                        r.fulfill(status=200,content_type="text/html",body=current)
                    elif r.request.url=="http://catalogo.test/version.json" and r.request.method=="GET":
                        marker_requests.append(r.request.url)
                        r.fulfill(status=200,json=marker,headers={"cache-control":"no-store"})
                    else:
                        violations.append(r.request.url)
                        r.abort()
                ctx.route("**/*",update_route)
                page=ctx.new_page()
                page.on("pageerror",lambda e:errors.append(str(e)))
                page.goto(visual.URL)
                banner=page.locator("#testUpdateBanner")
                button=page.locator("#testUpdateRefresh")
                def check_marker():
                    with page.expect_response("**/version.json") as response:
                        page.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
                    assert response.value.ok
                check_marker()
                expect(banner).to_be_hidden()
                marker["version"]="invalid"
                check_marker()
                expect(banner).to_be_hidden()
                card=page.locator('#catalog details.card[data-product-id="901"]')
                card.locator(".compactProductName").click()
                page.locator("#productDetailOptions .colorOption").first.locator(".plus").click()
                page.locator("#productDetailAddBtn").click()
                marker["version"]=next_version
                check_marker()
                expect(banner).to_be_visible()
                expect(button).to_be_disabled()
                assert banner.evaluate("el => el.getBoundingClientRect().top < 30 && el.scrollWidth <= el.clientWidth + 2")
                page.locator("#floatingCartBubble").click()
                expect(page.locator("#testOrderUpdateNotice")).to_be_visible()
                expect(page.locator("#customerName")).to_be_hidden()
                expect(page.locator("#orderSubmit")).to_be_hidden()
                page.locator("#orderContinue").click()
                expect(page.locator("#customerName")).to_be_visible()
                expect(page.locator("#testOrderUpdateNotice")).to_be_visible()
                assert page.evaluate("testReservations.size")==0
                page.screenshot(path=str(visual.OUT/"current"/("checkout-"+size+"-"+theme+".png")))
                page.get_by_role("button",name="SIMULAR PEDIDO TESTE").click()
                expect(page.locator("#appModalMessage")).to_contain_text("Pedido simulado localmente")
                expect(button).to_be_disabled()
                assert len(visits)==1
                page.locator("#appModalOk").click()
                expect(button).to_be_enabled()
                with page.expect_navigation():
                    button.click()
                expect(banner).to_be_hidden()
                check_marker()
                expect(banner).to_be_hidden()
                assert len(visits)==2 and len(marker_requests)==4
                assert not errors,errors
                assert not violations,violations
                ctx.close()
                update_reports.append({"viewport":size,"theme":theme,"status":"passed"})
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
        # An empty order should not expose personal fields or inactive totals/actions.
        page.evaluate("showOrder()")
        expect(page.locator("#pedido")).to_have_attribute("data-order-empty","true")
        expect(page.locator("#pedido .empty")).to_be_visible()
        for selector in ("#orderCheckout","#orderSummaryArea","#orderContinue","#orderSubmit","#orderClear"):
            expect(page.locator(selector)).to_be_hidden()
        page.screenshot(path=str(visual.OUT/"current"/"order-empty-mobile.png"))
        page.locator("#pedido .orderEmptyBack").click()
        expect(page.locator("#pedido")).to_be_hidden()
        card.locator(".compactProductName").click()
        page.locator("#productDetailOptions .colorOption").first.locator(".plus").click()
        page.locator("#productDetailOptions .colorOption").nth(1).locator(".plus").click()
        page.locator("#productDetailAddBtn").click()
        page.locator("#floatingCartBubble").click()
        expect(page.locator("#customerName")).to_be_hidden()
        expect(page.locator("#orderSubmit")).to_be_hidden()
        page.locator("#orderContinue").click()
        expect(page.locator("#customerName")).to_be_visible()
        expect(page.locator("#customerName")).to_have_attribute("readonly","")
        expect(page.locator("#customerName")).to_have_value("CLIENTE TESTE")
        assert page.evaluate("testReservations.size")==0
        page.locator("#pedido .orderBack").click()
        expect(page.locator("#customerName")).to_be_hidden()
        assert page.evaluate("orderSummary().units")==2
        page.locator("#orderContinue").click()
        # Duplicate demand and stale reservations are injected only in the isolated fixture.
        submit=page.get_by_role("button",name="SIMULAR PEDIDO TESTE")
        snapshot=page.evaluate("""() => {
            const p=products.find(p=>p.id===901);
            return {units:orderSummary().units,total:orderSummary().total,
                physical:structuredClone(p.stock),stock:order.map(o=>currentStock(p,o.variant,o.size)),
                lines:structuredClone(order)}
        }""")
        assert snapshot["units"]==2 and snapshot["stock"]==[4,4]
        page.evaluate("order.push({...order[0],qty:4})")
        submit.click()
        expect(page.locator("#appModalMessage")).to_contain_text("solicitado: 5 · disponível: 4")
        assert page.evaluate("testReservations.size")==0
        assert page.evaluate("order.length")==3
        page.locator("#appModalOk").click()
        page.evaluate("order.pop()")
        page.evaluate("""() => {
            const p=products.find(p=>p.id===901),o=order[1];
            p.variants.find(v=>v.name===o.variant).centralRows[o.size].stock_reservado=4;
        }""")
        submit.click()
        expect(page.locator("#appModalMessage")).to_contain_text(snapshot["lines"][1]["variant"])
        expect(page.locator("#appModalMessage")).to_contain_text(snapshot["lines"][1]["size"])
        expect(page.locator("#appModalMessage")).to_contain_text("solicitado: 1 · disponível: 0")
        assert page.evaluate("testReservations.size")==0
        assert page.evaluate("order.length")==2
        assert page.evaluate("currentStock(products.find(p=>p.id===901),order[0].variant,order[0].size)")==4
        page.locator("#appModalOk").click()
        page.evaluate("""() => {
            const p=products.find(p=>p.id===901),o=order[1];
            p.variants.find(v=>v.name===o.variant).centralRows[o.size].stock_reservado=0;
        }""")
        submit.click()
        expect(page.locator("#appModalTitle")).to_have_text("AMBIENTE TESTE")
        expect(page.locator("#appModalMessage")).to_contain_text("Pedido simulado localmente")
        record=page.evaluate("[...testReservations.values()][0]")
        assert record["units"]==2 and record["total"]==snapshot["total"]
        assert sum(line["line_total"] for line in record["items"])==record["total"]
        assert [(line["variant"],line["size"],line["qty"]) for line in record["items"]]==[(o["variant"],o["size"],o["qty"]) for o in snapshot["lines"]]
        assert page.evaluate("products.find(p=>p.id===901).stock")==snapshot["physical"]
        assert page.evaluate("""() => [...testReservations.values()][0].items.map(i=>currentStock(products.find(p=>p.id===901),i.variant,i.size))""")==[3,3]
        page.locator("#appModalOk").click()
        expect(page.locator("#floatingCartCount")).to_have_text("0")
        page.get_by_role("button",name="Menu da conta").click()
        page.get_by_role("button",name="Acesso administrativo TESTE").click()
        page.locator("#privatePanel").get_by_role("button",name="Pedidos / faturamento").click()
        new_order=page.locator("#adminOrdersList .orderHistory").filter(has_text="SIM-001")
        expect(new_order).to_contain_text("RESERVADO")
        expect(new_order).to_contain_text("2 peças")
        new_order.get_by_text("Ver itens").click()
        for line in record["items"]:
            expect(new_order).to_contain_text(line["variant"]+" — "+line["size"])
        expect(page.locator("#orderStats .stat").first).to_contain_text("1")
        assert page.evaluate("window.__adminOrdersCache.filter(o=>o.status==='paid').length")==1
        page.reload()
        expect(page.locator("#floatingCartCount")).to_have_text("0")
        assert page.evaluate("testReservations.size")==0
        assert page.evaluate("window.localStorage.length")==0
        assert not external,external
        ctx.close()
        browser.close()
print(json.dumps({"visual":reports,"admin":admin_reports,"update_notice":update_reports,"captures":65,"bling_simulation":"passed","isolated_checkout":"passed","variant_reservations":"passed","external_requests":0},ensure_ascii=False))
