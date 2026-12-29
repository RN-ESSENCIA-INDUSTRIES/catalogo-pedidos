import assert from "node:assert/strict";
import { adminDemo } from "./admin-demo.mjs";
import { blingDemo, blingPanel, blingStyles } from "./bling-demo.mjs";
import { currentVersionPlaceholder, updateNotice, updateBanner, orderNotice, updateStyles } from "./update-notice.mjs";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, readdirSync, mkdirSync, unlinkSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../", import.meta.url));
const source = readFileSync(resolve(root, "index.html"), "utf8");
// Fail closed: new source revisions must be reviewed for exported data and integrations.
const reviewed = "959eabb625e0bd55ba71a25430afe6436c429863911f7af8eb1b19110b874b14";
assert.equal(createHash("sha256").update(source).digest("hex"), reviewed, "Unreviewed catalog revision");

function replaceOnce(text, regexp, replacement) {
  const matches = text.match(new RegExp(regexp.source, regexp.flags.replace("g", "") + "g"));
  assert.equal(matches?.length, 1, "Expected one sanitized source region: " + regexp.source.slice(0, 70));
  return text.replace(regexp, replacement);
}
function cut(text, start, end, replacement) {
  const a = text.indexOf(start), b = text.indexOf(end, a + start.length);
  assert(a >= 0 && b > a, "Required source boundary not found");
  return text.slice(0, a) + replacement + text.slice(b);
}
const csp = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:; connect-src 'self'; base-uri 'none'; form-action 'none'; object-src 'none'; worker-src 'none'; frame-src 'none'";
let html = cut(source, '<div id="catalog">', '<section id="pedido"', '<div id="catalog"></div>\n\n');
html = replaceOnce(html, /<div id="productDetailStage"[^>]*>[^\n]*<\/div>/, '<div id="productDetailStage" class="productDetailStage"></div>');
html = replaceOnce(html, /<div id="productDetailThumbs"[^>]*>[^\n]*<\/div>/, '<div id="productDetailThumbs" class="productDetailThumbs"></div>');
html = replaceOnce(html, /<h2 id="productDetailTitle">[^<]*<\/h2>/, '<h2 id="productDetailTitle">Modelo TESTE</h2>');
html = replaceOnce(html, /(<select id="visualMediaProduct"[^>]*>)[^\n]*?<\/select>/, '$1<option value="">Modelo TESTE</option></select>');
html = replaceOnce(html, /<span id="headerCartCount"[^>]*>[^<]*<\/span>/, '<span id="headerCartCount" class="compactCountBadge">0</span>');
html = replaceOnce(html, /<span id="floatingCartCount"[^>]*>[^<]*<\/span>/, '<span id="floatingCartCount" class="floatingCartCount">0</span>');
html = replaceOnce(html, /<span id="count">[^<]*<\/span>/, '<span id="count">0</span>');
html = replaceOnce(html, /<span id="bottomTotal">[^<]*<\/span>/, '<span id="bottomTotal">R$ 0,00</span>');
html = replaceOnce(html, /<b>Acesso administrativo<\/b><small>Owner, Administrador Total ou funcionário autorizado<\/small>/, '<b>Acesso administrativo TESTE</b><small>Demonstração com dados fictícios · sem senha</small>');
// Reuse the original media rendering with strictly local fixture images.
html = cut(html, "  const t=await visualToken();", "  visualMediaRows=Array.isArray(rows)", `  const product=products.find(p=>String(p.id)===String(pid));
  const rows=product?[{id:'test-media-'+product.id,tipo:'imagem',url:product.image,es_portada:true}]:[];
`);
html = replaceOnce(html, /<title>[^<]*<\/title>/, '<title>Elody Essência | Catálogo — AMBIENTE TESTE</title>');
html = replaceOnce(html, /^<\/head>$/m, '<meta name="robots" content="noindex,nofollow"><meta http-equiv="Content-Security-Policy" content="' + csp + '"><style>#testEnvironmentLabel{display:block;background:#8f0f25;color:white;font:700 8px/1.25 system-ui,sans-serif;text-align:center;padding:2px 5px;margin-top:3px;border-radius:3px;letter-spacing:.04em;white-space:nowrap} .catalog-dark-mode #testEnvironmentLabel{background:#fae5e5;color:#4d1020}.testAdminBadge{background:#8f0f25;color:#fff;font:700 10px/1.5 system-ui,sans-serif;padding:5px 10px;text-align:center;border-radius:4px;flex-basis:100%;min-width:0;white-space:normal}.adminWorkspaceHeader:has(.testAdminBadge){flex-wrap:wrap}.adminWorkspace :disabled,.appDialog :disabled{opacity:.72}</style></head>');
html = replaceOnce(html, /(<div class="compactBrandSubRow">[^\n]*<\/div>)/, '$1\n<div id="testEnvironmentLabel" role="status">AMBIENTE TESTE · DADOS FICTÍCIOS</div>');
html = replaceOnce(html, /(<header class="elodyMainHeader compactFashionHeader">)/, '$1\n'+updateBanner);
html = replaceOnce(html, /(<section class="customerBox" style="box-shadow:none;margin-bottom:10px">)/, orderNotice+'\n$1');
html = replaceOnce(html, /<\/style><\/head>/, updateStyles+blingStyles+'</style></head>');
html = replaceOnce(html, /<div class="settingsLabel">Atacado<\/div><div class="settingsGroup" style="padding:16px"><div class="field"><label>Mínimo TOTAL de peças para atacado<\/label>/, m=>blingPanel+m);
// Explicit fixture-only checkout. No collection of personal data.
for (const id of ["customerName", "customerPhone", "customerNotes"]) {
  html = replaceOnce(html, new RegExp('(<(?:input|textarea) id="' + id + '"[^>]*)(>)'), '$1 readonly autocomplete="off"$2');
}
html = replaceOnce(html, /ENVIAR PELO WHATSAPP<\/button>/, 'SIMULAR PEDIDO TESTE</button>');
html = replaceOnce(html, /Ao enviar, o pedido é registrado e o WhatsApp é aberto com a lista pronta\./, 'Neste TESTE, nenhum pedido é enviado ou reservado no sistema comercial.');
// Remove both sets of original credentials and destinations, without reading their values into a fixture.
for (const k of ["SUPABASE_URL", "SUPABASE_KEY", "AUTH_REDIRECT_URL", "CENTRAL_SUPABASE_URL", "CENTRAL_SUPABASE_KEY"]) {
  html = replaceOnce(html, new RegExp('^const ' + k + '=[^\\n]*;$', 'm'), 'const ' + k + '="";');
}
html = cut(html, "let products=(JSON.parse(localStorage.getItem", "let order=JSON.parse", "let products=testProducts.map(normalizeProduct);\n");
html = cut(html, "async function sendWhatsApp(){", "async function copyOrder", `async function sendWhatsApp(){
 if(!order.length)return appNotice('O pedido está vazio.','Pedido TESTE','warning');
 let payload;try{payload=checkoutPayload()}catch(e){return appNotice(String(e.message||e),'Pedido TESTE','warning')}
 if(testReservations.has(orderDraftId))return appNotice('Este pedido TESTE já foi simulado. Nenhuma reserva adicional.','AMBIENTE TESTE','info');
 const requested=new Map(),items=[];
 for(const [index,row] of payload.p_items.entries()){
   let match=null;
   for(const product of products)for(const variant of product.variants)for(const size of product.sizes){
     if(variant.centralRows?.[size]?.id===row.variante_id)match={product,variant,size};
   }
   if(!match)return appNotice('Variante TESTE indisponível. Atualize o item.','Pedido TESTE','warning');
   const quantity=(requested.get(row.variante_id)?.quantity||0)+row.cantidad;
   requested.set(row.variante_id,{...match,quantity});
   items.push({
     product_name:match.product.name,variant:match.variant.name,size:match.size,
     qty:row.cantidad,line_total:lineInfo(order[index]).total
   });
 }
 const shortages=[];
 for(const {product,variant,size,quantity} of requested.values()){
   const available=currentStock(product,variant.name,size);
   if(quantity>available)shortages.push(product.name+' / '+variant.name+' / '+size+
     ' — solicitado: '+quantity+' · disponível: '+available);
 }
 if(shortages.length)return appNotice('Estoque TESTE insuficiente: '+shortages.join(' | '),'Pedido TESTE','warning');
 const {units,total}=orderSummary();
 const number='SIM-'+String(testReservations.size+1).padStart(3,'0');
 const simulatedOrder={
   id:'test-order-'+number,numero:number,source:'central',status:'reserved',
   customer_name:'CLIENTE TESTE',created_at:new Date().toISOString(),units,total,items
 };
 for(const {variant,size,quantity} of requested.values()){
   const row=variant.centralRows[size];
   row.stock_reservado=int(row.stock_reservado)+quantity;
 }
 testReservations.set(orderDraftId,simulatedOrder);
 order=[];orderDraftId=newOrderId();cacheProducts();render();saveOrder();closeOrder();
 return appNotice('Pedido simulado localmente. Nenhum WhatsApp, pagamento ou estoque comercial foi acionado.','AMBIENTE TESTE','success');
}
\n`);
// Fixture generation mirrors the existing offline visual tests.
const image = color => "data:image/svg+xml," + encodeURIComponent(
 '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="420"><rect width="320" height="420" fill="#e6e1dc"/><path d="M130 44 L150 70 170 70 190 44 206 126 186 164 245 373 75 373 134 164 114 126Z" fill="'+color+'"/></svg>');
