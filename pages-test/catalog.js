"use strict";

const products = [
  { id: "aurora", name: "Aurora Teste", price: 139, colors: [
    { code: "marsala", name: "Marsala", sizes: { P: 2, M: 3, G: 0 } },
    { code: "azul", name: "Azul", sizes: { P: 1, M: 0, G: 2 } }
  ] },
  { id: "iris", name: "Íris Teste", price: 155, colors: [
    { code: "azul", name: "Azul", sizes: { P: 2, M: 2, G: 1 } },
    { code: "verde", name: "Verde", sizes: { P: 0, M: 1, G: 2 } }
  ] },
  { id: "lua", name: "Lua Teste", price: 172, colors: [
    { code: "verde", name: "Verde", sizes: { P: 1, M: 0, G: 2 } }
  ] }
];

const get = (id) => document.getElementById(id);
const currency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const productDialog = get("product");
const cartDialog = get("cart");
const colorSelect = get("color");
const sizeSelect = get("size");
const rows = new Map();
let selectedProduct;

function node(tag, content, className) {
  const element = document.createElement(tag);
  if (content) element.textContent = content;
  if (className) element.className = className;
  return element;
}

function button(label, action) {
  const element = node("button", label);
  element.type = "button";
  element.addEventListener("click", action);
  return element;
}

function normalized(text) {
  return text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();
}

function renderCatalog() {
  const query = normalized(get("search").value);
  const displayed = products.filter((product) => normalized(product.name).includes(query));
  get("empty").hidden = displayed.length > 0;
  get("catalog").replaceChildren(...displayed.map((product) => {
    const card = node("article");
    const art = node("div", "", "art");
    art.dataset.color = product.colors[0].code;
    art.setAttribute("aria-hidden", "true");
    art.append(node("div", "", "dress"));
    const copy = node("div", "", "card-copy");
    copy.append(node("h2", product.name), node("p", currency.format(product.price)),
      button("Ver " + product.name, () => openProduct(product)));
    card.append(art, copy);
    return card;
  }));
}

function currentVariant() {
  const color = selectedProduct.colors.find((option) => option.code === colorSelect.value);
  const size = sizeSelect.value;
  return { key: [selectedProduct.id, color.code, size].join("-"),
    product: selectedProduct, color, size, stock: color.sizes[size] };
}

function updateAvailability() {
  const { key, stock } = currentVariant();
  const available = stock - (rows.get(key)?.quantity ?? 0);
  get("availability").textContent = available ?
    available + " un. disponíveis para adicionar" :
    stock ? "Limite do estoque fictício no carrinho." : "Variante esgotada no teste.";
  get("add").disabled = available === 0;
}

function updateSizes() {
  const color = selectedProduct.colors.find((option) => option.code === colorSelect.value);
  sizeSelect.replaceChildren(...Object.keys(color.sizes).map((size) => new Option(size, size)));
  get("product-art").dataset.color = color.code;
  updateAvailability();
}

function openProduct(product) {
  selectedProduct = product;
  get("product-title").textContent = product.name;
  productDialog.querySelector("details").open = false;
  colorSelect.replaceChildren(...product.colors.map((color) => new Option(color.name, color.code)));
  updateSizes();
  productDialog.showModal();
}

function updateCount() {
  const count = Array.from(rows.values()).reduce((sum, row) => sum + row.quantity, 0);
  get("open-cart").textContent = "Carrinho (" + count + ")";
}

function updateQuantity(row, next) {
  if (next === 0) rows.delete(row.key);
  else if (next <= row.stock) rows.set(row.key, { ...row, quantity: next });
  updateCount();
}

function renderCart() {
  const entries = Array.from(rows.values());
  const total = entries.reduce((sum, row) => sum + row.product.price * row.quantity, 0);
  const container = get("lines");
  container.replaceChildren(...entries.map((row) => {
    const entry = node("div", "", "cart-row");
    const name = row.product.name + " · " + row.color.name + " · " + row.size;
    const controls = node("div", "", "actions");
    function change(delta, action) {
      updateQuantity(row, row.quantity + delta);
      renderCart();
      const next = Array.from(container.querySelectorAll("button")).find((control) =>
        control.getAttribute("aria-label") === action + " " + name && !control.disabled);
      (next ?? get("close-cart")).focus();
    }
    const minus = button("−", () => change(-1, "Diminuir"));
    const plus = button("+", () => change(1, "Aumentar"));
    minus.setAttribute("aria-label", "Diminuir " + name);
    plus.setAttribute("aria-label", "Aumentar " + name);
    plus.disabled = row.quantity >= row.stock;
    controls.append(minus, node("span", String(row.quantity)), plus);
    entry.append(node("span", name), controls);
    return entry;
  }));
  if (!entries.length) container.append(node("p", "Seu carrinho está vazio."));
  get("total").textContent = "Total simulado: " + currency.format(total);
}

get("theme").addEventListener("click", () => {
  const dark = document.documentElement.dataset.theme !== "dark";
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  get("theme").setAttribute("aria-pressed", String(dark));
  get("theme").textContent = dark ? "Modo claro" : "Modo escuro";
});
get("search").addEventListener("input", renderCatalog);
colorSelect.addEventListener("change", updateSizes);
sizeSelect.addEventListener("change", updateAvailability);
get("add").addEventListener("click", () => {
  const row = currentVariant();
  const quantity = rows.get(row.key)?.quantity ?? 0;
  if (quantity >= row.stock) return;
  updateQuantity(row, quantity + 1);
  productDialog.close();
  renderCart();
  cartDialog.showModal();
});
get("open-cart").addEventListener("click", () => {
  renderCart();
  cartDialog.showModal();
});
get("close-product").addEventListener("click", () => productDialog.close());
get("close-cart").addEventListener("click", () => cartDialog.close());
renderCatalog();
