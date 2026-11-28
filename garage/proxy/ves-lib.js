// DVLA Vehicle Enquiry Service API slot (2026-11-28). OFF until Chris adds his own key:
//   npx wrangler secret put DVLA_VES_KEY
// Without the key every call answers 503, so nothing changes on the live Worker.
// API: POST https://driver-vehicle-licensing.api.gov.uk/vehicle-enquiry/v1/vehicles
//      header x-api-key, body {"registrationNumber":"AB12CDE"}. DVLA data, Open Government Licence v3.0.
export const VES_API = "https://driver-vehicle-licensing.api.gov.uk/vehicle-enquiry/v1/vehicles";
const KEEP = ["registrationNumber","make","colour","fuelType","engineCapacity","co2Emissions","euroStatus","yearOfManufacture","monthOfFirstRegistration",
  "dateOfLastV5CIssued","markedForExport","typeApproval","wheelplan","revenueWeight","taxStatus","taxDueDate","motStatus","motExpiryDate","realDrivingEmissions"];
const mem = new Map();
export function vesPlate(p) { const v = String(p || "").replace(/\s+/g, "").toUpperCase(); return /^[A-Z0-9]{2,8}$/.test(v) ? v : ""; }
export function vesPick(d) { const o = {}; KEEP.forEach(k => { if (d && d[k] != null) o[k] = d[k]; }); return o; }
export function _resetVes() { mem.clear(); }
export async function vesHandle(sp, headers, env, fetchFn = fetch, now = Date.now()) {
  const h = Object.assign({}, headers, { "Cache-Control": "no-store" });
  if (!env || !env.DVLA_VES_KEY) return new Response(JSON.stringify({ error: "Not switched on" }), { status: 503, headers: h });
  const plate = vesPlate(sp.get("plate"));
  if (!plate) return new Response(JSON.stringify({ error: "Bad plate" }), { status: 400, headers: h });
  const hit = mem.get(plate);
  if (hit && now - hit.at < 6 * 3600e3) return new Response(JSON.stringify(hit.data), { status: 200, headers: h });
  let r;
  try {
    r = await fetchFn(VES_API, { method: "POST", headers: { "x-api-key": env.DVLA_VES_KEY, "Content-Type": "application/json", "Accept": "application/json" }, body: JSON.stringify({ registrationNumber: plate }) });
  } catch (e) { return new Response(JSON.stringify({ error: "DVLA not reachable" }), { status: 502, headers: h }); }
  if (r.status === 404) return new Response(JSON.stringify({ error: "Not found" }), { status: 404, headers: h });
  if (!r.ok) return new Response(JSON.stringify({ error: "DVLA error " + r.status }), { status: 502, headers: h });
  const data = vesPick(await r.json());
  if (mem.size > 500) mem.clear();
  mem.set(plate, { at: now, data });
  return new Response(JSON.stringify(data), { status: 200, headers: h });
}
