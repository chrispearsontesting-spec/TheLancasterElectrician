/* Trac3 parts and tyre brand tiers (T3Brands). Small editable list: move a brand between lines to change its tier.
   Used by shop.js for Budget / Mid-range / Premium (High-end for parts). A brand not listed counts as Budget. */
(function(root){
  "use strict";
  var TIERS={
    premium:["Bosch","Mann","Mann-Filter","Mahle","Brembo","Febi","Febi Bilstein","Castrol","Mobil 1","Shell","Michelin","Continental","Pirelli","Bridgestone","Goodyear","Varta","NGK","Denso","Bilstein","Sachs","TRW","ATE","Gates","INA","Osram","Philips","Valeo","Liqui Moly","Motul"],
    mid:["Blue Print","Mintex","Pagid","Delphi","Hankook","Falken","Kumho","Nexen","Uniroyal","Dayco","Champion","Ring","Exide","Yuasa","Comline","Fuchs","Millers","Comma","Purflux","Valvoline","Monroe","KYB","Ferodo","Hella"],
    budget:["Ridex","Stark","Mapco","Triscan","Juratek","Powermax","Lanvigator","Davanti","Landsail","Linglong","Autobahn","Triple QX","Granville","Starline","Powerdrive"]
  };
  var MAP={};
  Object.keys(TIERS).forEach(function(t){ TIERS[t].forEach(function(b){ MAP[b.toLowerCase()]=t; }); });
  function tier(brand){ return MAP[String(brand||"").trim().toLowerCase()]||"budget"; }
  root.T3Brands={TIERS:TIERS,tier:tier};
  if(typeof module!=="undefined"&&module.exports) module.exports=root.T3Brands;
})(typeof window!=="undefined"?window:globalThis);
