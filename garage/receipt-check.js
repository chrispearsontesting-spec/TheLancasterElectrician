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
  function categoryOf(d){
    if(!d) return "Other";
    if(d.category&&CATS.indexOf(d.category)>=0) return d.category;
    if(d.litres!=null&&d.litres!==""||d.ppl!=null&&d.ppl!=="") return "Fuel";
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
  /* HMRC approved mileage rates for cars and vans: 45p for the first 10,000 business miles, 25p after. */
  function mileageAllowance(miles){ miles=Math.max(0,+miles||0); return r2(Math.min(miles,10000)*0.45+Math.max(0,miles-10000)*0.25); }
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
  function journeysCsv(js, tags){
    var rows=[["Date","Start time","From","To","Purpose","Miles"]], tot=0;
    js.forEach(function(j){ var m=+j.miles||0; tot+=m; var d=new Date(j.when);
      rows.push([d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0"),
        String(d.getHours()).padStart(2,"0")+":"+String(d.getMinutes()).padStart(2,"0"), j.from||"", j.to||"", ((tags||{})[j.id]||{}).purpose||"", m.toFixed(1)]); });
    rows.push(["Total","","","","",tot.toFixed(1)]);
    return csv(rows);
  }
  var api={CATS:CATS,num:num,r2:r2,vatRateFor:vatRateFor,autoVat:autoVat,categoryOf:categoryOf,isFuel:isFuel,cleanVatNo:cleanVatNo,vatNoOk:vatNoOk,
    check:check,whenOf:whenOf,normPlate:normPlate,forCar:forCar,tankWindow:tankWindow,journeysBetween:journeysBetween,
    taxYearOf:taxYearOf,taxYearRange:taxYearRange,taxYearLabel:taxYearLabel,mileageAllowance:mileageAllowance,
    csv:csv,receiptsCsv:receiptsCsv,journeysCsv:journeysCsv};
  if(typeof module!=="undefined"&&module.exports) module.exports=api; else root.D3Receipts=api;
})(typeof window!=="undefined"?window:globalThis);
