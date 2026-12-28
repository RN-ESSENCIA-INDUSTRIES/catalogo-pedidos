"""Exercise only the isolated Pages output on a loopback server."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
from threading import Thread

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[2]
PAGES = ROOT / "pages-test"
OUT = ROOT / ".visual-output" / "pages-test"


class Handler(SimpleHTTPRequestHandler):
    def end_headers(self):
        lines = (PAGES / "_headers").read_text().splitlines()
        assert lines[0] == "/*"
        for line in lines[1:]:
            name, value = line.strip().split(": ", 1)
            self.send_header(name, value)
        super().end_headers()

    def log_message(self, *_):
        pass


def assert_fits(page, selector):
    assert page.locator(selector).evaluate(
        "(element) => element.scrollWidth <= element.clientWidth"
    )


def scenario(browser, origin, name, width, height, theme):
    page = browser.new_page(viewport={"width": width, "height": height})
    errors, requests = [], []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("request", lambda request: requests.append(request.url))
    page.route("**/*", lambda route:
               route.continue_() if route.request.url.startswith(origin + "/") else route.abort())
    response = page.goto(origin + "/")
    assert "connect-src 'none'" in response.headers["content-security-policy"]
    expect(page.get_by_text("AMBIENTE TESTE")).to_be_visible()
    if theme == "dark":
        page.get_by_role("button", name="Modo escuro").click()
    assert_fits(page, "html")
    assert page.evaluate("getComputedStyle(document.documentElement).colorScheme") == theme
    page.screenshot(path=str(OUT / f"{name}-{theme}-catalog.png"), full_page=True)

    search = page.get_by_role("searchbox")
    search.fill("sem resultado")
    expect(page.get_by_text("Nenhum modelo encontrado.")).to_be_visible()
    search.fill("iris")
    expect(page.locator("#catalog article")).to_have_count(1)
    search.clear()
    expect(page.locator("#catalog article")).to_have_count(3)
    page.get_by_role("button", name="Ver Aurora Teste").click()
    product = page.get_by_role("dialog", name="Aurora Teste")
    product.get_by_text("Guia de tamanhos").click()
    expect(product.get_by_text("Referência fictícia", exact=False)).to_be_visible()
    assert_fits(page, "#product")
    page.screenshot(path=str(OUT / f"{name}-{theme}-guide.png"))

    product.get_by_label("Tamanho").select_option("G")
    expect(product.get_by_role("button", name="Adicionar ao carrinho")).to_be_disabled()
    product.get_by_label("Tamanho").select_option("P")
    product.get_by_role("button", name="Adicionar ao carrinho").click()
    cart = page.get_by_role("dialog", name="Carrinho de teste")
    expect(cart).to_be_visible()
    increase = cart.get_by_role("button", name="Aumentar", exact=False)
    increase.click()
    expect(increase).to_be_disabled()
    expect(cart.get_by_text("278,00", exact=False)).to_be_visible()
    assert_fits(page, "#cart")
    page.screenshot(path=str(OUT / f"{name}-{theme}-cart.png"))
    cart.get_by_role("button", name="Voltar ao catálogo").click()
    expect(cart).to_be_hidden()
    page.get_by_role("button", name="Carrinho (2)").click()
    decrease = cart.get_by_role("button", name="Diminuir", exact=False)
    decrease.click()
    decrease.click()
    expect(cart.get_by_text("Seu carrinho está vazio.")).to_be_visible()

    # A deliberately attempted loopback connection should be stopped by the deployed CSP.
    blocked = page.evaluate("""() => new Promise((resolve) => {
        const timeout = setTimeout(() => resolve(false), 3000);
        document.addEventListener("securitypolicyviolation", (event) => {
            clearTimeout(timeout);
            resolve(event.effectiveDirective === "connect-src");
        }, { once: true });
        fetch("/probe").catch(() => {});
    })""")
    assert blocked
    cart.get_by_role("button", name="Voltar ao catálogo").click()
    page.get_by_role("button", name="Ver Aurora Teste").click()
    product.get_by_role("button", name="Adicionar ao carrinho").click()
    cart.get_by_role("button", name="Voltar ao catálogo").click()
    expect(page.get_by_role("button", name="Carrinho (1)")).to_be_visible()
    page.reload()
    expect(page.get_by_role("button", name="Carrinho (0)")).to_be_visible()
    assert not errors, errors
    allowed = {origin + "/", origin + "/style.css", origin + "/catalog.js"}
    assert set(requests) <= allowed, requests
    page.close()
    print(f"{name}/{theme}: passou")


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    server = ThreadingHTTPServer(("127.0.0.1", 0), partial(Handler, directory=str(PAGES)))
    Thread(target=server.serve_forever, daemon=True).start()
    origin = f"http://127.0.0.1:{server.server_port}"
    try:
        with sync_playwright() as playwright:
            browser = playwright.chromium.launch(executable_path=os.getenv("PAGES_TEST_CHROMIUM"))
            print("Chromium", browser.version)
            for name, width, height in (("mobile", 390, 844), ("desktop", 1280, 900)):
                for theme in ("light", "dark"):
                    scenario(browser, origin, name, width, height, theme)
            browser.close()
    finally:
        server.shutdown()
        server.server_close()


if __name__ == "__main__":
    main()
