function paintPrices(){
  function setP(id, val){ var el=document.getElementById(id); if(el&&+val) el.textContent=(+val).toFixed(1)+"p"; }
  function showCell(id, on){ var el=document.getElementById(id); if(el) el.classList.toggle("hide", !on); }
  setP("pDiesel", PRICE.diesel); setP("pPetrol", PRICE.petrol);
  setP("pE5", PRICE.e5); setP("pSdv", PRICE.sdv); setP("pB10", PRICE.b10); setP("pHvo", PRICE.hvo);
  showCell("cellB10", +PRICE.b10); showCell("cellHvo", +PRICE.hvo);
  if(document.getElementById("pOff")) document.getElementById("pOff").textContent=(+(PRICE.offpeak||9.9)).toFixed(1)+"p";
  if(document.getElementById("pPeak")) document.getElementById("pPeak").textContent=(+(PRICE.electric||26.3)).toFixed(1)+"p";
  if(document.getElementById("priceWhen")) document.getElementById("priceWhen").textContent=(PRICE.date||"")+" \u00b7 fuel daily \u00b7 electric is the Ofgem cap";
  var bits=["Diesel "+PRICE.diesel+"p","Unleaded (E10) "+PRICE.petrol+"p"];
  if(+PRICE.e5) bits.push("Super unleaded "+PRICE.e5+"p");
  if(+PRICE.sdv) bits.push("Premium diesel "+PRICE.sdv+"p");
  bits.push("off-peak "+(PRICE.offpeak||9.9)+"p");
  if(document.getElementById("priceLine")) document.getElementById("priceLine").textContent=bits.join(" \u00b7 ");
}
function loadLivePrices(){
  fetch("prices.json?t="+Date.now(),{cache:"no-store"}).then(function(r){return r.json()}).then(function(p){
    if(!PRICE._fromAvg){
      if(+p.petrol_ppl||+p.e10_ppl) PRICE.petrol=+(p.petrol_ppl||p.e10_ppl);
      if(+p.diesel_ppl||+p.b7_ppl) PRICE.diesel=+(p.diesel_ppl||p.b7_ppl);
      if(+p.e5_ppl) PRICE.e5=+p.e5_ppl;
      if(+p.sdv_ppl) PRICE.sdv=+p.sdv_ppl;
      if(+p.b10_ppl) PRICE.b10=+p.b10_ppl;
      if(+p.hvo_ppl) PRICE.hvo=+p.hvo_ppl;
    }
    if(+p.electric_pkwh) PRICE.electric=+p.electric_pkwh;
    if(+p.offpeak_pkwh) PRICE.offpeak=+p.offpeak_pkwh;
    if(p.date) PRICE.date=p.date;
    if(p.source) PRICE.source=p.source;
    paintPrices();
    if(typeof lastTrip!=="undefined"&&lastTrip&&typeof paintResult==="function"){
      paintResult(lastTrip.title,lastTrip.oneMiles||lastTrip.miles,lastTrip.oneSecs||lastTrip.secs,lastTrip.roads);
    }
  }).catch(function(){paintPrices()});
}
loadLivePrices();
