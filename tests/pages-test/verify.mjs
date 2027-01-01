import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
const dir=mkdtempSync(join(tmpdir(),"catalogo-test-verify-"));
try {
  const script=fileURLToPath(new URL("./build-faithful.mjs",import.meta.url));
  const r=spawnSync(process.execPath,[script,dir],{encoding:"utf8"});
  assert.equal(r.status,0,r.stderr);
  assert.deepEqual(readdirSync(dir).sort(),["_headers","index.html","version.json"]);
  const html=readFileSync(join(dir,"index.html"),"utf8");
  const headers=readFileSync(join(dir,"_headers"),"utf8");
  for(const marker of ["AMBIENTE TESTE","compactFashionHeader","productDetailModal","modelSizeGuideModal","catalogFilterModal","accountDrawer","SIMULAR PEDIDO TESTE","testBlingPanel","Simular leitura agora","orderReviewStyles","orderContinue","orderCheckout","orderSummaryArea","catalogDesignSystem012","catalogBrandLogo","visualLogoFile","visualLogoPreviewImg"])assert(html.includes(marker));
  assert(headers.includes("connect-src 'self'")&&headers.includes("X-Robots-Tag: noindex, nofollow"));
  const {version}=JSON.parse(readFileSync(join(dir,"version.json"),"utf8"));
  assert.match(version,/^[a-f0-9]{64}$/);
  assert(html.includes("const testBuildVersion = '"+version+"'"));
  assert(headers.includes("/version.json\n  Cache-Control: no-store"));
  assert.equal((html.match(/globalThis\.fetch\(/g)||[]).length,1);
  assert(html.includes("globalThis.fetch('/version.json'"));
  assert(!/node:sqlite|openSyntheticBlingQueue/.test(html));
  console.log("Verified faithful TEST package; original view structure; three files; restrictive network policy.");
} finally { rmSync(dir,{recursive:true,force:true}); }
