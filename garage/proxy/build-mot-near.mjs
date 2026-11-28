// Build data/mot-near/<postcode area>.json (deduped stations, for "Find an MOT centre") from data/mot/*.json.
// Run after build-mot-stations.mjs (quarterly):  node garage/proxy/build-mot-near.mjs
import fs from "node:fs"; import path from "node:path"; import {fileURLToPath} from "node:url";
const D = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "data");
const src = path.join(D, "mot"), out = path.join(D, "mot-near");
const seen = new Set(), areas = {};
for (const f of fs.readdirSync(src)) {
  if (!/^[a-z0-9]{2}\.json$/.test(f)) continue;
  for (const r of JSON.parse(fs.readFileSync(path.join(src, f), "utf8"))) {
    const k = r[0] + "|" + r[3]; if (seen.has(k) || !r[3]) continue; seen.add(k);
    const oc = r[3].split(" ")[0], a = (oc.match(/^[A-Z]+/) || [""])[0]; if (!a) continue;
    (areas[a] = areas[a] || []).push([r[0], [r[1], r[2]].filter(Boolean).join(", "), r[3], r[4]]);
  }
}
fs.rmSync(out, {recursive: true, force: true}); fs.mkdirSync(out);
for (const a in areas) fs.writeFileSync(path.join(out, a + ".json"), JSON.stringify(areas[a]));
console.log("stations", seen.size, "areas", Object.keys(areas).length);
