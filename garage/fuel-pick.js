window.FUEL_PICK=window.FUEL_PICK||"diesel";
window.CYCLE=window.CYCLE||"combined";
function fuelFamilyOf(kind){
  kind=String(kind||"").toLowerCase();
  if(kind==="offpeak"||kind==="peak"||kind==="electric") return "electric";
  if(kind==="diesel"||kind==="b7"||kind==="sdv"||kind==="b10"||kind==="hvo") return "diesel";
  return "petrol";
}
function pplOf(pick,P){
  P=P||window.PRICE||{};
  pick=String(pick||"").toLowerCase();
  if(pick==="e5") return +P.e5||0;
  if(pick==="sdv") return +P.sdv||0;
  if(pick==="b10") return +P.b10||0;
  if(pick==="hvo") return +P.hvo||0;
  if(pick==="diesel"||pick==="b7") return +P.diesel||0;
  return +P.petrol||0;
}
function mpgRow(){
  var c=window.car||{};
  var hay=String(c.name||c.nick||"").toLowerCase();
  var list=window.MPG_UK||[];
  var best=null, score=0, i;
  var want=window.FUEL_PICK==="offpeak"||window.FUEL_PICK==="peak"?"electric":window.FUEL_PICK;
  for(i=0;i<list.length;i++){
    var row=list[i];
    var model=String(row[1]||"").toLowerCase();
    if(model.length<3||hay.indexOf(model)<0) continue;
    var fuel=String(row[3]||"").toLowerCase();
    var pts=model.length;
    if(hay.indexOf(String(row[0]||"").toLowerCase())>=0) pts+=20;
    if(want==="electric"&&fuel.indexOf("elect")>=0) pts+=30;
    if(fuelFamilyOf(want)==="diesel"&&fuel.indexOf("diesel")>=0) pts+=25;
    if(fuelFamilyOf(want)==="petrol"&&fuel.indexOf("petrol")>=0) pts+=25;
    if(pts>score){ best=row; score=pts; }
  }
  return score>=8?best:null;
}
// Official figure matched by year/engine/test cycle (mpg-lookup.js), shown as a real-world estimate.
var __offCache={};
function officialPick(kind){
  if(!window.MpgLookup||kind==="electric") return null;
  var g=null; try{var s=JSON.parse(localStorage.getItem("gt.garage")||"null"); g=s&&s.cars&&(s.cars[s.i]||s.cars[0]);}catch(e){}
  if(!g||!(g.make||g.name)) return null;
  var fam=MpgLookup.fuelFamily(g.fuel);
  if((fuelFamilyOf(kind)==="diesel")!==(fam==="diesel")) return null;
  var key=[g.make,g.model,g.name,g.fuel,g.year,g.engine,g.co2].join("|");
  if(!(key in __offCache)){
    var r=MpgLookup.lookUp({make:g.make||"",model:g.model||"",name:g.name||[g.make,g.model].join(" "),fuel:g.fuel,year:+g.year||null,engine:+g.engine||null,firstUsedDate:g.firstUsedDate||g.regDate||null,co2:+g.co2||null});
    __offCache[key]=r&&r.costMpg&&!r.phev?r:null;
  }
  return __offCache[key];
}
// Your own fill-ups (gt.fuelLog.v1) beat any official figure once there are enough.
function learnedPick(kind){
  if(!window.FuelCompare||kind==="electric") return null;
  var g=null; try{var s=JSON.parse(localStorage.getItem("gt.garage")||"null"); g=s&&s.cars&&(s.cars[s.i]||s.cars[0]);}catch(e){}
  var plate=g&&g.plate?String(g.plate).toUpperCase().replace(/\s/g,""):"";
  return FuelCompare.learnedMpg(FuelCompare.fillups(), plate);
}
function cycleMpg(kind){
  var box=document.getElementById("mpgOverride");
  var row=mpgRow();
  if(!row) return (box&&+box.value)||(fuelFamilyOf(kind)==="electric"?3.5:fuelFamilyOf(kind)==="diesel"?45:40);
  if(window.CYCLE==="custom"&&box&&+box.value) return +box.value;
  if(kind==="electric") return row[7]||3.5;
  if(window.CYCLE==="combined"){ var lm=learnedPick(kind); if(lm) return lm.mpg; var off=officialPick(kind); if(off) return off.costMpg; }
  if(window.CYCLE==="urban") return row[4]||row[6]||45;
  if(window.CYCLE==="extra") return row[5]||row[6]||45;
  return row[6]||row[4]||row[5]||45;
}
function markCycles(){
  var nodes=document.querySelectorAll(".cycle");
  for(var i=0;i<nodes.length;i++) nodes[i].className="cycle"+(nodes[i].getAttribute("data-cycle")===window.CYCLE?" on":"");
}
function markFuel(){
  var cells=document.querySelectorAll(".pcell[data-fuel]");
  for(var i=0;i<cells.length;i++) cells[i].className="pcell"+(cells[i].getAttribute("data-fuel")===window.FUEL_PICK?" on":"");
  var pick=window.FUEL_PICK;
  var electric=pick==="offpeak"||pick==="peak";
  var kind=electric?"electric":fuelFamilyOf(pick);
  var row=mpgRow();
  var cycles=document.getElementById("cycles");
  var note=document.getElementById("fuelNote");
  var lab=document.getElementById("mpgLabel");
  var box=document.getElementById("mpgOverride");
  if(!row){
    if(cycles) cycles.className="cycles hide";
    window.CYCLE="custom";
    if(lab) lab.textContent=electric?"Miles per kWh":"Miles per gallon";
    if(box){ box.hidden=false; if(!+box.value) box.value=electric?"3.5":"40"; box.placeholder=electric?"e.g. 3.5":"e.g. 40"; }
    if(note) note.textContent="Not listed. Type this car's figure.";
  }else{
    if(cycles) cycles.className="cycles";
    markCycles();
    var fig=cycleMpg(kind);
    if(box){ box.hidden=window.CYCLE!=="custom"; if(window.CYCLE!=="custom") box.value=String(fig); }
    if(lab) lab.textContent=electric?"Miles per kWh":"Economy";
    var cycleName={urban:"Urban",extra:"Extra-urban",combined:"Combined",custom:"Custom"}[window.CYCLE]||"Combined";
    var lm=window.CYCLE==="combined"?learnedPick(kind):null, off=window.CYCLE==="combined"&&!lm?officialPick(kind):null;
    if(note) note.textContent=lm?("From your "+lm.n+" fill-ups: "+lm.mpg+" mpg. Tap Custom if yours differs."):off?("Real-world est. "+off.costMpg+" mpg \u00b7 official "+off.official+" mpg ("+off.scheme+"). Tap Custom if yours differs."):(cycleName+". Using "+fig+(electric?" miles per kWh. ":" mpg. ")+row[0]+" "+row[1]+" "+(row[2]||"")+" \u00b7 "+(row[8]||"official"));
  }
  if(window.car) car.kind=kind;
}
function refreshFuel(){
  if(window.lastTrip&&typeof paintResult==="function") paintResult(lastTrip.title,lastTrip.oneMiles||lastTrip.miles,lastTrip.oneSecs||lastTrip.secs,lastTrip.roads);
}
function pickFuel(kind){ window.FUEL_PICK=kind; if(window.CYCLE==="custom") window.CYCLE="combined"; markFuel(); refreshFuel(); }
function pickCycle(cycle){ window.CYCLE=cycle; markFuel(); refreshFuel(); }
function wrapCosts(){
  if(window.__fuelWrapped||typeof costs!=="function") return;
  window.costs=function(miles,secs){
    var pick=window.FUEL_PICK||"diesel";
    var P=window.PRICE||{};
    var UK=4.54609, mins=(+secs||0)/60;
    if(pick==="offpeak"||pick==="peak"){
      var mpk=cycleMpg("electric")||3.5;
      var rate=(pick==="offpeak"?(+P.offpeak||9.9):(+P.electric||26.32))/100;
      var kwh=miles/mpk, qk=miles/(mpk*0.82);
      return {ecoGBP:kwh*rate,quickGBP:qk*rate,ecoMin:mins,quickMin:mins*0.88,ecoUse:kwh.toFixed(1)+" kWh",quickUse:qk.toFixed(1)+" kWh"};
    }
    var mpg=cycleMpg(pick);
    var ppl=(pplOf(pick,P)||0)/100;
    var ecoL=miles/Math.max(mpg,1)*UK, qL=miles/Math.max(mpg*0.8,1)*UK;
    return {ecoGBP:ecoL*ppl,quickGBP:qL*ppl,ecoMin:mins,quickMin:mins*0.88,ecoUse:ecoL.toFixed(1)+" L",quickUse:qL.toFixed(1)+" L"};
  };
  window.__fuelWrapped=true;
}
function bootFuel(){
  wrapCosts();
  var g=null;
  try{var s=JSON.parse(localStorage.getItem("gt.garage")||"null"); g=s&&s.cars&&(s.cars[s.i]||s.cars[0]);}catch(e){}
  var fuel=String((g&&g.fuel)||(window.car&&car.fuel)||"diesel").toLowerCase();
  window.FUEL_PICK=fuel.indexOf("electric")>=0&&fuel.indexOf("hybrid")<0?"offpeak":(fuel.indexOf("petrol")>=0||fuel.indexOf("hybrid")>=0?"petrol":"diesel");
  var cells=document.querySelectorAll(".pcell[data-fuel]");
  for(var i=0;i<cells.length;i++) cells[i].onclick=function(){ pickFuel(this.getAttribute("data-fuel")); };
  var cycles=document.querySelectorAll(".cycle");
  for(var j=0;j<cycles.length;j++) cycles[j].onclick=function(){ pickCycle(this.getAttribute("data-cycle")); };
  var box=document.getElementById("mpgOverride");
  if(box) box.addEventListener("input",function(){ window.CYCLE="custom"; markFuel(); refreshFuel(); });
  markFuel();
}
if(document.readyState==="loading") document.addEventListener("DOMContentLoaded",bootFuel);
else bootFuel();
