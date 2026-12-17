/* Trac3 receipts: categories, VAT, instant sanity check, journeys on a tank, UK tax year,
   mileage allowance and accountant CSVs. Pure functions (no DOM) so they can be unit tested. */
(function(root){
  "use strict";
  var CATS=["Fuel","Servicing & repairs","Tyres","MOT","Insurance","Road tax","Parking & tolls","Other"];
  /* VAT is charged at 20% except MOT, insurance (IPT, not VAT) and road tax. Always editable. */
  var NO_VAT={"MOT":1,"Insurance":1,"Road tax":1};
  function r2(n){ return Math.round((+n||0)*100)/100; }
  function num(v){ if(v==null||v==="") return null; var n=parseFloat(String(v).replace(/[£,\s]/g,"")); return isNaN(n)?null:n; }
  function vatRateFor(cat){ return NO_VAT[cat]?0:20; }
  /* VAT inside a VAT-inclusive total: total * rate / (100 + rate). */
  function autoVat(total, cat){ var t=num(total); if(t==null) return null; var r=vatRateFor(cat); return r2(t*r/(100+r)); }
  /* Fuel when litres or price per litre were read, or the seller / receipt text says fuel, petrol, diesel or unleaded.
     A saved category always wins, so a choice the user made is kept. */
  function looksFuel(d){
    if(d.litres!=null&&d.litres!==""||d.ppl!=null&&d.ppl!=="") return true;
    var who=[d.supplier,d.garage,d.title].filter(Boolean).join(" ");
    if(/\b(fuel|petrol|diesel|unleaded|forecourt)\b/i.test(who)) return true;
    if(d.slot==="invoice"||d.mechId) return false;
    return /\b(fuel|petrol|diesel|unleaded|forecourt)\b/i.test(String(d.text||""));
  }
  function categoryOf(d){
    if(!d) return "Other";
    if(d.category&&CATS.indexOf(d.category)>=0) return d.category;
    if(looksFuel(d)) return "Fuel";
    return (d.slot==="receipt"||d.slot==="invoice")?"Servicing & repairs":"Other";
  }
  function isFuel(d){ return categoryOf(d)==="Fuel"; }
  function cleanVatNo(v){ return String(v||"").toUpperCase().replace(/[\s.-]/g,""); }
  function vatNoOk(v){ v=cleanVatNo(v); return !v || /^GB\d{9}$/.test(v) || /^GB\d{12}$/.test(v) || /^GB(GD|HA)\d{3}$/.test(v); }
  /* Returns {ok, issues:[short text]}. Missing key fields or numbers that don't add up -> not ok. */
  function check(d){
    var issues=[], total=num(d&&d.total), vat=num(d&&d.vat);
    if(!(d&&d.dateISO)) issues.push("Date missing");
    if(!(d&&(d.supplier||d.garage))) issues.push("Seller missing");
    if(total==null||total<=0) issues.push("Total missing");
    if(total!=null&&vat!=null&&vat>total) issues.push("VAT is more than the total");
    if(vat!=null&&vat<0) issues.push("VAT is below zero");
    if(d&&d.vatNo&&!vatNoOk(d.vatNo)) issues.push("VAT number should be GB + 9 digits");
    if(isFuel(d)){
      var l=num(d.litres), p=num(d.ppl);
      if(l==null||p==null) issues.push("Litres or price per litre missing");
      else if(total!=null&&Math.abs(l*p/100-total)>0.15) issues.push("Litres × price ≠ total (£"+r2(l*p/100).toFixed(2)+")");
    }
    return {ok:!issues.length, issues:issues};
  }
  /* Date + time (local) -> ms. No time: start of that day. */
  function whenOf(d){
    if(!d||!d.dateISO) return (d&&(d.docDate||d.at))||0;
    var t=/^\d{1,2}:\d{2}$/.test(d.time||"")?d.time:"00:00";
    var x=new Date(d.dateISO.slice(0,10)+"T"+(t.length===4?"0"+t:t)+":00");
    return isNaN(x)?0:x.getTime();
  }
  function normPlate(p){ return String(p||"").toUpperCase().replace(/[^A-Z0-9]/g,""); }
  function forCar(log, plate){ plate=normPlate(plate); return (log||[]).filter(function(t){ return t&&+t.when>0&&(!plate||!t.plate||normPlate(t.plate)===plate); }); }
  /* Journeys started from this fill-up until the next fill-up (or now). */
  function tankWindow(doc, fuelDocs, now){
    var from=whenOf(doc), to=now||Date.now();
    (fuelDocs||[]).forEach(function(x){ var w=whenOf(x); if(x.id!==doc.id&&w>from&&w<to) to=w; });
    return {from:from,to:to};
  }
  function journeysBetween(log, from, to, plate){
    return forCar(log,plate).filter(function(t){ return t.when>=from&&t.when<to; }).sort(function(a,b){ return a.when-b.when; });
  }
  /* UK tax year: 6 Apr Y to 5 Apr Y+1. Key = start year. */
  function taxYearOf(ms){ var d=new Date(ms||Date.now()), y=d.getFullYear(); return (d.getMonth()<3||(d.getMonth()===3&&d.getDate()<6))?y-1:y; }
  function taxYearRange(y){ return {from:new Date(y,3,6).getTime(), to:new Date(y+1,3,6).getTime()}; }
  function taxYearLabel(y){ return y+"/"+String((y+1)%100).padStart(2,"0")+" (6 Apr "+y+" – 5 Apr "+(y+1)+")"; }
  /* HMRC simplified expenses mileage rates, by tax year start (pence per mile).
     Sources: https://www.gov.uk/simpler-income-tax-simplified-expenses/vehicles and
     https://www.gov.uk/government/publications/rates-and-allowances-travel-mileage-and-fuel-allowances/travel-mileage-and-fuel-rates-and-allowances
     Checked 2026-12-17. To add a change, add one line: year: { first: pence up to 10,000 business miles, after: pence, bike: pence }.
     The 10,000-mile threshold is per person across all their cars and vans; motorcycles are 24p with no threshold. */
  var MILEAGE_RATES={
    2011:{first:45,after:25,bike:24},
    2026:{first:55,after:25,bike:24}
  };
  var THRESHOLD=10000;
  function mileageRates(year){
    var ys=Object.keys(MILEAGE_RATES).map(Number).sort(function(a,b){ return a-b; }), pick=ys[0];
    ys.forEach(function(y){ if(y<=year) pick=y; });
    return MILEAGE_RATES[pick];
  }
  /* Motorcycle from the car's saved DVLA data (type approval L, 2-wheel plan, or body); tricycles/quads and unknowns count as car/van. */
  function isMotorcycle(c){
    if(!c) return false;
    var ta=String(c.typeApproval||"").toUpperCase().replace(/\s/g,""), wp=String(c.wheelplan||"").toUpperCase();
    if(/^L(2|5|6|7)/.test(ta)||/^(3|4) ?WHEEL|TRICYCLE|QUAD/.test(wp)) return false;
    return c.body==="motorcycle"||/^L/.test(ta)||/^2 ?WHEEL|MOTORCYCLE/.test(wp);
  }
  function mileageAllowance(miles,year){ miles=Math.max(0,+miles||0); var r=mileageRates(year==null?taxYearOf():year); return r2(Math.min(miles,THRESHOLD)*r.first/100+Math.max(0,miles-THRESHOLD)*r.after/100); }
  /* Business journeys for the tax year across all cars, in date order. Each journey goes to the car whose plate it has;
     a journey with no plate counts for the selected car. Motorcycles are kept apart (24p, not in the 10,000).
     Returns the selected car's share: miles at each rate, amount, and the journey where the total passed 10,000. */
  function allowanceSplit(o){
    var year=o.year, rg=taxYearRange(year), r=mileageRates(year), tags=o.tags||{}, sel=normPlate(o.plate);
    var cars={}; (o.cars||[]).forEach(function(c){ cars[normPlate(c.plate)]=c; });
    var selBike=isMotorcycle(cars[sel]);
    var js=(o.log||[]).filter(function(j){ return j&&+j.when>=rg.from&&j.when<rg.to&&(tags[j.id]||{}).biz; }).sort(function(a,b){ return a.when-b.when; });
    var run=0, out={bike:selBike,rates:r,first:0,after:0,bikeMiles:0,allMiles:0,amount:0,cross:null,crossId:null,marks:{}};
    js.forEach(function(j){
      var p=normPlate(j.plate), mine=!p||p===sel, bike=isMotorcycle(p?cars[p]:cars[sel]), m=+j.miles||0;
      if(bike){ if(mine&&selBike){ out.bikeMiles+=m; } return; }
      var before=run; run+=m;
      var hi=Math.max(0,Math.min(m,THRESHOLD-before)), lo=m-hi;
      if(before<THRESHOLD&&run>=THRESHOLD){ out.cross={when:j.when,id:j.id}; out.crossId=j.id; }
      else if(run>THRESHOLD) out.marks[j.id]="25p";
      if(out.crossId===j.id&&lo>0) out.marks[j.id]="Rate changes to 25p";
      else if(out.crossId===j.id) out.marks[j.id]="10,000 reached";
      if(mine&&!selBike){ out.first+=hi; out.after+=lo; }
    });
    out.allMiles=selBike?out.bikeMiles:run;
    out.amount=selBike?r2(out.bikeMiles*r.bike/100):r2(out.first*r.first/100+out.after*r.after/100);
    out.firstAmt=r2(out.first*r.first/100); out.afterAmt=r2(out.after*r.after/100);
    out.left=Math.max(0,THRESHOLD-run);
    return out;
  }
  function csvCell(v){ v=v==null?"":String(v); return /[",\n\r]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v; }
  function csv(rows){ return rows.map(function(r){ return r.map(csvCell).join(","); }).join("\r\n")+"\r\n"; }
  function money(v){ var n=num(v); return n==null?"":n.toFixed(2); }
  function receiptsCsv(docs){
    var rows=[["Date","Time","Type","Category","Seller","VAT number","Net (£)","VAT (£)","Total (£)","Status"]];
    docs.slice().sort(function(a,b){ return whenOf(a)-whenOf(b); }).forEach(function(d){
      var t=num(d.total), v=num(d.vat);
      rows.push([d.dateISO||"", d.time||"", d.slot==="invoice"?"Invoice":"Receipt", categoryOf(d), d.supplier||d.garage||d.title||"",
        cleanVatNo(d.vatNo), t==null?"":(t-(v||0)).toFixed(2), money(v), money(t), d.checked?"Checked":"Needs checking"]);
    });
    return csv(rows);
  }
  function journeysCsv(js, tags, marks){
    var rows=[["Date","Start time","From","To","Purpose","Miles"].concat(marks?["Rate note"]:[])], tot=0;
    js.forEach(function(j){ var m=+j.miles||0; tot+=m; var d=new Date(j.when);
      rows.push([d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0"),
        String(d.getHours()).padStart(2,"0")+":"+String(d.getMinutes()).padStart(2,"0"), j.from||"", j.to||"", ((tags||{})[j.id]||{}).purpose||"", m.toFixed(1)].concat(marks?[marks[j.id]||""]:[])); });
    rows.push(["Total","","","","",tot.toFixed(1)]);
    return csv(rows);
  }
  var api={CATS:CATS,num:num,r2:r2,vatRateFor:vatRateFor,autoVat:autoVat,categoryOf:categoryOf,isFuel:isFuel,cleanVatNo:cleanVatNo,vatNoOk:vatNoOk,
    check:check,whenOf:whenOf,normPlate:normPlate,forCar:forCar,tankWindow:tankWindow,journeysBetween:journeysBetween,
    taxYearOf:taxYearOf,taxYearRange:taxYearRange,taxYearLabel:taxYearLabel,mileageAllowance:mileageAllowance,MILEAGE_RATES:MILEAGE_RATES,THRESHOLD:THRESHOLD,mileageRates:mileageRates,isMotorcycle:isMotorcycle,allowanceSplit:allowanceSplit,
    csv:csv,receiptsCsv:receiptsCsv,journeysCsv:journeysCsv};
  if(typeof module!=="undefined"&&module.exports) module.exports=api; else root.D3Receipts=api;
})(typeof window!=="undefined"?window:globalThis);
