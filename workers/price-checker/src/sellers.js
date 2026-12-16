// Seller list. Ids match the keys used by garage/data/shop-example.js so the app needs no change.
// kind: "tyre" | "parts". awinId: Awin advertiser id where known (feed ids differ per programme and are set in FEEDS_JSON).
export const SELLERS = {
  blackcircles:  { name: "Blackcircles",   kind: "tyre",  network: "awin",     awinId: "99505", searchUrl: "https://www.blackcircles.com/" },
  tyreshopper:   { name: "Tyre Shopper",   kind: "tyre",  network: "awin",     searchUrl: "https://www.tyreshopper.co.uk/" },
  tirendo:       { name: "Tirendo",        kind: "tyre",  network: "awin",     awinId: "15112", searchUrl: "https://www.tirendo.co.uk/" },
  asdatyres:     { name: "Asda Tyres",     kind: "tyre",  network: "webgains", searchUrl: "https://www.asdatyres.co.uk/" },
  ecp:           { name: "Euro Car Parts", kind: "parts", network: "awin",     awinId: "3997",  searchUrl: "https://www.eurocarparts.com/", plateUrl: "https://www.eurocarparts.com/" },
  gsf:           { name: "GSF Car Parts",  kind: "parts", network: "awin",     awinId: "12707", searchUrl: "https://www.gsfcarparts.com/", plateUrl: "https://www.gsfcarparts.com/" },
  autodoc:       { name: "Autodoc",        kind: "parts", network: "awin",     awinId: "12639", searchUrl: "https://www.autodoc.co.uk/", plateUrl: "https://www.autodoc.co.uk/" },
  carparts4less: { name: "Car Parts 4 Less", kind: "parts", network: "awin",   searchUrl: "https://www.carparts4less.co.uk/", plateUrl: "https://www.carparts4less.co.uk/" },
};

// eBay stays in the app's seller list? No: while the stub is off, no eBay seller or offers are returned.
export const EBAY_SELLER = { ebay: { name: "eBay", kind: "ebay", searchUrl: "https://www.ebay.co.uk/sch/i.html?_nkw=" } };

export function publicSellers(includeEbay = false) {
  const out = {};
  for (const [id, s] of Object.entries(SELLERS)) {
    out[id] = { name: s.name, kind: s.kind, searchUrl: s.searchUrl };
    if (s.plateUrl) out[id].plateUrl = s.plateUrl;
  }
  if (includeEbay) Object.assign(out, EBAY_SELLER);
  return out;
}
