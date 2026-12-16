/* Trac3 Maintenance planner shopping (T3Shop): "Best price" slot beside due jobs, tyre / oil / parts sheets, parts search, price watches.
   Prices come from data/shop-example.js (EXAMPLE until the feeds are approved). Tiers from data/shop-brands.js.
   eBay licence: eBay results always sit in their own section and are never ranked together with retailers.
   New keys on this phone: gt.priceWatch.v1 [{id,plate,part,tier,src,qty,size,visc,spec,label,price,freq,added,last,told}],
   gt.priceHist.v1 {watchId:[[time,price]]}, gt.shopPrefs {qty,tier}.
   New fields on the saved car (gt.garage): car.variant {id,label,at}, car.vin, car.oil {visc,spec}. Nothing renamed. */
(function(root){
  "use strict";
  var D=root.T3ShopData||{offers:[],sellers:{},example:true}, B=root.T3Brands||{tier:function(){return "budget"}};
  var PARTS={tyres:"Tyres",oil:"Engine oil",oilfilter:"Oil filter",airfilter:"Air filter",cabin:"Cabin filter",fuelfilter:"Fuel filter",plugs:"Spark plugs",
    fpads:"Front brake pads",fdiscs:"Front brake discs",rpads:"Rear brake pads",wipers:"Wiper blades",bulb:"Headlight bulbs",batt:"Battery",belt:"Timing belt kit",damp:"Shock absorber"};
  var SEARCHABLE=["oilfilter","airfilter","cabin","fuelfilter","plugs","fpads","fdiscs","rpads","wipers","bulb","batt","belt","damp"];
  var JOB={oil:["oil","oilfilter"],service:["oil","oilfilter"],full:["oil","oilfilter","airfilter"],major:["oil","oilfilter","airfilter","plugs"],airfilter:["airfilter"],cabin:["cabin"],
    fuelfilter:["fuelfilter"],plugs:["plugs"],beltwp:["belt"],belt:["belt"],fpads:["fpads","fdiscs"],pads:["fpads"],rpads:["rpads"],rearpads:["rpads"],damp:["damp"],rdamp:["damp"],
    batt:["batt"],bulb:["bulb"],wipers:["wipers"],tyres2:["tyres"],tyres4:["tyres"]};
  var TIERS=[["budget","Budget"],["mid","Mid-range"],["premium","Premium"]], PTIERS=[["used","Used"],["budget","Budget"],["mid","Mid-range"],["premium","High-end"]];
  var VISC=["0W-20","0W-30","5W-20","5W-30","5W-40","10W-40"];
  var FEE="Trac3 may earn a small fee", EX=D.example?"Example prices · ":"";
  var WK="gt.priceWatch.v1", HK="gt.priceHist.v1", PK="gt.shopPrefs";

  function rd(k,d){try{var v=JSON.parse(localStorage.getItem(k)||"null");return v==null?d:v}catch(e){return d}}
  function wr(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}
  function esc(x){return String(x==null?"":x).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}
  function $(i){return document.getElementById(i)}
  function gar(){return rd("gt.garage",null)}
  function ci(g){var i=root.D3Car?D3Car.curIndex():(g&&g.i)||0;return g&&g.cars&&g.cars[i]?i:0}
  function car(){var g=gar();return g&&g.cars&&g.cars.length?g.cars[ci(g)]:{}}
  function saveCar(fn){var g=gar();if(!g||!g.cars||!g.cars.length)return;fn(g.cars[ci(g)]);wr("gt.garage",g)}
  function vrn(c){return String((c||car()).plate||"").toUpperCase().replace(/[^A-Z0-9]/g,"")}
  function gbp(n){return "£"+(Math.round(n*100)/100).toFixed(2)}
  function prefs(){return rd(PK,{})}
  function setPref(k,v){var p=prefs();p[k]=v;wr(PK,p)}

  /* ---------- prices ---------- */
  function rim(size){var m=/R\s?(\d{2})/i.exec(String(size||""));return m?+m[1]:0}
  function each(o,size){ if(o.part!=="tyres") return o.price; var r=rim(size)||16; if(o.rimPrice&&o.rimPrice[r]) return o.rimPrice[r];
    return Math.round(o.price*(1+0.14*(r-16)))-0.01; }   /* example only: real feed gives a price per size */
  /* Total for qty, with multi-buy and voucher code already taken off, plus postage. */
  function total(o,qty,size){
    var t=each(o,size)*qty, deal=[], m=o.multi;
    if(m&&qty>=m.qty){ var off=m.pct?t*m.pct/100:m.off||0; t-=off; deal.push(m.pct?m.pct+"% off "+m.qty+"+":gbp(m.off)+" off "+m.qty+"+"); }
    if(o.code){ var c=o.codePct?t*o.codePct/100:(o.codeOff||0)*(o.part==="tyres"?qty:1); t-=c; }
    var post=+o.post||0; t+=post;
    return {o:o,total:Math.round(t*100)/100,deal:deal.join(" · "),post:post};
  }
  function oilOf(c){ c=c||car(); var o=c.oil||{}; if(o.visc) return {visc:o.visc,spec:o.spec||"",saved:true};
    var y=+(c.ves&&c.ves.year)||+c.year||2012, d=/diesel/i.test((c.ves&&c.ves.fuel)||c.fuel||"");
    return {visc:y<2000?"10W-40":y<2008&&!d?"5W-40":"5W-30",spec:"",saved:false}; }
  /* Offers for a query, cheapest first. q={part,tier,src,qty,size,visc,spec} */
  function find(q){
    var c=car(), oil=q.part==="oil"?{visc:q.visc,spec:q.spec}:null;
    return D.offers.filter(function(o){
      if(o.part!==q.part) return false;
      if(q.src&&o.src!==q.src) return false;
      if(q.tier==="used"){ if(o.cond!=="used") return false; }
      else { if(o.cond==="used") return false; if(q.tier&&B.tier(o.brand)!==q.tier) return false; }
      if(oil){ if(o.visc!==oil.visc) return false; if(oil.spec&&(o.specs||[]).map(function(s){return s.toLowerCase()}).indexOf(oil.spec.toLowerCase())<0) return false; }
      return true;
    }).map(function(o){return total(o,q.qty||1,q.size||c.tyreSize)}).sort(function(a,b){return a.total-b.total});
  }
  function partQty(part,job){return part==="tyres"?(job==="tyres4"?4:2):1}

  /* ---------- slot beside a due job ---------- */
  function slot(jobId){
    var parts=JOB[jobId]; if(!parts) return ""; var part=parts[0], c=car(), best=null, msg="";
    if(part==="tyres"){ if(!String(c.tyreSize||"").trim()) msg="Add your tyre size to see prices"; else best=find({part:"tyres",qty:partQty(part,jobId),src:"retailer"})[0]; }
    else if(part==="oil"){ var ol=oilOf(c); best=find({part:"oil",visc:ol.visc,spec:ol.spec,src:"retailer"})[0]; }
    else if(!c.variant) msg="Confirm your car to see part prices";
    else best=find({part:part,src:"retailer"})[0];
    var open=" data-shop='"+esc(part)+"' data-job='"+esc(jobId)+"' role='button' tabindex='0'";
    if(!best) return "<div class='shopSlot'"+open+"><span class='ssTxt'><small>Best price</small><span class='ssMsg'>"+esc(msg||"No deals found")+"</span></span><span class='ssGo'>›</span></div>";
    var o=best.o, s=D.sellers[o.seller]||{name:o.seller};
    return "<div class='shopSlot'"+open+"><span class='ssTxt'><small>Best price"+(part==="tyres"?" · "+partQty(part,jobId)+" tyres":"")+"</small><b>"+gbp(best.total)+"</b> <span class='ssSel'>"+esc(s.name)+"</span>"+
      (o.code?"<span class='ssCode'>"+esc(o.code)+" <button type='button' class='ssCopy' data-copy='"+esc(o.code)+"'>Copy</button></span>":"")+"</span>"+
      "<a class='ssBuy' href='"+esc(o.url)+"' target='_blank' rel='noopener'>Buy</a></div><p class='ssFee'>"+EX+FEE+"</p>";
  }

  /* ---------- result row with Buy + Watch ---------- */
  function rowHtml(r,q,label){
    var o=r.o, s=D.sellers[o.seller]||{name:o.seller}, w=JSON.stringify({part:q.part,tier:q.tier||"",src:o.src,qty:q.qty||1,size:q.size||"",visc:q.visc||"",spec:q.spec||"",label:label,price:r.total});
    var sub=[esc(s.name)]; if(r.deal) sub.push(esc(r.deal)); sub.push(r.post?"inc "+gbp(r.post)+" postage":(o.part==="tyres"?"fitted":"free postage"));
    return "<div class='shRow'><div class='shTxt'><b>"+esc(o.title)+"</b><small>"+sub.join(" · ")+"</small>"+
      (o.code?"<span class='ssCode'>"+esc(o.code)+" <button type='button' class='ssCopy' data-copy='"+esc(o.code)+"'>Copy</button></span>":"")+
      "<button type='button' class='shWatch' data-watch='"+esc(w)+"'>"+(watching(JSON.parse(w))?"Watching ✓":"Watch price")+"</button></div>"+
      "<div class='shR'><span class='shPrice'>"+gbp(r.total)+"</span><a class='ssBuy' href='"+esc(o.url)+"' target='_blank' rel='noopener'>Buy</a></div></div>";
  }
  function chips(name,list,cur){return "<div class='optChips' role='radiogroup'>"+list.map(function(t){return "<button type='button' role='radio' data-"+name+"='"+t[0]+"' aria-checked='"+(String(t[0])===String(cur))+"'>"+t[1]+"</button>"}).join("")+"</div>"}
  function fee(extra){return "<p class='shNote'>"+(extra?extra+" ":"")+EX+FEE+".</p>"}

  /* ---------- sheet ---------- */
  var cur={};
  function sheet(){
    var s=$("shopSheet"); if(s) return s;
    s=document.createElement("div"); s.className="sheet"; s.id="shopSheet"; s.setAttribute("role","dialog"); s.setAttribute("aria-modal","true");
    s.innerHTML="<div class='panel shopPanel'><h2 id='shopTitle'></h2><div id='shopBody'></div><button type='button' class='btn' id='shopClose' data-close>Back</button></div>";
    document.body.appendChild(s); $("shopClose").onclick=close; s.addEventListener("click",function(e){if(e.target===s)close()});
    return s;
  }
  function open(part,job){ cur={part:part,job:job}; var s=sheet(); paint(); s.classList.add("on"); s.scrollTop=0; }
  function close(){ var s=$("shopSheet"); if(s) s.classList.remove("on"); if(root.D3Cost) D3Cost.redraw(); drawWatches(); }
  function paint(){
    var p=cur.part, b=$("shopBody"); $("shopTitle").textContent=PARTS[p]||"Parts";
    if(p==="tyres") b.innerHTML=tyreHtml(); else if(p==="oil") b.innerHTML=oilHtml(); else { b.innerHTML="<div id='shopParts'></div>"; parts($("shopParts"),p,true); }
  }
  function also(){ var l=(JOB[cur.job]||[]).filter(function(x){return x!==cur.part}); return l.length?"<p class='shAlso'>Also for this job: "+l.map(function(x){return "<button type='button' class='shLink' data-shop='"+x+"' data-job='"+esc(cur.job)+"'>"+PARTS[x]+" ›</button>"}).join(" ")+"</p>":""; }
  function tierBlocks(list,q,label){
    return TIERS.map(function(t){ var qq=Object.assign({},q,{tier:t[0]}), r=find(qq)[0];
      return "<div class='shTier'><p class='shH'>"+t[1]+"</p>"+(r?rowHtml(r,qq,label+" · "+t[1]):"<p class='muted shNone'>No "+t[1].toLowerCase()+" deals found.</p>")+"</div>"; }).join("");
  }
  function tyreHtml(){
    var c=car(), size=String(c.tyreSize||"").trim(), qty=cur.qty||prefs().tyreQty||partQty("tyres",cur.job);
    var h="<div class='shSize'><label for='shTyre'>Tyre size</label><input id='shTyre' type='text' maxlength='20' autocapitalize='characters' placeholder='e.g. 225/45 R17' value='"+esc(size)+"'/><button type='button' class='shSave' id='shTyreSave'>Save</button></div>";
    if(!size) return h+"<p class='muted shNone'>It's on the side of your tyre, like 225/45 R17.</p>";
    h+="<span class='optLab'>Number of tyres</span>"+chips("qty",[[1,"1"],[2,"2"],[4,"4"]],qty);
    return h+tierBlocks(null,{part:"tyres",src:"retailer",qty:+qty,size:size},size+" × "+qty)+fee("Fitted prices, codes and multi-buys included.");
  }
  function oilHtml(){
    var ol=oilOf(), vis=VISC.indexOf(ol.visc)<0?VISC.concat([ol.visc]):VISC;
    var h="<div class='shOil'><label>Oil<select id='shVisc'>"+vis.map(function(v){return "<option"+(v===ol.visc?" selected":"")+">"+v+"</option>"}).join("")+"</select></label>"+
      "<label>Spec<input id='shSpec' type='text' list='shSpecs' placeholder='e.g. VW 504.00' value='"+esc(ol.spec)+"'/></label><button type='button' class='shSave' id='shOilSave'>Save</button></div>"+
      "<datalist id='shSpecs'>"+["VW 504.00","VW 507.00","VW 502.00","VW 505.00","ACEA C3","ACEA C2","ACEA A3/B4","ACEA A5/B5","BMW LL-04","MB 229.51","MB 229.5","Ford WSS-M2C913-D","Ford WSS-M2C948-B","PSA B71 2312"].map(function(s){return "<option value='"+s+"'>"}).join("")+"</datalist>";
    if(!ol.saved) h+="<p class='shHint'>Suggested. Check your handbook and save yours.</p>";
    return h+tierBlocks(null,{part:"oil",src:"retailer",qty:1,visc:ol.visc,spec:ol.spec},ol.visc+(ol.spec?" "+ol.spec:"")+" 5L")+also()+fee("5 litre packs, codes included.");
  }

  /* ---------- parts search (page card and sheet) ---------- */
  function parts(box,part,inSheet){
    if(!box) return; var c=car(); box.setAttribute("data-parts","1"); if(part) box.setAttribute("data-part",part);
    if(!c.plate&&!c.name&&!c.make){ box.innerHTML="<p class='muted shNone'>Add a car first.</p>"; return; }
    if(!c.variant||box.getAttribute("data-change")==="1"){
      var vs=(D.variants?D.variants(c):[]);
      box.innerHTML="<p class='shH'>Confirm your car</p><p class='shHint'>Tap yours once. It's saved for next time.</p>"+
        vs.map(function(v){return "<button type='button' class='sug' data-variant='"+esc(JSON.stringify(v))+"'>"+esc(v.label)+"</button>"}).join("")+
        "<button type='button' class='sug' data-variant='"+esc(JSON.stringify({id:"other",label:"Not listed"}))+"'>Not listed</button>"+
        "<label class='shVin'>VIN (optional)<input type='text' data-vin maxlength='17' autocapitalize='characters' placeholder='17 characters, logbook section E' value='"+esc(c.vin||"")+"'/></label>"+(D.example?"<p class='shNote'>Example list.</p>":"");
      return;
    }
    var p=box.getAttribute("data-part")||prefs().part||"oilfilter", t=box.getAttribute("data-tier")||prefs().tier||"mid";
    if(SEARCHABLE.indexOf(p)<0) p="oilfilter";
    var h="<p class='shCar'>"+esc(c.variant.id==="other"?"Variant not listed":c.variant.label)+" <button type='button' class='shLink' data-chvar='1'>Change</button></p>"+
      "<select class='shPart' data-pick-part aria-label='Part'>"+SEARCHABLE.map(function(k){return "<option value='"+k+"'"+(k===p?" selected":"")+">"+PARTS[k]+"</option>"}).join("")+"</select>"+
      chips("tier",PTIERS,t)+"<button type='button' class='btn shGo' data-search='1'>Search</button><div class='shRes'></div>";
    box.innerHTML=h; box.setAttribute("data-part",p); box.setAttribute("data-tier",t);
    if(inSheet||box.getAttribute("data-shown")==="1") results(box);
  }
  function results(box){
    var p=box.getAttribute("data-part"), t=box.getAttribute("data-tier"), out=box.querySelector(".shRes"); if(!out) return; box.setAttribute("data-shown","1");
    var name=PARTS[p]+" · "+PTIERS.filter(function(x){return x[0]===t})[0][1];
    var eb=find({part:p,tier:t,src:"ebay"}).slice(0,3), rt=find({part:p,tier:t,src:"retailer"}), top=rt.slice(0,3);
    var have={}; rt.forEach(function(r){have[r.o.seller]=1});
    var miss=["ecp","gsf","autodoc"].filter(function(s){return !have[s]});
    var h="<p class='shSec'>eBay</p>"+(eb.length?eb.map(function(r){return rowHtml(r,{part:p,tier:t},name)}).join(""):"<p class='muted shNone'>No "+(t==="used"?"used":"matching")+" listings found.</p>")+
      "<p class='shSec'>Retailers</p>"+(top.length?top.map(function(r){return rowHtml(r,{part:p,tier:t},name)}).join(""):"<p class='muted shNone'>"+(t==="used"?"Retailers sell new parts only.":"No matching parts found.")+"</p>")+
      miss.map(function(s){var S=D.sellers[s];return "<a class='shCheck' href='"+esc(S.plateUrl||S.searchUrl)+"' target='_blank' rel='noopener'>Check on "+esc(S.name)+" ›</a>"}).join("")+
      fee("Check fitment before buying. Totals include postage and codes.");
    out.innerHTML=h;
  }

  /* ---------- price watches ---------- */
  function wkey(w){return [w.part,w.tier,w.src,w.qty,w.size,w.visc,w.spec].join("|")}
  function watches(){return rd(WK,[])}
  function watching(w){var k=wkey(w),r=vrn();return watches().some(function(x){return x.plate===r&&wkey(x)===k})}
  function addWatch(w,freq){var l=watches();w.id="w"+Date.now();w.plate=vrn();w.freq=freq;w.added=Date.now();w.last=Date.now();l.push(w);wr(WK,l)}
  function priceNow(w){var r=find({part:w.part,tier:w.tier,src:w.src,qty:w.qty,size:w.size,visc:w.visc,spec:w.spec})[0];return r?r.total:null}
  var FREQ={weekly:"Weekly",monthly:"Monthly",drop:"Any drop"};
  function drawWatches(){
    var acc=$("watchAcc"), box=$("watchList"); if(!acc||!box) return; var r=vrn(), l=watches().filter(function(w){return w.plate===r});
    acc.hidden=!l.length; var h=$("watchHead"); if(h) h.textContent="Price watches · "+l.length;
    var hist=rd(HK,{});
    box.innerHTML=l.map(function(w){ var n=priceNow(w), hs=hist[w.id]||[], best="";
      if(hs.length>=8){ var lo=hs.reduce(function(a,b){return b[1]<a[1]?b:a}); best="<br><span class='shHint'>Lowest seen "+gbp(lo[1])+" on "+new Date(lo[0]).toLocaleDateString("en-GB",{day:"numeric",month:"short"})+"</span>"; }
      return "<div class='pRow'><div class='pTop'><b>"+esc(w.label)+"</b><span class='pMoney'>"+(n==null?"–":gbp(n))+"</span><button type='button' class='pX' data-unwatch='"+esc(w.id)+"' aria-label='Stop watching'>✕</button></div>"+
        "<p class='pEst muted'>"+FREQ[w.freq]+" · "+(w.src==="ebay"?"eBay":"Retailers")+best+"</p></div>"; }).join("")+(l.length?fee(""):"");
  }
  /* Runs when the planner opens. Real feed only: example prices never change, so nothing is sent. Same phone notification as Tax and MOT watch. */
  function checkWatches(){
    if(D.example) return; var l=watches(), hist=rd(HK,{}), now=Date.now(), out=[];
    l.forEach(function(w){ var n=priceNow(w); if(n==null) return; var hs=hist[w.id]=(hist[w.id]||[]); if(!hs.length||now-hs[hs.length-1][0]>864e5){ hs.push([now,n]); if(hs.length>90) hs.shift(); }
      var gap={weekly:7,monthly:30}[w.freq];
      if(w.freq==="drop"? n<w.price : now-(w.told||w.added)>gap*864e5){ out.push({title:w.label,body:(n<w.price?"Down to ":"Now ")+gbp(n)+" (was "+gbp(w.price)+")"}); w.told=now; if(n<w.price) w.price=n; } });
    wr(HK,hist); wr(WK,l); if(out.length) notify(out);
  }
  function notify(list){ try{ var C=root.Capacitor, LN=C&&C.Plugins&&C.Plugins.LocalNotifications; if(!(C&&C.isNativePlatform&&C.isNativePlatform()&&LN)) return;
    LN.checkPermissions().then(function(p){ if(p.display!=="granted") return; return LN.schedule({notifications:list.map(function(a,i){return {id:Math.floor(Math.random()*1e9)+i,title:a.title,body:a.body,channelId:"reminders",smallIcon:"ic_stat_driv3",iconColor:"#c9a227",extra:{priceWatch:1}}})}); }).catch(function(){}); }catch(e){} }

  /* ---------- events ---------- */
  function copy(t,btn){ function done(){ if(btn){ btn.textContent="Copied"; setTimeout(function(){btn.textContent="Copy"},1500); } }
    try{ var CB=root.Capacitor&&Capacitor.Plugins&&Capacitor.Plugins.Clipboard; if(CB){ CB.write({string:t}).then(done,function(){}); return; } }catch(e){}
    if(navigator.clipboard&&navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(done,function(){ fallback(); });
    else fallback();
    function fallback(){ var a=document.createElement("textarea"); a.value=t; document.body.appendChild(a); a.select(); try{document.execCommand("copy")}catch(e){} a.remove(); done(); } }
  function boxOf(el){return el.closest&&el.closest("[data-parts]")}
  document.addEventListener("click",function(e){
    var t=e.target, b;
    if((b=t.closest("[data-copy]"))){ e.preventDefault(); e.stopPropagation(); copy(b.getAttribute("data-copy"),b); return; }
    if(t.closest(".ssBuy,.shCheck")) return;
    if((b=t.closest("[data-unwatch]"))){ var id=b.getAttribute("data-unwatch"); wr(WK,watches().filter(function(w){return w.id!==id})); drawWatches(); return; }
    if((b=t.closest("[data-freq]"))){ addWatch(JSON.parse(b.parentNode.getAttribute("data-w")),b.getAttribute("data-freq")); b.parentNode.outerHTML="<span class='shWatch on'>Watching ✓</span>"; drawWatches(); return; }
    if((b=t.closest("[data-watch]"))){ var w=JSON.parse(b.getAttribute("data-watch")); if(watching(w)) return;
      b.outerHTML="<span class='shFreq' data-w='"+esc(b.getAttribute("data-watch"))+"'>"+Object.keys(FREQ).map(function(k){return "<button type='button' data-freq='"+k+"'>"+FREQ[k]+"</button>"}).join("")+"</span>"; return; }
    if((b=t.closest("[data-shop]"))){ e.preventDefault(); open(b.getAttribute("data-shop"),b.getAttribute("data-job")); return; }
    if((b=t.closest("[data-qty]"))){ cur.qty=+b.getAttribute("data-qty"); setPref("tyreQty",cur.qty); paint(); return; }
    if(t.id==="shTyreSave"){ var v=String($("shTyre").value||"").toUpperCase().replace(/\s+/g," ").trim(); var m=/^(\d{3})\s*\/\s*(\d{2})\s*Z?R?\s*(\d{2})/.exec(v.replace(/ /g,"")); if(m) v=m[1]+"/"+m[2]+" R"+m[3];
      saveCar(function(c){c.tyreSize=v}); paint(); return; }
    if(t.id==="shOilSave"){ saveCar(function(c){c.oil={visc:$("shVisc").value,spec:String($("shSpec").value||"").trim()}}); paint(); return; }
    var bx=boxOf(t); if(!bx) return;
    if((b=t.closest("[data-variant]"))){ var vv=JSON.parse(b.getAttribute("data-variant")), vin=bx.querySelector("[data-vin]"), vn=vin?String(vin.value||"").toUpperCase().replace(/[^A-Z0-9]/g,""):"";
      saveCar(function(c){c.variant={id:vv.id,label:vv.label,at:new Date().toISOString().slice(0,10)}; if(vn.length===17) c.vin=vn;}); bx.removeAttribute("data-change"); parts(bx,null,bx.id==="shopParts"); return; }
    if(t.closest("[data-chvar]")){ bx.setAttribute("data-change","1"); parts(bx); return; }
    if((b=t.closest("[data-tier]"))&&b.tagName==="BUTTON"){ bx.setAttribute("data-tier",b.getAttribute("data-tier")); setPref("tier",b.getAttribute("data-tier"));
      [].forEach.call(bx.querySelectorAll("[data-tier] , button[data-tier]"),function(x){if(x.tagName==="BUTTON")x.setAttribute("aria-checked",String(x===b))}); if(bx.getAttribute("data-shown")==="1") results(bx); return; }
    if(t.closest("[data-search]")){ results(bx); return; }
  });
  document.addEventListener("change",function(e){ var t=e.target, bx=boxOf(t);
    if(bx&&t.hasAttribute("data-pick-part")){ bx.setAttribute("data-part",t.value); setPref("part",t.value); if(bx.getAttribute("data-shown")==="1") results(bx); }
    if(t.id==="shVisc"){ saveCar(function(c){c.oil={visc:t.value,spec:String($("shSpec").value||"").trim()}}); paint(); } });
  document.addEventListener("keydown",function(e){ var b=e.target.closest&&e.target.closest(".shopSlot"); if(b&&(e.key==="Enter"||e.key===" ")&&e.target===b){ e.preventDefault(); open(b.getAttribute("data-shop"),b.getAttribute("data-job")); } });

  function wire(){
    var pt=$("partsToggle"); if(pt) pt.onclick=function(){ var a=pt.parentNode; a.classList.toggle("open"); if(a.classList.contains("open")) parts($("partsBox")); };
    var wt=$("watchToggle"); if(wt) wt.onclick=function(){ wt.parentNode.classList.toggle("open"); };
    checkWatches(); drawWatches();
  }
  root.T3Shop={slot:slot,find:find,total:total,open:open,parts:parts,drawWatches:drawWatches,checkWatches:checkWatches,JOB:JOB,PARTS:PARTS};
  if(document.readyState==="loading") document.addEventListener("DOMContentLoaded",wire); else wire();
})(window);