const testProducts = [ [901,"Modelo Teste A","#78334e"], [902,"Modelo Teste B","#24668c"] ].map(([id,name,color]) => {
 const sizes=["P = 36","M = 38","G = 40"];
 const variants=[["Marsala","#78334e"],["Royal","#24668c"]].map(([name,color]) => ({name,color,image:image(color),centralRows:Object.fromEntries(sizes.map((s,i)=>[s,{id:`test-${id}-${name}-${i}`,stock_reservado:0,activo:true}]))}));
 return {id,name,image:image(color),gallery:[image("#535353")],variants,sizes,retailPrice:213,wholesalePrice:173,wholesaleMinQty:3,stock:Object.fromEntries(variants.flatMap(v=>sizes.map(s=>[`${v.name}|||${s}`,4])))};
});
const setup = `
const testProducts=${JSON.stringify(testProducts)};
const testReservations=new Map();
// This lexical in-memory store isolates the original UI from all browser persistence.
const testStorage=new Map([["br_customer_v5",JSON.stringify({name:"CLIENTE TESTE",phone:"",notes:"Simulação"})],["catalog_dark_mode_v1",matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"]]);
const localStorage=Object.freeze({getItem:key=>testStorage.has(key)?testStorage.get(key):null,setItem:(key,value)=>testStorage.set(key,String(value)),removeItem:key=>testStorage.delete(key),clear:()=>testStorage.clear()});
// All of the source application's calls resolve to a local rejection, never the network.
const fetch=async()=>new Response(JSON.stringify({message:"AMBIENTE TESTE — conexão externa desativada"}),{status:403,headers:{"Content-Type":"application/json"}});
`;
html = replaceOnce(html, /<script>\n\nlet appModalResolver/, '<script>\n' + setup + '\nlet appModalResolver');
const guards = `
// Backend-dependent entry points remain unavailable until a dedicated test adapter exists.
function testUnavailable(){return appNotice('Esta função depende de um serviço não conectado neste ambiente TESTE. Nenhum dado real deve ser informado.','AMBIENTE TESTE','warning')}
loadCatalogFromCloud=async function(){setSyncStatus('AMBIENTE TESTE — dados fictícios');};
captureAuthRedirectSession=async function(){return false;};
restoreClientAccount=async function(){renderClientAccountBar();};
openClientAccount=testUnavailable;
loginAdmin=testUnavailable;
confirmOrdersAccess=testUnavailable;
connectCentralAdmin=testUnavailable;
runCentralMigration=testUnavailable;
openPasswordResetFlow=testUnavailable;
chooseAccountAvatar=testUnavailable;
saveAccountAvatar=testUnavailable;
`;
html = replaceOnce(html, /^render\(\);saveOrder\(\);fillCustomerMeta\(\);renderClientAccountBar\(\);captureAuthRedirectSession\(\).*$/m, m=>guards+"\n"+blingDemo+"\n"+adminDemo+"\n"+m+"\n"+updateNotice);
// Replace example email placeholders with reserved .invalid values.
html=html.replace(/placeholder="[^"]*@[A-Za-z0-9.-]+\.[A-Za-z]{2,}"/g,'placeholder="teste@example.invalid"');
// No outbound URI, credential-like values or original data rows may survive.
// SVG namespace URLs are inert; all other HTTP URLs are forbidden.
const check=html.replaceAll("http://www.w3.org/2000/svg","");
assert(!/https?:\/\//i.test(check),"Unexpected external URL");
assert(!/\beyJ[A-Za-z0-9_.-]{20,}|\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/i.test(html),"Unexpected credential-like or ID literal");
assert(!/window\.fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon|window\.location\.href\s*=/i.test(html),"Unexpected external transport");
assert(!/<(?:iframe|object|embed|form)\b/i.test(html),"Unexpected form or embed");
assert(html.includes('AMBIENTE TESTE') && html.includes('id="catalog"></div>'));
const destination = process.argv[2] ? resolve(process.argv[2]) : resolve(root,"pages-test");
mkdirSync(destination,{recursive:true});
const allowOld = new Set(["index.html","_headers","version.json","catalog.js","style.css"]);
const entries = readdirSync(destination,{withFileTypes:true});
assert(entries.every(e=>e.isFile()&&allowOld.has(e.name)),"Unexpected file in publish directory");
for(const old of ["catalog.js","style.css"])if(entries.some(e=>e.name===old))unlinkSync(resolve(destination,old));
// Fingerprint the HTML, including the notice code and security policy, before substituting this marker.
const version=createHash("sha256").update(html).digest("hex");
html=replaceOnce(html,new RegExp(currentVersionPlaceholder),version);
writeFileSync(resolve(destination,"index.html"),html);
writeFileSync(resolve(destination,"version.json"),JSON.stringify({version})+"\n");
writeFileSync(resolve(destination,"_headers"),`/*\n  Content-Security-Policy: ${csp}; frame-ancestors 'none'\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: no-referrer\n  X-Robots-Tag: noindex, nofollow\n/version.json\n  Cache-Control: no-store\n`);
assert.deepEqual(readdirSync(destination).sort(),["_headers","index.html","version.json"]);
console.log("Verified clone derived from reviewed catalog; isolated fixture; three publishable files.");
