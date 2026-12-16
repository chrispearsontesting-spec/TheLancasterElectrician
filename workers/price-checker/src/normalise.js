// Turns raw feed rows into offers in the shape garage/data/shop-example.js documents,
// plus match keys: tyre size, oil viscosity/spec, MPN and EAN.
import { pick } from "./csv.js";

export const COLS = {
  id:     ["awproductid", "merchantproductid", "productid", "id", "sku", "merchantproductid"],
  title:  ["productname", "name", "title", "producttitle"],
  desc:   ["description", "productshortDescription".toLowerCase(), "productshortdescription"],
  brand:  ["brandname", "brand", "manufacturer"],
  price:  ["searchprice", "price", "storeprice", "saleprice", "currentprice"],
  currency: ["currency", "currencycode"],
  link:   ["awdeeplink", "deeplink", "trackinglink", "trackedlink", "link", "merchantlink", "merchantproducturl", "producturl", "url"],
  mpn:    ["mpn", "manufacturerspartnumber", "partnumber", "modelnumber", "manufacturerpartnumber"],
  ean:    ["ean", "productgtin", "gtin", "upc", "barcode"],
  post:   ["deliverycost", "shippingcost", "postage", "deliveryprice"],
  cond:   ["condition", "productcondition"],
  stock:  ["instock", "stockstatus", "availability", "instockquantity"],
  cat:    ["merchantcategory", "categoryname", "category", "merchantproductcategorypath", "producttype", "googleproductcategory"],
  size:   ["tyresize", "size", "dimensions"],
};

export function money(v) {
  if (v === undefined || v === null) return null;
  const m = String(v).replace(/,/g, "").match(/-?\d+(\.\d+)?/);
  if (!m) return null;
  const n = parseFloat(m[0]);
  return isFinite(n) ? Math.round(n * 100) / 100 : null;
}

// "225/45 R17 91W", "225/45ZR17", "225 45 R17" -> { size: "225/45R17", rim: "17" }
export function tyreSize(...texts) {
  for (const t of texts) {
    const m = String(t || "").toUpperCase().match(/\b(\d{3})\s*[\/ ]\s*(\d{2})\s*Z?R\s*(\d{2})\b/);
    if (m) return { size: m[1] + "/" + m[2] + "R" + m[3], rim: m[3] };
  }
  return null;
}

// "5W-30", "5w30", "5W 30" -> "5W-30"
export function viscosity(...texts) {
  for (const t of texts) {
    const m = String(t || "").toUpperCase().match(/\b(\d{1,2})\s*W\s*-?\s*(\d{2})\b/);
    if (m) return m[1] + "W-" + m[2];
  }
  return null;
}

// Oil specs found in text, written the way the app's example data writes them.
const SPEC_RULES = [
  [/\bACEA\s*([ABC]\d(?:\s*\/\s*[ABC]\d)?)/g, (m) => "ACEA " + m[1].replace(/\s+/g, "")],
  [/\b(?:VW|VOLKSWAGEN)\s*(50[0-9]\.\d{2})/g, (m) => "VW " + m[1]],
  [/\b(?:MB|MERCEDES(?:[- ]BENZ)?)\s*(229\.\d{1,2})/g, (m) => "MB " + m[1]],
  [/\bBMW\s*(LL[- ]?\d{2}(?:\s*FE\+?)?)/g, (m) => "BMW " + m[1].replace(/LL\s*/, "LL-").replace(/--/, "-")],
  [/\b(?:FORD\s*)?(WSS[- ]?M2C\d{3}-[A-Z]\d?)/g, (m) => "Ford " + m[1].replace(/\s/g, "").replace(/WSSM/, "WSS-M")],
  [/\bPSA\s*(B71\s*\d{4})/g, (m) => "PSA " + m[1].replace(/\s+/g, " ")],
  [/\bDEXOS\s*(1 GEN 2|1|2)/g, (m) => "dexos" + m[1].replace(/\s+/g, "")],
  [/\b(?:PORSCHE)\s*([AC]\d{2})\b/g, (m) => "Porsche " + m[1]],
  [/\b(?:RN|RENAULT)\s*(0\d{3}|1\d{3})\b/g, (m) => "RN " + m[1]],
];
export function oilSpecs(...texts) {
  const text = texts.filter(Boolean).join(" ").toUpperCase();
  const out = [];
  for (const [re, fmt] of SPEC_RULES) { re.lastIndex = 0; let m; while ((m = re.exec(text))) { const s = fmt(m); if (!out.includes(s)) out.push(s); } }
  return out;
}

// Litres in an oil title: "5L", "5 litre", "5ltr" -> 5. Null if not stated.
export function litres(t) {
  const m = String(t || "").toLowerCase().match(/\b(\d+(?:\.\d+)?)\s*(?:l|ltr|litre|litres|liter|liters)\b/);
  return m ? parseFloat(m[1]) : null;
}

