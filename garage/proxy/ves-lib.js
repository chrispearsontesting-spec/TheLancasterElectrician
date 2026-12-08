// DVLA Vehicle Enquiry Service API (DVLA calls the key an "open data API key"). OFF until the key is set:
//   npx wrangler secret put DVLA_VES_KEY
// Without the key every call answers 503, so nothing changes on the live Worker.
// API: POST https://driver-vehicle-licensing.api.gov.uk/vehicle-enquiry/v1/vehicles
//      header x-api-key, body {"registrationNumber":"AB12CDE"}. DVLA data, Open Government Licence v3.0.
// Docs: https://developer-portal.driver-vehicle-licensing.api.gov.uk/apis/vehicle-enquiry-service/vehicle-enquiry-service-description.html
// Default DVLA limit is 2 requests a second per key, so answers are kept for an hour and a 429 is passed on as 503.
export const VES_API = "https://driver-vehicle-licensing.api.gov.uk/vehicle-enquiry/v1/vehicles";
const KEEP = ["registrationNumber","make","colour","fuelType","engineCapacity","co2Emissions","euroStatus","yearOfManufacture","monthOfFirstRegistration",
  "yearOfFirstRegistration","dateOfLastV5CIssued","markedForExport","markedAsScrapped","typeApproval","wheelplan","wheelPlan","revenueWeight","taxStatus","taxDueDate",
  "vehicleStatus","motStatus","motExpiryDate","motExpiry","artEndDate","realDrivingEmissions","automatedVehicle"];
const TTL = 3600e3;
const mem = new Map();
export function vesPlate(p) { const v = String(p || "").replace(/\s+/g, "").toUpperCase(); return /^[A-Z0-9]{2,8}$/.test(v) ? v : ""; }
export function vesPick(d) { const o = {}; KEEP.forEach(k => { if (d && d[k] != null) o[k] = d[k]; }); return o; }
export function _resetVes() { mem.clear(); }
/** One DVLA lookup. Returns {status, data|error}; never throws and never includes the key. */
export async function vesLookup(plate, env, fetchFn = fetch, now = Date.now()) {
  if (!env || !env.DVLA_VES_KEY) return { status: 503, error: "Not switched on" };
  const p = vesPlate(plate);
  if (!p) return { status: 400, error: "Bad plate" };
  const hit = mem.get(p);
  if (hit && now - hit.at < TTL) return { status: 200, data: hit.data };
  let r;
  try {
    r = await fetchFn(VES_API, { method: "POST", headers: { "x-api-key": env.DVLA_VES_KEY, "Content-Type": "application/json", "Accept": "application/json" }, body: JSON.stringify({ registrationNumber: p }) });
  } catch (e) { return { status: 502, error: "DVLA not reachable" }; }
  if (r.status === 404) return { status: 404, error: "Not found" };
  if (r.status === 429) return { status: 503, error: "DVLA busy" };
  if (!r.ok) return { status: 502, error: "DVLA error " + r.status };
  let d; try { d = vesPick(await r.json()); } catch (e) { return { status: 502, error: "DVLA error" }; }
  if (mem.size > 500) mem.clear();
  mem.set(p, { at: now, data: d });
  return { status: 200, data: d };
}
export async function vesHandle(sp, headers, env, fetchFn = fetch, now = Date.now()) {
  const h = Object.assign({}, headers, { "Cache-Control": "no-store" });
  const r = await vesLookup(sp.get("plate"), env, fetchFn, now);
  return new Response(JSON.stringify(r.status === 200 ? r.data : { error: r.error }), { status: r.status, headers: h });
}
