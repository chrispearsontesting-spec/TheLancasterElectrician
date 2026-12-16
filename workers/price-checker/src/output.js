// Builds the feed object in the shape documented in garage/data/shop-example.js (T3ShopData).
import { publicSellers } from "./sellers.js";
import { EBAY_ENABLED } from "./ebay-stub.js";

// Model name without the tyre size and load/speed index, used to group one tyre's sizes together.
export function tyreModel(title) {
  return String(title || "")
    .replace(/\b\d{3}\s*[\/ ]\s*\d{2}\s*Z?R\s*\d{2}\b/i, " ")
    .replace(/\b\d{2,3}(\d{2,3})?\s*[A-Z]{1,2}\b(?=\s|$)/, " ")
    .replace(/\s+/g, " ").trim();
}

// Tyres: the app prices a tyre by rim from offer.rimPrice[rim] and, if that rim is missing, scales
// offer.price as if it were a 16 inch price. So each tyre model (per seller) becomes ONE offer whose
// rimPrice holds the cheapest price for each rim it comes in. price = the 16 inch price when known.
function groupTyres(rows) {
  const groups = new Map();
  for (const r of rows) {
    const model = tyreModel(r.title);
    const key = r.seller + "|" + (r.brand || "").toLowerCase() + "|" + model.toLowerCase();
    let g = groups.get(key);
    if (!g) { g = { row: r, model, rims: {}, urls: {} }; groups.set(key, g); }
    let rp = {}; try { rp = JSON.parse(r.rim_price || "{}"); } catch {}
    for (const [rim, p] of Object.entries(rp)) if (g.rims[rim] === undefined || p < g.rims[rim]) { g.rims[rim] = p; g.urls[rim] = r.url; if (rim === Object.keys(rp)[0]) g.rowFor = g.rowFor || {}; }
  }
  return [...groups.values()].map((g) => ({ ...g.row, title: g.model || g.row.title, _rims: g.rims, _urls: g.urls,
    id: g.row.seller + ":tyre:" + ((g.row.brand || "") + " " + g.model).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") }));
}

export function buildFeed({ offers, vouchers, updated }) {
  const vBy = {};
  for (const v of vouchers) vBy[v.seller] = v;
  const live = offers.filter((r) => r.src === "retailer" || EBAY_ENABLED);
  const rows = [...live.filter((r) => r.part !== "tyres"), ...groupTyres(live.filter((r) => r.part === "tyres"))];
  const out = rows.map((r) => {
    const o = { id: r.id, seller: r.seller, src: r.src, part: r.part, brand: r.brand || "", title: r.title || "", cond: r.cond || "new", price: r.price, url: r.url };
    if (r.part_no && r.part !== "tyres") o.partNo = r.part_no;
    if (r.part === "tyres") {
      o.rimPrice = r._rims;
      const rims = Object.keys(r._rims).map(Number).sort((a, b) => a - b);
      if (r._rims["16"] !== undefined) o.price = r._rims["16"];
      else if (rims.length) o.price = r._rims[String(rims[0])];
      o.url = r._urls["16"] || r._urls[String(rims[0])] || r.url;
    }
    if (r.part === "oil") { o.visc = r.visc || ""; try { o.specs = r.specs ? JSON.parse(r.specs) : []; } catch { o.specs = []; } }
    if (r.post !== null && r.post !== undefined) o.post = r.post;
    // Multi-buy columns aren't filled yet (feeds rarely carry them); added here if present later.
    if (r.multi) o.multi = r.multi;
    const v = vBy[r.seller];
    if (v && r.src === "retailer") { o.code = v.code; if (v.code_pct) o.codePct = v.code_pct; else if (v.code_off) o.codeOff = v.code_off; }
    return o;
  });
  return {
    example: false,
    updated: (updated || new Date().toISOString()).slice(0, 10),
    sellers: publicSellers(EBAY_ENABLED),
    offers: out,
  };
}

// The example file also has variants(car) for "Confirm your car". It is not price data, so the JS
// version below carries over the same DVLA-based list until a real variant list exists.
const VARIANTS_FN = `function(c){
    c=c||{}; var v=c.ves||{};
    var name=String([c.make,c.model].filter(Boolean).join(" ")||c.name||c.nick||"Your car").trim();
    var cc=+v.cc||parseFloat(String(c.engine||"").replace(/[^0-9.]/g,""))||0; if(cc&&cc<20) cc=cc*1000;
    var L=cc?(Math.round(cc/100)/10).toFixed(1)+" ":"";
    var fuel=String(v.fuel||c.fuel||"").toLowerCase(); fuel=/diesel/.test(fuel)?"diesel":/electric/.test(fuel)?"electric":/hybrid/.test(fuel)?"hybrid":/petrol/.test(fuel)?"petrol":"";
    var y=+v.year||+c.year||0, yrs=y?" ("+(y-2)+"\u2013"+(y+2)+")":"";
    var awd=/audi/i.test(name)?"quattro":/bmw/i.test(name)?"xDrive":/volkswagen|\\bvw\\b/i.test(name)?"4MOTION":/mitsubishi|volvo|subaru|land rover|toyota|ford/i.test(name)?"4WD":"";
    var base=name+" "+L+(fuel?fuel+" ":"");
    var out=[{id:"m",label:base+"manual"+yrs},{id:"a",label:base+"automatic"+yrs}];
    if(awd){ out.push({id:"m4",label:base+awd+" manual"+yrs}); out.push({id:"a4",label:base+awd+" automatic"+yrs}); }
    return out;
  }`;

// Drop-in replacement for data/shop-example.js: same global T3ShopData, same shape.
export function feedJs(feed) {
  const json = JSON.stringify(feed).replace(/</g, "\\u003c");
  return "/* Trac3 shopping data from the price checker Worker. */\n(function(root){\n  var d=" + json + ";\n  d.variants=" + VARIANTS_FN +
    ";\n  root.T3ShopData=d;\n  if(typeof module!==\"undefined\"&&module.exports) module.exports=d;\n})(typeof window!==\"undefined\"?window:globalThis);\n";
}
