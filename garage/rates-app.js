(function(){
  var R=window.T3Rates; if(!R) return;
  function $(i){return document.getElementById(i);}
  function gbp(n){return "£"+(+n||0).toLocaleString("en-GB",{minimumFractionDigits:2,maximumFractionDigits:2});}
  function p(n){return Math.round((+n||0)*100)+"p";}
  function garage(){ try{ var g=JSON.parse(localStorage.getItem("gt.garage")||"null"); if(g&&g.cars) return g; }catch(e){} return {i:0,cars:[]}; }
  function car(){ var g=garage(); return g.cars[g.i]||g.cars[0]||null; }
  function save(mut){ var g=garage(), c=g.cars[g.i]||g.cars[0]; if(!c) return; mut(c); try{ localStorage.setItem("gt.garage",JSON.stringify(g)); }catch(e){} }
  var pub=false;
  function body(){ return R.bodyOf(car()); }
  function own(){ var c=car(); return !(c&&c.company); }
  function paint(){
    var c=car(), b=body(), isOwn=own();
    $("ownBtn").textContent=b==="van"?"My own van":b==="motorcycle"?"My own bike":"My own car";
    $("coBtn").textContent=b==="van"?"Company van":b==="motorcycle"?"Company bike":"Company car";
    $("ownBtn").classList.toggle("on",isOwn); $("coBtn").classList.toggle("on",!isOwn);
    [].forEach.call($("bodySeg").children,function(x){x.classList.toggle("on",x.getAttribute("data-b")===b);});
    $("coBox").classList.toggle("hide", isOwn || !R.isEv(c&&c.fuel));
    if(c){
      $("forTitle").textContent="Rates for "+(R.fmtPlate(c.plate)||c.nick||c.name||"this vehicle");
      var bits=[c.nick&&c.nick!==c.plate?c.nick:(c.name||""), c.fuel, c.engine?Number(c.engine).toLocaleString("en-GB")+" cc":"", R.yearOf(c)||""].filter(Boolean);
      $("forMeta").textContent=bits.join(" · ");
    }else{
      $("forTitle").textContent="Rates for this vehicle";
      $("forMeta").textContent="Add a car on Home to fill this in automatically.";
    }
    ticks(c,b,isOwn); claim();
  }
  function tick(st,title,why){ return "<div class='tick "+st+"'><i>"+(st==="ok"?"✓":st==="no"?"×":"?")+"</i><div><b>"+title+"</b><em>"+why+"</em></div></div>"; }
  function ticks(c,b,isOwn){
    var h="", asks=[];
    if(isOwn) h+=tick("ok","Work miles","Tax-free claim at "+R.amapRateText(b)+".");
    else if(b==="car") h+=tick("ok","Work miles","Company car: use the advisory fuel rate, not the 55p approved mileage rate.");
    else h+=tick("miss","Work miles","The 55p approved mileage rate is for your own vehicle. For a company van, keep fuel receipts.");
    if(!isOwn && b==="car"){
      var ev=R.isEv(c&&c.fuel);
      if(ev) h+=tick("ok","Company car fuel", p(R.afrRate(c&&c.fuel,0,pub))+" a mile, electric "+(pub?"public":"home")+" charging (from "+R.fmtDate(R.afr.from)+").");
      else if(!(c&&c.engine)){ h+=tick("miss","Company car fuel","Add engine size for the exact advisory rate."); asks.push("cc"); }
      else { var r=R.afrRate(c.fuel,c.engine,false), k=R.fuelKey(c.fuel)||"petrol";
        h+=tick("ok","Company car fuel", p(r)+" a mile, "+k+(k==="electric"?"":", "+c.engine+" cc")+" (from "+R.fmtDate(R.afr.from)+")."); }
    }else if(!isOwn && b==="van"){
      h+=tick("miss","Company van fuel","Advisory fuel rates are for company cars, not vans. Use receipts or a mileage log.");
    }
    if(b==="van") h+=tick("ok","VAT fuel scale charge","Van: no VAT fuel scale charge. That charge is for cars only.");
    else if(b==="motorcycle") h+=tick("ok","VAT fuel scale charge","Not used for motorcycles.");
    else if(!(c&&c.co2)) { h+=tick("miss","VAT fuel scale charge","Add CO₂ for the yearly charge (cars only, if you reclaim all fuel VAT)."); asks.push("co2"); }
    else h+=tick("ok","VAT fuel scale charge", gbp(R.scaleCharge(c.co2,12))+" a year, VAT included, at "+c.co2+" g/km (from "+R.fmtDate(R.scale.from)+"). Only if you reclaim all fuel VAT on a car also used privately.");
    var ved=window.vedAnnual?vedAnnual(c||{}):null;
    if(ved&&ved.ok) h+=tick("ok","Road tax", ved.label+". "+ved.note);
    else if(!R.yearOf(c)) h+=tick("miss","Road tax","Add the plate or first registration date.");
    else if(/CO₂|CO2/.test(ved&&ved.label||"")){ h+=tick("miss","Road tax","Add CO₂ for exact tax (2001–March 2017 band)."); asks.push("co2"); }
    else if(/Engine/.test(ved&&ved.label||"")){ h+=tick("miss","Road tax","Add engine size for exact tax (pre-2001 band)."); asks.push("cc"); }
    else h+=tick("miss","Road tax",(ved&&ved.note)||"Need a bit more detail.");
    if(c){ var z=R.caz(c); var st=z.ok===true?"ok":z.ok===false?"no":"miss";
      h+=tick(st,z.lab,z.why+(b==="van"?" Vans can also be charged in Class C zones (Bath, Bradford, Sheffield, Tyneside).":"")); }
    $("ticks").innerHTML=h;
    var ah="";
    if(asks.indexOf("co2")>=0) ah+="<label for='askCo2'>CO₂, g/km</label><input id='askCo2' type='number' inputmode='numeric' min='0' max='999' placeholder='e.g. 149' value='"+(c&&c.co2||"")+"'/>";
    if(asks.indexOf("cc")>=0) ah+="<label for='askCc'>Engine size, cc</label><input id='askCc' type='number' inputmode='numeric' min='0' placeholder='e.g. 1968' value='"+(c&&c.engine||"")+"'/>";
    $("ask").className=ah?"ask":""; $("ask").innerHTML=ah;
    if($("askCo2")) $("askCo2").addEventListener("change",function(){ var v=this.value; save(function(x){ x.co2=v===""?null:+v; }); paint(); });
    if($("askCc")) $("askCc").addEventListener("change",function(){ var v=this.value; save(function(x){ x.engine=v===""?null:+v; }); paint(); });
  }
  function claim(){
    var c=car(), b=body(), m=+$("mi").value||0, isOwn=own();
    if(isOwn){ $("out").textContent=gbp(R.amapClaim(m,b)); $("outNote").textContent="Tax-free amount at "+R.amapRateText(b)+". If your employer pays less, you can claim tax relief on the gap."; }
    else if(b==="car"&&R.isEv(c&&c.fuel)){ var r=R.afrRate(c&&c.fuel,0,pub); $("out").textContent=gbp(m*r); $("outNote").textContent="Fuel only, at "+p(r)+" a mile ("+(pub?"public":"home")+" charging, from "+R.fmtDate(R.afr.from)+")."; }
    else if(b==="car"){ var r2=R.afrRate(c&&c.fuel,c&&c.engine); $("out").textContent=gbp(m*r2); $("outNote").textContent="Fuel only, at the advisory rate of "+p(r2)+" a mile (from "+R.fmtDate(R.afr.from)+")."; }
    else { $("out").textContent=gbp(R.amapClaim(m,b)); $("outNote").textContent="Advisory fuel rates are for company cars. The figure above is the approved mileage amount, for reference only."; }
  }
  $("bodySeg").addEventListener("click",function(e){ var b=e.target.closest("button"); if(!b)return; save(function(c){ c.body=b.getAttribute("data-b"); }); paint(); });
  $("mode").addEventListener("click",function(e){ var b=e.target.closest("button"); if(!b)return; save(function(c){ c.company=b.getAttribute("data-m")==="co"; }); paint(); });
  $("chgSeg").addEventListener("click",function(e){ var b=e.target.closest("button"); if(!b)return; pub=b.getAttribute("data-c")==="pub";
    [].forEach.call($("chgSeg").children,function(x){x.classList.toggle("on",x===b);}); claim(); });
  $("mi").addEventListener("input",claim);
  $("useLog").onclick=function(){
    var y=new Date(), start=new Date(y.getFullYear()-(y<new Date(y.getFullYear(),3,6)?1:0),3,6).getTime(), t=0, plate=car()&&String(car().plate||"").toUpperCase().replace(/[^A-Z0-9]/g,"");
    try{ JSON.parse(localStorage.getItem("gt.driveLog")||"[]").forEach(function(x){ if((x.when||0)<start) return; if(plate&&x.plate&&String(x.plate).toUpperCase().replace(/[^A-Z0-9]/g,"")!==plate) return; t+=+x.miles||0; }); }catch(e){}
    $("mi").value=Math.round(t); claim(); $("outNote").textContent+=" Uses journeys recorded since 6 April for this vehicle. Remove private miles.";
  };
  function rows(a){return "<table>"+a.map(function(r){return "<tr><td>"+r[0]+"</td><td>"+r[1]+"</td></tr>";}).join("")+"</table>";}
  var A=R.afr, band=function(t,u){return t.map(function(x,i){return [(i===0?"Up to "+x[0]+"cc":(x[0]>9999?"Over "+t[i-1][0]+"cc":t[i-1][0]+1+"–"+x[0]+"cc"))+" "+u,p(x[1])];});};
  var h="<h2>Official rates</h2>";
  h+="<p class='sub'>Own car or van · from "+R.fmtDate(R.amap.from)+"</p>"+rows([["First 10,000 miles",p(R.amap.car.first)],["After 10,000 miles",p(R.amap.car.after)],["Motorcycle",p(R.amap.motorcycle)],["Bicycle",p(R.amap.bicycle)],["Each passenger",p(R.amap.passenger)]]);
  h+="<p class='sub'>Company car fuel · from "+R.fmtDate(A.from)+"</p>"+rows(band(A.petrol,"petrol").concat(band(A.diesel,"diesel"),band(A.lpg,"LPG"),[["Electric, home charging",p(A.electricHome)],["Electric, public charging",p(A.electricPublic)]]));
  var S=R.scale.rows; h+="<p class='sub'>VAT fuel scale charge, cars · from "+R.fmtDate(R.scale.from)+"</p><p class='muted'>Per year, VAT included. For VAT-registered businesses that reclaim all fuel VAT on a car also used privately. Not for vans.</p>"+rows([["CO₂ 120g/km or less","£"+S[0][1]],["CO₂ 150g/km","£"+S[6][1].toLocaleString()],["CO₂ 175g/km","£"+S[11][1].toLocaleString()],["CO₂ 200g/km","£"+S[16][1].toLocaleString()],["CO₂ 225g/km or more","£"+S[21][1].toLocaleString()]]);
  var V=R.ved; h+="<p class='sub'>Vehicle tax, per year · from "+R.fmtDate(V.from)+"</p>"+rows([["Cars from April 2017","£"+V.std2017],["+ list price over £40k (5 years)","£"+V.expensive2017],["Cars 2001–March 2017 (by CO₂)","£20–£790"],["Before March 2001","£"+V.pre2001.small+" / £"+V.pre2001.large],["Vans from March 2001","£"+V.van]]);
  h+="<p class='muted'>Rates checked "+R.fmtDate(R.checked)+". Company car fuel rates change every 3 months. Not tax advice.</p>";
  $("tables").innerHTML=h;
  paint();
  var c0=car();
  if(c0&&c0.plate&&window.fetchMotVehicle){
    window.fetchMotVehicle(c0.plate).then(function(info){
      if(!info||!info.ok) return;
      var raw=info.raw||{}, fd=String(raw.firstUsedDate||raw.registrationDate||"").slice(0,10);
      var fuel=info.fuel||"";
      save(function(c){
        if(info.year&&!c.year) c.year=info.year;
        if(info.engine&&!c.engine) c.engine=info.engine;
        if(info.make&&!c.make) c.make=info.make;
        if(info.model&&!c.model) c.model=info.model;
        if(fd&&!c.firstUsedDate) c.firstUsedDate=fd;
        if(fuel&&!c.fuel){ var k=R.fuelKey(fuel); c.fuel=k==="electric"?"electric":(/hybrid/i.test(fuel)?"hybrid":k||c.fuel); }
        var co2=raw.co2Emissions||raw.co2; if(co2&&c.co2==null) c.co2=+co2;
        if(!c.body) c.body=R.bodyOf({model:c.model||info.model,name:c.name||info.name,make:c.make||info.make});
      });
      paint();
    });
  }
})();
