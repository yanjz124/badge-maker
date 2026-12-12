// Node smoke test for the browser core (docs/js/core): builds badges with the same
// modules the site uses, checks geometry, and writes sample exports to tools/out/.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { DOMParser } from "@xmldom/xmldom";
import Module from "../docs/vendor/manifold/manifold.js";
import * as opentype from "../docs/vendor/opentype.mjs";
import { createBadgeKit, layoutPlates, slug } from "../docs/js/core/badge.js";
import { encode, FORMATS } from "../docs/js/core/export.js";
import { hasGlyph } from "../docs/js/core/outline.js";

const wasm = await Module();
wasm.setup();
const kit = createBadgeKit(wasm);

const font = opentype.parse(readFileSync("docs/vendor/fonts/libre-franklin-600.woff").buffer.slice(0));
const logoDoc = new DOMParser().parseFromString(readFileSync("docs/assets/church_logo.svg", "utf8"), "image/svg+xml");

function volume(m) {
  const p = m.positions, ix = m.indices;
  let v = 0;
  for (let i = 0; i < ix.length; i += 3) {
    const a = ix[i] * 3, b = ix[i + 1] * 3, c = ix[i + 2] * 3;
    v += p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1]) - p[a + 1] * (p[b] * p[c + 2] - p[b + 2] * p[c])
      + p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c]);
  }
  return v / 6;
}

let fail = 0;
const check = (ok, msg) => { console.log(`${ok ? "ok  " : "FAIL"} ${msg}`); if (!ok) fail++; };

// 1) Logo-only badge, same settings as the Python pin plate -> volumes comparable.
const t0 = performance.now();
const logoOnly = kit.buildBadge({ line1: "", back: "pin", pin_depth: 1.8 }, { font, logoDoc });
console.log(`logo-only build ${(performance.now() - t0).toFixed(0)} ms`, logoOnly.report,
  "body", volume(logoOnly.body).toFixed(1), "inlay", volume(logoOnly.inlay).toFixed(1));
check(logoOnly.report.thickness_mm === 3.2, "pin 1.8 -> 3.2mm thick");
check(logoOnly.report.body_ok, "body manifold");

// 2) The three requested names, magnet back, one plate.
const names = ["ELDER YAN", "ELDER JONES", "SISTER DESAUTELS"];
const built = names.map((n) => {
  const t = performance.now();
  const b = kit.buildBadge({ line1: n }, { font, logoDoc });
  console.log(`${n}: ${(performance.now() - t).toFixed(0)} ms`, JSON.stringify(b.report));
  check(volume(b.body) > 0 && volume(b.inlay) > 0 && volume(b.backer) > 0, `${n} volumes positive`);
  return { ...b, name: slug(n) };
});
const plates = layoutPlates(built, { bed: 256 });
check(plates.length === 1 && plates[0].objects.length === 6, "one plate, 3 badges + 3 backers");
mkdirSync("tools/out", { recursive: true });
for (const f of Object.keys(FORMATS)) {
  const { bytes, ext } = encode(f, plates[0].objects, { base: "plate" });
  writeFileSync(`tools/out/plate_${f}.${ext}`, bytes);
  console.log(`  ${f}: ${(bytes.length / 1024).toFixed(0)} KB`);
}
// Single badge with SkyWest-like thin counter check: letters with counters keep their holes.
const e = kit.buildBadge({ line1: "e o a R", back: "blank", white_core: false }, { font, logoDoc: null });
check(e.preview.front.length >= 8, `counters preserved (${e.preview.front.length} rings for 'e o a R')`);

// CJK fallback: characters the main font lacks come from the vendored Noto Sans chunks.
const cjkIndex = { jp: JSON.parse(readFileSync("docs/vendor/fonts/cjk/jp.json", "utf8")) };
const inR = (cp, rs) => rs.some((r) => (typeof r === "number" ? r === cp : cp >= r[0] && cp <= r[1]));
const cjkText = "ELDER 山田 やまだ";
const chunkNames = [...new Set([...cjkText].filter((c) => c.trim() && !hasGlyph(font, c))
  .map((c) => cjkIndex.jp.find(([, r]) => inR(c.codePointAt(0), r))[0]))];
const fallbackFonts = chunkNames.map((n) => opentype.parse(readFileSync(`docs/vendor/fonts/cjk/jp/${n}.woff`).buffer.slice(0)));
check([..."山田やまだ"].every((c) => fallbackFonts.some((f) => hasGlyph(f, c))), `CJK chunks ${chunkNames.join(",")} cover the name`);
const cjk = kit.buildBadge({ line1: cjkText, back: "blank" }, { font, fallbackFonts, logoDoc: null });
const plain = kit.buildBadge({ line1: "ELDER", back: "blank" }, { font, logoDoc: null });
check(cjk.preview.front.length > plain.preview.front.length + 10 && cjk.body_ok !== false, `CJK name builds (${cjk.preview.front.length} rings)`);
check(slug("山田", "太郎") === "山田_太郎", "slug keeps CJK letters");
// Every Church logo language (docs/assets/logos/church) parses and builds.
{
  const langs = JSON.parse(readFileSync("docs/assets/logos/church/sources.json", "utf8"));
  const html = readFileSync("docs/index.html", "utf8");
  const slow = [];
  let built = 0;
  for (const l of langs) {
    const doc = new DOMParser().parseFromString(readFileSync(`docs/assets/logos/church/${l.file}`, "utf8"), "image/svg+xml");
    const t = performance.now();
    let ok = false;
    try { const b = kit.buildBadge({ line1: "ELDER SMITH" }, { font, logoDoc: doc }); ok = b.report.body_ok !== false && b.inlay.indices.length > 0; } catch (e) { console.log(l.code, e.message); }
    const ms = performance.now() - t;
    if (ms > 4000) slow.push(`${l.code} ${ms.toFixed(0)} ms`);
    if (ok && html.includes(`<option value="${l.code}">`) && l.source_page && l.license) built++;
    else console.log("FAIL logo", l.code);
  }
  check(built === langs.length, `${built}/${langs.length} Church logo languages build, are in the menu and have a source + license`);
  if (slow.length) console.log("slow logos:", slow.join(", "));
}

process.exit(fail ? 1 : 0);
