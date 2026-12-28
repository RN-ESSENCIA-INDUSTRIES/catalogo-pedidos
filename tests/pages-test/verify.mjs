import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";

const output = new URL("../../pages-test/", import.meta.url);
const entries = readdirSync(output, { withFileTypes: true });
assert.deepEqual(entries.map((entry) => entry.name).sort(),
  ["_headers", "catalog.js", "index.html", "style.css"]);
assert(entries.every((entry) => entry.isFile()), "Only regular files may be published");

const read = (name) => readFileSync(new URL(name, output), "utf8");
const headers = read("_headers");
const html = read("index.html");
const script = read("catalog.js");
const css = read("style.css");
const csp = "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'none'; base-uri 'none'; form-action 'none'";
assert(headers.includes("Content-Security-Policy: " + csp + "; frame-ancestors 'none'"));
assert(headers.includes("X-Robots-Tag: noindex, nofollow"));
assert(html.includes('http-equiv="Content-Security-Policy" content="' + csp + '"'));
assert(html.includes("AMBIENTE TESTE"));
assert.deepEqual(Array.from(html.matchAll(/\b(?:src|href)="([^"]+)"/gu), (match) => match[1]).sort(),
  ["./catalog.js", "./style.css"]);
assert(!/<(?:form|iframe|object|embed)\b|\son\w+\s*=/iu.test(html));
assert(!/https?:|(?:["'(]\s*\/\/)|\bsupabase\b|\bwhatsapp\b|\bbling\b/iu.test(html + script + css));
assert(!/\b(?:fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon|serviceWorker|localStorage|sessionStorage|indexedDB)\b/u.test(script));
assert(!/@import|\burl\s*\(/iu.test(css));
console.log("Verified TEST package: four local files, no backend connections, restrictive CSP.");
