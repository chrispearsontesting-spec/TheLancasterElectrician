(function(){
  var R=window.T3Rates; if(!R) return;
  function $(i){return document.getElementById(i);}
  var mode="own";
  function gbp(n){return "£"+(+n||0).toLocaleString("en-GB",{minimumFractionDigits:2,maximumFractionDigits:2});}
  function p(n){return Math.round(n*100)+"p";}
  function calc(){
    var m=+$("mi").value||0;
    if(mode==="own"){ $("out").textContent=gbp(R.amapClaim(m)); $("outNote").textContent="Tax-free amount at "+p(R.amap.car.first)+" a mile for the first 10,000, then "+p(R.amap.car.after)+". If your employer pays less, you can claim tax relief on the gap.";}
    else { var r=R.afrRate($("fu").value,$("cc").value); $("out").textContent=gbp(m*r); $("outNote").textContent="Fuel only, at the advisory rate of "+p(r)+" a mile (from "+R.fmtDate(R.afr.from)+").";}
  }
  $("mode").addEventListener("click",function(e){var b=e.target.closest("button");if(!b)return;mode=b.getAttribute("data-m");
    [].forEach.call($("mode").children,function(x){x.classList.toggle("on",x===b);}); $("coBox").classList.toggle("hide",mode!=="co"); calc();});
  ["mi","fu","cc"].forEach(function(i){$(i).addEventListener("input",calc);});
  $("useLog").onclick=function(){ var y=new Date(),s=new Date(y.getFullYear()-(y<new Date(y.getFullYear(),3,6)?1:0),3,6).getTime(),t=0;
    try{JSON.parse(localStorage.getItem("gt.driveLog")||"[]").forEach(function(x){if((x.when||0)>=s)t+=+x.miles||0;});}catch(e){}
    $("mi").value=Math.round(t); calc(); $("outNote").textContent+=" Uses all journeys recorded since 6 April. Remove private miles.";};
  try{var g=JSON.parse(localStorage.getItem("gt.garage")||"null"),c=g&&g.cars&&(g.cars[g.i]||g.cars[0]);
    if(c){ if(c.fuel){var f=String(c.fuel).toLowerCase();$("fu").value=/diesel/.test(f)?"diesel":/elec/.test(f)?"electric":/lpg/.test(f)?"lpg":"petrol";} if(c.engine) $("cc").value=c.engine; }}catch(e){}
  function rows(a){return "<table>"+a.map(function(r){return "<tr><td>"+r[0]+"</td><td>"+r[1]+"</td></tr>";}).join("")+"</table>";}
  var A=R.afr, band=function(t,u){return t.map(function(x,i){return [(i===0?"Up to "+x[0]+"cc":(x[0]>9999?"Over "+t[i-1][0]+"cc":t[i-1][0]+1+"–"+x[0]+"cc"))+" "+u,p(x[1])];});};
  var h="<h2>Official rates</h2>";
  h+="<p class='sub'>Own car or van · from "+R.fmtDate(R.amap.from)+"</p>"+rows([["First 10,000 miles",p(R.amap.car.first)],["After 10,000 miles",p(R.amap.car.after)],["Motorcycle",p(R.amap.motorcycle)],["Bicycle",p(R.amap.bicycle)],["Each passenger",p(R.amap.passenger)]]);
  h+="<p class='sub'>Company car fuel · from "+R.fmtDate(A.from)+"</p>"+rows(band(A.petrol,"petrol").concat(band(A.diesel,"diesel"),band(A.lpg,"LPG"),[["Electric, home charging",p(A.electricHome)],["Electric, public charging",p(A.electricPublic)]]));
  var S=R.scale.rows; h+="<p class='sub'>VAT fuel scale charge, cars · from "+R.fmtDate(R.scale.from)+"</p><p class='muted'>Per year, VAT included. For VAT-registered businesses that reclaim all fuel VAT on a car also used privately. Not for vans.</p>"+rows([["CO₂ 120g/km or less","£"+S[0][1]],["CO₂ 150g/km","£"+S[6][1].toLocaleString()],["CO₂ 175g/km","£"+S[11][1].toLocaleString()],["CO₂ 200g/km","£"+S[16][1].toLocaleString()],["CO₂ 225g/km or more","£"+S[21][1].toLocaleString()]]);
  var V=R.ved; h+="<p class='sub'>Vehicle tax, per year · from "+R.fmtDate(V.from)+"</p>"+rows([["Cars from April 2017","£"+V.std2017],["+ list price over £40k (5 years)","£"+V.expensive2017],["Cars 2001–2017 (by CO₂)","£20–£790"],["Before March 2001","£"+V.pre2001.small+" / £"+V.pre2001.large],["Vans from March 2001","£"+V.van]]);
  h+="<p class='muted'>Rates checked "+R.fmtDate(R.checked)+". Company car fuel rates change every 3 months.</p>";
  $("tables").innerHTML=h; calc();
})();