const PART_RULES = [
  ["oilfilter", /\boil\s*filter/],
  ["airfilter", /\bair\s*filter/],
  ["cabin", /\b(cabin|pollen|interior)\s*(air\s*)?filter/],
  ["fuelfilter", /\bfuel\s*filter/],
  ["plugs", /\b(spark|glow)\s*plugs?\b/],
  ["fpads", /\bfront\b[^.]{0,30}\bbrake\s*pads?\b|\bbrake\s*pads?\b[^.]{0,30}\bfront\b/],
  ["rpads", /\brear\b[^.]{0,30}\bbrake\s*pads?\b|\bbrake\s*pads?\b[^.]{0,30}\brear\b/],
  ["fdiscs", /\bfront\b[^.]{0,30}\bbrake\s*(discs?|rotors?)\b|\bbrake\s*(discs?|rotors?)\b[^.]{0,30}\bfront\b/],
  ["wipers", /\bwiper\s*blades?\b|\bwiper\b/],
  ["bulb", /\bheadl(amp|ight)\s*bulb|\bheadlight\b.*\bbulb|\b(h1|h3|h4|h7|h11|hb3|hb4)\b.*\bbulbs?\b/],
  ["batt", /\bcar\s*battery\b|\bbattery\b/],
  ["belt", /\b(timing|cam)\s*belt\b/],
  ["damp", /\bshock\s*absorbers?\b|\bstruts?\b/],
];
const NOT_PART = /\b(battery charger|jump starter|battery terminal|wiper motor|wiper arm|wiper blade refill kit tool)\b/;

// Which app part a row is, or null to skip it. sellerKind "tyre" sellers only give tyres.
export function partOf(row, sellerKind) {
  const title = pick(row, COLS.title).toLowerCase();
  const cat = pick(row, COLS.cat).toLowerCase();
  const all = title + " " + cat;
  if (sellerKind === "tyre" || /\btyres?\b|\btires?\b/.test(cat)) {
    if (/\b(valve|wheel|alloy|trim|chains?|sealant|pump|gauge)\b/.test(title) && !tyreSize(title)) return null;
    return tyreSize(title, pick(row, COLS.size), pick(row, COLS.desc)) ? "tyres" : null;
  }
  if (NOT_PART.test(all)) return null;
  if (/\bengine oil\b|\bmotor oil\b/.test(all) && !/filter/.test(title) && viscosity(title, pick(row, COLS.desc))) return "oil";
  for (const [part, re] of PART_RULES) if (re.test(title) || (re.test(cat) && part !== "batt")) return part;
  return null;
}

export const normMpn = (s) => String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
export const normEan = (s) => { const d = String(s || "").replace(/\D/g, ""); return d.length >= 8 && d.length <= 14 ? d : ""; };

function inStock(v) {
  if (v === undefined || v === "") return true;
  const s = String(v).toLowerCase();
  if (/^(0|no|false|n|out of stock|outofstock|out_of_stock|unavailable)$/.test(s)) return false;
  return true;
}

// Raw feed row -> { offer, keys } or null if skipped.
export function normaliseRow(row, sellerId, sellerKind) {
  const cur = pick(row, COLS.currency);
  if (cur && !/^(gbp|£)$/i.test(cur)) return null;
  const price = money(pick(row, COLS.price));
  if (price === null || price <= 0) return null;
  const url = pick(row, COLS.link);
  if (!/^https?:\/\//i.test(url)) return null;
  if (!inStock(pick(row, COLS.stock))) return null;
  const part = partOf(row, sellerKind);
  if (!part) return null;

  const title = pick(row, COLS.title);
  const desc = pick(row, COLS.desc);
  const mpn = pick(row, COLS.mpn);
  const ean = normEan(pick(row, COLS.ean));
  const condRaw = pick(row, COLS.cond).toLowerCase();
  const cond = /used|refurb/.test(condRaw) ? "used" : "new";
  const pid = pick(row, COLS.id) || normMpn(mpn) || ean || title;
  const post = money(pick(row, COLS.post));

  const offer = {
    id: sellerId + ":" + String(pid).slice(0, 80),
    seller: sellerId,
    src: "retailer",
    part,
    brand: pick(row, COLS.brand) || "",
    title,
    cond,
    price,
    url,
  };
  if (mpn) offer.partNo = mpn;
  if (post !== null) offer.post = Math.max(0, post);

  const keys = { mpn: normMpn(mpn), ean, size: "", rim: "", visc: "" };
  if (part === "tyres") {
    const ts = tyreSize(title, pick(row, COLS.size), desc);
    keys.size = ts.size; keys.rim = ts.rim;
    offer.post = 0; // tyre feeds: prices are shown as fitted (fitting included), as in the example data
    offer.rimPrice = { [ts.rim]: price };
  } else if (part === "oil") {
    const L = litres(title);
    if (L !== null && L !== 5) return null; // app shows one 5 litre pack
    keys.visc = viscosity(title, desc) || "";
    offer.visc = keys.visc;
    offer.specs = oilSpecs(title, desc);
  }
  return { offer, keys };
}
