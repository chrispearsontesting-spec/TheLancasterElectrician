/* Driv3 live fuel price for journeys, route costs and car costs.
   Petrol (E10) and diesel (B7): UK daily average from the Fuel Finder API via the MOT proxy
   (/fuel-avg), cached on this phone once a day. Fallback: prices.json, then the last saved value.
   Electric still uses prices.json (Ofgem cap / off-peak). No API secrets in the app. */
(function(root){
  var BASE=function(){ return root.DRIV3_PUBLIC_BASE||""; };
  var PROXY=function(){ return root.MOT_PROXY||"https://dipstick-mot.chris-pearson-testing.workers.dev"; };
  var DAY=24*3600*1000, AVG_KEY="gt.fuelAvg";
  function car(){ try{ var s=JSON.parse(localStorage.getItem("gt.garage")||"null"); return s&&s.cars&&(s.cars[s.i]||s.cars[0])||{}; }catch(e){ return {}; } }
  function fuelOf(c){
    c=c||car();
    var f=String(c.fuel||c.fuelType||"").toLowerCase();
    var hay=f+" "+String(c.engine||"")+" "+String(c.name||"")+" "+String(c.nick||"");
    hay=hay.toLowerCase();
    if(/electric|\bev\b|bev/.test(f)&&!/hybrid/.test(f)) return {fuel:"electric",known:true};
    if(/hybrid|phev/.test(f)) return {fuel:"hybrid",known:true};
    if(/diesel|heavy oil/.test(f)) return {fuel:"diesel",known:true};
    if(/petrol/.test(f)) return {fuel:"petrol",known:true};
    if(/hybrid|phev/.test(hay)) return {fuel:"hybrid",known:false};
    if(/electric|\bev\b/.test(hay)) return {fuel:"electric",known:false};
    if(/diesel|tdi|cdti|hdi|dci|crdi|\bd\d|\bd\b|tdci|bluehdi|multijet/.test(hay)) return {fuel:"diesel",known:false};
    return {fuel:"petrol",known:false};
  }
  var LABEL={diesel:"Diesel",petrol:"Petrol",hybrid:"Hybrid (petrol)",electric:"Electric"};
  function getJson(url){ return fetch(url,{cache:"no-store"}).then(function(r){ if(!r.ok) throw new Error(r.status); return r.json(); }); }
  function pricesFile(){
    function get(base){ return getJson(base+"prices.json?t="+Date.now()); }
    return get(BASE()).catch(function(){ if(BASE()) return get(""); throw new Error("no price"); });
  }
  function cachedAvg(){
    try{
      var o=JSON.parse(localStorage.getItem(AVG_KEY)||"null");
      if(o&&o.petrol_ppl&&o.diesel_ppl&&o.at&&(Date.now()-o.at)<DAY) return o;
    }catch(e){}
    return null;
  }
  function fetchAvg(){
    var hit=cachedAvg(); if(hit) return Promise.resolve(hit);
    return getJson(PROXY().replace(/\/+$/,"")+"/fuel-avg").then(function(p){
      if(!(+p.petrol_ppl) && !(+p.diesel_ppl)) throw new Error("empty");
      p.at=Date.now();
      try{ localStorage.setItem(AVG_KEY,JSON.stringify(p)); }catch(e){}
      return p;
    });
  }
  function live(c){
    var fo=fuelOf(c);
    if(fo.fuel==="electric"){
      return pricesFile().then(function(p){
        var out={fuel:fo.fuel,label:LABEL[fo.fuel],known:fo.known,electric:true,price:+p.electric_pkwh,unit:"p/kWh",date:p.date||"",checked:Date.now()};
        try{ localStorage.setItem("gt.livePrice",JSON.stringify(out)); }catch(e){}
        return out;
      }).catch(fallback);
    }
    return fetchAvg().then(function(p){
      var price=fo.fuel==="diesel"?+p.diesel_ppl:+p.petrol_ppl;
      var out={fuel:fo.fuel,label:LABEL[fo.fuel],known:fo.known,electric:false,price:price,unit:"p/L",date:p.date||p.asOf||"",asOf:p.asOf||p.date||"",source:p.source||"UK Fuel Finder",checked:Date.now()};
      try{ localStorage.setItem("gt.livePrice",JSON.stringify(out)); }catch(e){}
      return out;
    }).catch(function(){
      return pricesFile().then(function(p){
        var price=fo.fuel==="diesel"?+p.diesel_ppl:+p.petrol_ppl;
        var out={fuel:fo.fuel,label:LABEL[fo.fuel],known:fo.known,electric:false,price:price,unit:"p/L",date:p.date||"",asOf:p.date||"",source:p.source||"prices.json",fallback:true,checked:Date.now()};
        try{ localStorage.setItem("gt.livePrice",JSON.stringify(out)); }catch(e){}
        return out;
      }).catch(fallback);
    });
    function fallback(){
      var last=null; try{ last=JSON.parse(localStorage.getItem("gt.livePrice")||"null"); }catch(e){}
      if(last&&last.fuel===fo.fuel){ last.stale=true; return last; }
      return null;
    }
  }
  function nativeRate(eff,price,electric){ return electric?{mpg:(+eff||3.5)*4.54609,ppl:+price}:{mpg:+eff||38,ppl:+price}; }
  root.D3Fuel={fuelOf:fuelOf,live:live,nativeRate:nativeRate,LABEL:LABEL};
})(this);
