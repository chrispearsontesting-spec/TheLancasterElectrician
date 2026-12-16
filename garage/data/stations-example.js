/* Trac3 Route costs: stations and chargers along your route (T3StationsData). EXAMPLE DATA ONLY.
   Swap this one file for live data later: keep the same shape and set example:false. Nothing else needs changing.

   LIVE SHAPES EXPECTED

   1) Fuel: UK government Fuel Finder per-forecourt data, via our proxy Worker (GET /fuel?lat=&lng=&miles=&fuel=e10|e5|b7|sdv|b10|hvo).
      The Worker already parses Fuel Finder feeds in proxy/mot-lib.js (parseFuelFeed -> joinOfficialStations -> filterFuelStations)
      and returns:
        { stations: [ { id, brand, address, postcode, lat, lng, distance (miles from the query point),
                        price (pence per litre), unit:"p/L", grade:"E10"|"B7"|..., updated, stale } ] }
      route-stations.js maps each of those to a fuel row below; "off" (miles off the route) and "along" (fraction of the route)
      are worked out in the app from lat/lng and the route line (fuel-stop-lib.js), the Worker does not send them.
      UK average for the saving: Worker GET /fuel-avg -> { petrol_ppl|e10_ppl, diesel_ppl|b7_ppl, ... }.

   2) Chargers: Open Charge Map API v3, via the Worker only (GET /chargers?lat=&lng=&miles=&minKw=50), because the OCM key
      must never ship in the app. OCM returns POIs shaped like:
        { ID, OperatorInfo:{ Title }, AddressInfo:{ Title, Latitude, Longitude },
          Connections:[ { ConnectionType:{ Title }, PowerKW, LevelID } ], UsageCost:"..." }
      The Worker should trim each POI to a charger row below:
        { id: ID, operator: OperatorInfo.Title, name: AddressInfo.Title, lat, lng,
          kw: max Connections[].PowerKW, connectors: unique Connections[].ConnectionType.Title (short names: "CCS","CHAdeMO","Type 2"),
          priceKwh: number parsed from UsageCost, or null when not listed }
      Rapid = 50 kW and above.

   ROWS BELOW (what route-stations.js reads)
   off = straight-line miles off the route; along = fraction (0-1) of the route where the station is.
   fuel:     { id, brand, name, lat, lng, off (miles off route), along (0-1), prices:{ e10, e5, b7, sdv } (pence per litre) }
   chargers: { id, operator, name, lat, lng, off, along, kw, connectors:[..], priceKwh (p per kWh) or null }
*/
(function (root) {
  "use strict";
  root.T3StationsData = {
    example: true,
    avg: { e10: 149.9, e5: 158.2, b7: 155.4, sdv: 165.8 },
    fuel: [
      { id: "f1", brand: "Tesco", name: "Tesco Extra Lancaster", lat: 54.0512, lng: -2.8061, off: 0.3, along: 0.18, prices: { e10: 146.9, e5: 154.9, b7: 152.9 } },
      { id: "f2", brand: "Shell", name: "Shell Scotforth Road", lat: 54.0298, lng: -2.7890, off: 0.1, along: 0.27, prices: { e10: 151.9, e5: 159.9, b7: 157.9, sdv: 167.9 } },
      { id: "f3", brand: "Asda", name: "Asda Preston", lat: 53.7640, lng: -2.7050, off: 1.4, along: 0.55, prices: { e10: 145.7, e5: 153.7, b7: 151.7 } },
      { id: "f4", brand: "BP", name: "BP Garstang Bypass", lat: 53.9010, lng: -2.7700, off: 0.6, along: 0.41, prices: { e10: 152.9, e5: 161.9, b7: 158.9, sdv: 168.9 } },
      { id: "f5", brand: "Morrisons", name: "Morrisons Chorley", lat: 53.6530, lng: -2.6320, off: 0.9, along: 0.72, prices: { e10: 147.9, e5: 155.9, b7: 153.9 } },
      { id: "f6", brand: "Esso", name: "Esso Bolton Road", lat: 53.5900, lng: -2.5200, off: 0.2, along: 0.86, prices: { e10: 150.9, e5: 158.9, b7: 156.9 } }
      ,{ id: "f7", brand: "Jet", name: "Jet Morecambe Road", lat: 54.0620, lng: -2.8150, off: 0.5, along: 0.08, prices: { e10: 148.9, e5: 156.9, b7: 154.9 } }
      ,{ id: "f8", brand: "Texaco", name: "Texaco Lancaster Road Carnforth", lat: 54.1280, lng: -2.7700, off: 3.2, along: 0.12, prices: { e10: 144.9, e5: 153.9, b7: 150.9 } }
      ,{ id: "f9", brand: "Sainsbury's", name: "Sainsbury's Fulwood Preston", lat: 53.7750, lng: -2.7150, off: 2.4, along: 0.50, prices: { e10: 146.9, e5: 154.9, b7: 152.9 } }
      ,{ id: "f10", brand: "Morrisons", name: "Morrisons Lancaster", lat: 54.0490, lng: -2.7960, off: 0.7, along: 0.22, prices: { e10: 147.4, e5: 155.4, b7: 153.4 } }
      ,{ id: "f11", brand: "Shell", name: "Shell Manchester Road Bolton", lat: 53.5650, lng: -2.4400, off: 0.4, along: 0.95, prices: { e10: 149.9, e5: 157.9, b7: 155.9 } }
    ],
    chargers: [
      { id: "c1", operator: "InstaVolt", name: "InstaVolt Lancaster", lat: 54.0460, lng: -2.7990, off: 0.4, along: 0.20, kw: 120, connectors: ["CCS", "CHAdeMO"], priceKwh: 89 },
      { id: "c2", operator: "Tesla Supercharger", name: "Tesla Supercharger Preston", lat: 53.7700, lng: -2.6900, off: 1.1, along: 0.54, kw: 250, connectors: ["CCS"], priceKwh: 56 },
      { id: "c3", operator: "GRIDSERVE", name: "GRIDSERVE M6 Lancaster", lat: 54.0100, lng: -2.7700, off: 0.2, along: 0.33, kw: 350, connectors: ["CCS", "CHAdeMO"], priceKwh: 79 },
      { id: "c4", operator: "Osprey", name: "Osprey Chorley", lat: 53.6500, lng: -2.6400, off: 0.8, along: 0.71, kw: 150, connectors: ["CCS"], priceKwh: null },
      { id: "c5", operator: "Ionity", name: "Ionity M61", lat: 53.5800, lng: -2.5100, off: 0.5, along: 0.88, kw: 350, connectors: ["CCS"], priceKwh: 74 },
      { id: "c6", operator: "bp pulse", name: "bp pulse Garstang", lat: 53.8990, lng: -2.7650, off: 0.3, along: 0.43, kw: 50, connectors: ["CCS", "CHAdeMO"], priceKwh: 83 }
    ]
  };
})(typeof window !== "undefined" ? window : this);
