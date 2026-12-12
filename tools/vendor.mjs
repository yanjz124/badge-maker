// Copy the pinned browser builds from node_modules into docs/vendor so the GitHub Pages
// site is fully static (no CDN at runtime). Run after `npm install`: `npm run vendor`.
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

const NM = "node_modules", OUT = "docs/vendor";
const files = {
  "manifold/manifold.js": "manifold-3d/manifold.js",
  "manifold/manifold.wasm": "manifold-3d/manifold.wasm",
  "opentype.mjs": "opentype.js/dist/opentype.mjs",
  "fflate.mjs": "fflate/esm/browser.js",
  "three/three.module.js": "three/build/three.module.js",
  "three/three.core.js": "three/build/three.core.js",
  "three/OrbitControls.js": "three/examples/jsm/controls/OrbitControls.js",
  "primer/primer.css": "@primer/css/dist/primer.css",
  "primer/light.css": "@primer/primitives/dist/css/functional/themes/light.css",
  "primer/dark.css": "@primer/primitives/dist/css/functional/themes/dark.css",
  "primer/size.css": "@primer/primitives/dist/css/functional/size/size.css",
  "primer/border.css": "@primer/primitives/dist/css/functional/size/border.css",
  "primer/base-size.css": "@primer/primitives/dist/css/base/size/size.css",
  "primer/typography.css": "@primer/primitives/dist/css/base/typography/typography.css",
  "primer/functional-typography.css": "@primer/primitives/dist/css/functional/typography/typography.css",
  "LICENSES/manifold-3d.txt": "manifold-3d/LICENSE",
  "LICENSES/opentype.js.txt": "opentype.js/LICENSE",
  "LICENSES/fflate.txt": "fflate/LICENSE",
  "LICENSES/three.txt": "three/LICENSE",
  "LICENSES/primer-css.txt": "@primer/css/LICENSE",
  "LICENSES/primer-primitives.txt": "@primer/primitives/LICENSE",
  "LICENSES/libre-franklin-OFL.txt": "@fontsource/libre-franklin/LICENSE",
  "LICENSES/archivo-narrow-OFL.txt": "@fontsource/archivo-narrow/LICENSE",
  "LICENSES/noto-sans-cjk-OFL.txt": "@fontsource/noto-sans-jp/LICENSE",
};
for (const w of [500, 600, 700]) {
  files[`fonts/libre-franklin-${w}.woff`] = `@fontsource/libre-franklin/files/libre-franklin-latin-${w}-normal.woff`;
}
for (const w of [500, 600]) {
  files[`fonts/archivo-narrow-${w}.woff`] = `@fontsource/archivo-narrow/files/archivo-narrow-latin-${w}-normal.woff`;
}
// Fallback fonts for characters the main font lacks (Japanese, Chinese, Korean, Cyrillic,
// Vietnamese...): Noto Sans in fontsource's small unicode-range chunks, so the page only
// downloads the chunks a name needs. cjk/index.json maps each chunk to its code points.
const CJK = { jp: "noto-sans-jp", sc: "noto-sans-sc", tc: "noto-sans-tc", kr: "noto-sans-kr" };
const CJK_WEIGHT = 700;
const cjkIndex = {};
for (const [fam, pkg] of Object.entries(CJK)) {
  const ranges = JSON.parse(readFileSync(join(NM, `@fontsource/${pkg}/unicode.json`), "utf8"));
  cjkIndex[fam] = Object.entries(ranges).map(([key, list]) => {
    const name = key.replace(/^\[(\d+)\]$/, "$1");
    files[`fonts/cjk/${fam}/${name}.woff`] = `@fontsource/${pkg}/files/${pkg}-${name}-${CJK_WEIGHT}-normal.woff`;
    const r = list.split(",").map((u) => u.trim().replace(/^U\+/i, "").split("-").map((h) => parseInt(h, 16)));
    return [name, r.map(([a, b = a]) => (a === b ? a : [a, b]))];
  });
}
rmSync(OUT, { recursive: true, force: true });
for (const [dst, src] of Object.entries(files)) {
  const to = join(OUT, dst);
  mkdirSync(dirname(to), { recursive: true });
  cpSync(join(NM, src), to);
}
writeFileSync(join(OUT, "fonts/cjk/index.json"), JSON.stringify(cjkIndex));
const licenses = Object.keys(files).filter((f) => f.startsWith("LICENSES/")).map((f) => f.slice(9));
writeFileSync(join(OUT, "LICENSES/index.html"), `<!doctype html><meta charset="utf-8"><title>Third-party licenses</title>
<body style="font-family:system-ui,sans-serif;max-width:40em;margin:2em auto;padding:0 16px">
<h1>Third-party licenses</h1><ul>${licenses.map((f) => `<li><a href="${f}">${f.replace(/\.txt$/, "")}</a></li>`).join("")}</ul>
<p><a href="../../">Back</a></p></body>`);
console.log(`vendored ${Object.keys(files).length} files into ${OUT}`);
