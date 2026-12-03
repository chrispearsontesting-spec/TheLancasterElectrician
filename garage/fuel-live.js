/* Driv3 live fuel price for journeys, route costs and car costs.
   UK daily averages from the Fuel Finder API via the MOT proxy (/fuel-avg),
   cached on this phone once a day. Official priced grades: Unleaded (E10),
   Super unleaded (E5), Diesel (B7) and Premium diesel (SDV). B10 and HVO are
   included only when the average is present. LPG is not a priced Fuel Finder
   grade (amenity flag only). Fallback: prices.json, then the last saved value.
   Electric still uses prices.json (Ofgem cap / off-peak). No API secrets in the app. */
(function(root){
  var BASE=function(){ return root.DRIV3_PUBLIC_BASE||""; };
  var PROXY=function(){ return root.MOT_PROXY||"https://dipstick-mot.chris-pearson-testing.workers.dev"; };
  var DAY=24*3600*1000, AVG_KEY="gt.fuelAvg", GRADE_KEY="gt.fuelPref";
  var TYPES=[
    {id:"e10",label:"Unleaded (E10)",family:"petrol",avg:"e10_ppl",compat:"petrol_ppl",aliases:["petrol","unleaded"]},
    {id:"e5",label:"Super unleaded (E5)",family:"petrol",avg:"e5_ppl",aliases:["super","premium"]},
    {id:"b7",label:"Diesel",family:"diesel",avg:"b7_ppl",compat:"diesel_ppl",aliases:["diesel"]},
    {id:"sdv",label:"Premium diesel",family:"diesel",avg:"sdv_ppl",aliases:["premium-diesel","premium_diesel"]},
    {id:"b10",label:"B10 diesel",family:"diesel",avg:"b10_ppl",optional:true},
    {id:"hvo",label:"HVO",family:"diesel",avg:"hvo_ppl",optional:true}
  ];
  var BY_ID={};
  TYPES.forEach(function(t){
    BY_ID[t.id]=t;
    (t.aliases||[]).forEach(function(a){ BY_ID[a]=t; });
  });
  var LABEL={};
  TYPES.forEach(function(t){ LABEL[t.id]=t.label; LABEL[t.family]=t.family==="diesel"?"Diesel":"Petrol"; });
  LABEL.hybrid="Hybrid (petrol)";
  LABEL.electric="Electric";
  LABEL.petrol="Unleaded (E10)";
  LABEL.diesel="Diesel";

  function car(){ try{ var s=JSON.parse(localStorage.getItem("gt.garage")||"null"); return s&&s.cars&&(s.cars[s.i]||s.cars[0])||{}; }catch(e){ return {}; } }
  function typeOf(id){ return BY_ID[String(id||"").toLowerCase()]||null; }
  function normalizeGrade(raw){
    var t=typeOf(raw);
    return t?t.id:"";
  }
  function fuelOf(c){
    c=c||car();
    var f=String(c.fuel||c.fuelType||"").toLowerCase();
    var hay=f+" "+String(c.engine||"")+" "+String(c.name||"")+" "+String(c.nick||"");
    hay=hay.toLowerCase();
    if(/electric|\bev\b|bev/.test(f)&&!/hybrid/.test(f)) return {fuel:"electric",grade:"",known:true};
    if(/hybrid|phev/.test(f)) return {fuel:"petrol",grade:"e10",known:true,hybrid:true};
    if(/diesel|heavy oil/.test(f)) return {fuel:"diesel",grade:"b7",known:true};
    if(/petrol|unleaded/.test(f)) return {fuel:"petrol",grade:"e10",known:true};
    if(/hybrid|phev/.test(hay)) return {fuel:"petrol",grade:"e10",known:false,hybrid:true};
    if(/electric|\bev\b/.test(hay)) return {fuel:"electric",grade:"",known:false};
    if(/diesel|tdi|cdti|hdi|dci|crdi|\bd\d|\bd\b|tdci|bluehdi|multijet/.test(hay)) return {fuel:"diesel",grade:"b7",known:false};
    return {fuel:"petrol",grade:"e10",known:false};
  }
  function readPref(){
    try{
      var raw=localStorage.getItem(GRADE_KEY);
      if(!raw) return "";
      if(raw.charAt(0)==="{"){
        var o=JSON.parse(raw);
        return normalizeGrade(o.grade||o.fuel||"");
      }
      return normalizeGrade(raw);
    }catch(e){ return ""; }
  }
  function savePref(id){
    var t=typeOf(id);
    try{ if(t) localStorage.setItem(GRADE_KEY,t.id); }catch(e){}
    return t?t.id:"";
  }
  function preferred(){
    var pref=readPref();
    if(pref) return pref;
    var fo=fuelOf();
    if(fo.fuel==="electric") return "electric";
    return fo.grade||(fo.fuel==="diesel"?"b7":"e10");
  }
  function getJson(url){ return fetch(url,{cache:"no-store"}).then(function(r){ if(!r.ok) throw new Error(r.status); return r.json(); }); }
  function pricesFile(){
    function get(base){ return getJson(base+"prices.json?t="+Date.now()); }
    return get(BASE()).catch(function(){ if(BASE()) return get(""); throw new Error("no price"); });
  }
  function hasAvg(o){
    if(!o) return false;
    return !!(+o.e10_ppl||+o.petrol_ppl||+o.b7_ppl||+o.diesel_ppl||+o.e5_ppl||+o.sdv_ppl||+o.b10_ppl||+o.hvo_ppl);
  }
  function cachedAvg(){
    try{
      var o=JSON.parse(localStorage.getItem(AVG_KEY)||"null");
      if(o&&hasAvg(o)&&o.at&&(Date.now()-o.at)<DAY) return o;
    }catch(e){}
    return null;
  }
  function fetchAvg(){
    var hit=cachedAvg(); if(hit) return Promise.resolve(hit);
    return getJson(PROXY().replace(/\/+$/,"")+"/fuel-avg").then(function(p){
      if(!hasAvg(p)) throw new Error("empty");
      p.at=Date.now();
      try{ localStorage.setItem(AVG_KEY,JSON.stringify(p)); }catch(e){}
      return p;
    });
  }
  function priceFrom(p, grade){
    var t=typeOf(grade)||typeOf("e10");
    var n=p&&t?(+p[t.avg]||(t.compat?+p[t.compat]:0)):0;
    return n||0;
  }
  function availableTypes(p){
    return TYPES.filter(function(t){
      var n=priceFrom(p,t.id);
      if(t.optional) return n>0;
      return true;
    });
  }
  function live(c, grade){
    var fo=fuelOf(c);
    var g=normalizeGrade(grade||readPref()||fo.grade);
    if(fo.fuel==="electric"&&!g){
      return pricesFile().then(function(p){
        var out={fuel:"electric",grade:"",label:LABEL.electric,known:fo.known,electric:true,price:+p.electric_pkwh,unit:"p/kWh",date:p.date||"",checked:Date.now()};
        try{ localStorage.setItem("gt.livePrice",JSON.stringify(out)); }catch(e){}
        return out;
      }).catch(fallback);
    }
    return fetchAvg().then(function(p){
      var price=priceFrom(p,g||(fo.fuel==="diesel"?"b7":"e10"));
      var t=typeOf(g)||(fo.fuel==="diesel"?BY_ID.b7:BY_ID.e10);
      var out={fuel:t.family,grade:t.id,label:t.label,known:fo.known,electric:false,price:price,unit:"p/L",date:p.date||p.asOf||"",asOf:p.asOf||p.date||"",source:p.source||"UK Fuel Finder",avg:p,checked:Date.now()};
      try{ localStorage.setItem("gt.livePrice",JSON.stringify(out)); }catch(e){}
      return out;
    }).catch(function(){
      return pricesFile().then(function(p){
        var t=typeOf(g)||(fo.fuel==="diesel"?BY_ID.b7:BY_ID.e10);
        var price=priceFrom(p,t.id);
        var out={fuel:t.family,grade:t.id,label:t.label,known:fo.known,electric:false,price:price,unit:"p/L",date:p.date||"",asOf:p.date||"",source:p.source||"prices.json",fallback:true,avg:p,checked:Date.now()};
        try{ localStorage.setItem("gt.livePrice",JSON.stringify(out)); }catch(e){}
        return out;
      }).catch(fallback);
    });
    function fallback(){
      var last=null; try{ last=JSON.parse(localStorage.getItem("gt.livePrice")||"null"); }catch(e){}
      if(last&&(last.grade===g||last.fuel===fo.fuel)){ last.stale=true; return last; }
      return null;
    }
  }
  function nativeRate(eff,price,electric){ return electric?{mpg:(+eff||3.5)*4.54609,ppl:+price}:{mpg:+eff||38,ppl:+price}; }
  root.D3Fuel={
    fuelOf:fuelOf,live:live,nativeRate:nativeRate,LABEL:LABEL,TYPES:TYPES,
    preferred:preferred,savePref:savePref,normalizeGrade:normalizeGrade,
    priceFrom:priceFrom,availableTypes:availableTypes,fetchAvg:fetchAvg,typeOf:typeOf
  };
})(this);
