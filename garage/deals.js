/* Trac3 Deals & Parts page: Tyres | Oil & Parts, smart search, weekly best, today's best per category, matching list.
   Data: data/deals-feed.js (test feed, indicative prices). Links: data/affiliate-config.js buildReferralUrl(). */
(function(){
  "use strict";
  var F=window.T3DealsFeed||{tyres:{deals:[]},parts:{deals:[]}}, A=window.T3Affiliate;
  var TYRE_CATS=[["all","All"],["budget","Budget"],["midrange","Mid-range"],["highend","High-end"],["offroad","Off-road"]];
  var PART_CATS=[["all","All"],["oil","Oil"],["filters","Filters"],["brakes","Brakes"],["wipers","Wipers"],["batteries","Batteries"],["bulbs","Bulbs"]];
  var CAT_NAME={budget:"Budget",midrange:"Mid-range",highend:"High-end",offroad:"Off-road",oil:"Oil",filters:"Filters",brakes:"Brakes",wipers:"Wipers",batteries:"Batteries",bulbs:"Bulbs"};
  var TYRE_CHIPS=["205/55 R16","225/45 R17","225/40 R18","235/60 R18","245/65 R17"];
  var PART_CHIPS=["5W-30","5W-40","Oil filter","Wipers","Battery"];
  var st={tab:"tyres",cat:"all",q:"",sort:"value",typed:false,wide:false};

  function $(i){return document.getElementById(i)}
  function esc(x){return String(x==null?"":x).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}
  function gbp(n){return "£"+(Math.round(n*100)/100).toFixed(2)}
  function rd(k){try{return JSON.parse(localStorage.getItem(k)||"null")}catch(e){return null}}
  function car(){ var g=rd("gt.garage"); if(!g||!g.cars||!g.cars.length) return {}; var i=window.D3Car?D3Car.curIndex():(g.i||0); return g.cars[i]||g.cars[0]||{}; }
  function norm(s){ return String(s||"").toLowerCase().replace(/[^a-z0-9]/g,""); }
  function sizeOf(s){ var m=/(\d{3})\s*\/?\s*(\d{2,3})\s*(?:z?r)?\s*(\d{2})\b/i.exec(String(s||"")); return m? m[1]+"/"+m[2]+" R"+m[3] : ""; }
  function save(n){ return Math.max(0,(n.typical||n.price)-n.price); }
  function value(n){ var t=n.typical||n.price; return t? save(n)/t : 0; }
  function prov(d){ return A? A.providerName(d.provider) : d.provider; }
  function href(d){ return A? A.buildReferralUrl(d.provider, d.url) : d.url; }
  function byId(list,id){ for(var i=0;i<list.length;i++) if(list[i].id===id) return list[i]; return null; }

  var C=car();
  /* Saved specs ONLY when explicitly saved on the active car (car.tyreSize, car.oil.visc). Never guessed from make/model. */
  var SAVED={ tyres: sizeOf(C.tyreSize), parts: String((C.oil&&C.oil.visc)||"").trim().toUpperCase() };
  function gradeOf(s){ var m=/\b(\d{1,2})\s*W\s*-?\s*(\d{2})\b/i.exec(String(s||"")); return m? m[1]+"W-"+m[2] : ""; }
  /* Spec the page is narrowed to: one typed/tapped by the user, else the car's saved one. */
  function activeSpec(){
    if(st.tab==="tyres") return sizeOf(st.q) || SAVED.tyres;
    return gradeOf(st.q) || (st.q.trim()? "" : SAVED.parts);
  }
  function carName(){ return [C.make,C.model].filter(Boolean).join(" ")||C.name||C.nick||""; }

  function priceHtml(d,unit){
    var s=save(d);
    return '<div class="pr"><b>'+gbp(d.price)+'</b>'+(s>=0.5?'<s>'+gbp(d.typical)+'</s><span class="sv">Save '+gbp(s)+'</span>':'')+(unit?'<span class="meta">'+unit+'</span>':'')+'</div>';
  }
  function metaTyre(d){ return [d.size, CAT_NAME[d.category], prov(d), d.wet?"Wet grip "+d.wet:"", d.fitted?"Fitted":""].filter(Boolean).join(" · "); }
  function metaPart(d){ return [CAT_NAME[d.category], d.category==="oil"?CAT_NAME[d.tier]:"", d.spec, prov(d)].filter(Boolean).join(" · "); }
  function nameOf(d){ return d.size!==undefined ? d.brand+" "+d.model : d.title; }
  function meta(d){ return d.size!==undefined ? metaTyre(d) : metaPart(d); }

  function card(d,label,why,hero){
    var unit=d.size!==undefined?" each":(d.category==="oil"?" 5L":"");
    return '<article class="card'+(hero?' hero':'')+'" data-id="'+esc(d.id)+'">'+(label?'<span class="tag">'+esc(label)+'</span>':'')+
      '<div class="row"><div class="txt"><span class="nm">'+esc(nameOf(d))+'</span><span class="meta">'+esc(meta(d))+'</span></div>'+priceHtml(d,unit)+'</div>'+
      (why?'<p class="why"><b>Why: </b>'+esc(why)+'</p>':'')+
      '<a class="cta" target="_blank" rel="noopener" data-provider="'+esc(d.provider)+'" href="'+esc(href(d))+'">View deal at '+esc(prov(d))+' →</a></article>';
  }
  function row(d){
    return '<article class="card deal" data-id="'+esc(d.id)+'"><div class="txt"><span class="nm">'+esc(nameOf(d))+'</span><span class="meta">'+esc(meta(d))+'</span></div>'+priceHtml(d,"")+
      '<a class="cta" target="_blank" rel="noopener" data-provider="'+esc(d.provider)+'" href="'+esc(href(d))+'">View deal at '+esc(prov(d))+' →</a></article>';
  }

  /* Matches: tyre size in the query pins the size; other words match brand/model/provider/category. */
  function matches(d,query){
    var qq=String(query||"").trim(); if(!qq) return true;
    if(d.size!==undefined){
      var sz=sizeOf(qq);
      if(sz && d.size!==sz) return false;
      var rest=sz? qq.replace(/\d{3}\s*\/?\s*\d{2,3}\s*(?:z?r)?\s*\d{2}/i,"") : qq;
      if(!norm(rest)) return true;
      return words(d,rest);
    }
    var g=gradeOf(qq);
    if(g){ if(d.category!=="oil"||String(d.grade).toUpperCase()!==g) return false;
      var rest=qq.replace(/\b\d{1,2}\s*W\s*-?\s*\d{2}\b/i,""); return !norm(rest) || words(d,rest); }
    return words(d,qq);
  }
  function words(d,qq){
    var hay=norm([d.brand,d.model,d.title,d.spec,d.grade,d.size,CAT_NAME[d.category],d.tier?CAT_NAME[d.tier]:"",prov(d),(d.tags||[]).join(" ")].join(" "));
    var syn={battery:"batteries",batteries:"batteries",wiper:"wipers",wipers:"wipers",filter:"filters",filters:"filters",brake:"brakes",brakes:"brakes",bulb:"bulbs",bulbs:"bulbs",oil:"oil",tyre:"",tyres:""};
    return qq.toLowerCase().split(/\s+/).filter(Boolean).every(function(w){
      var k=syn[w]!==undefined?syn[w]:w; if(k==="") return true;
      return hay.indexOf(norm(k))>=0;
    });
  }

  function bestOf(list){ return list.slice().sort(function(a,b){ return value(b)-value(a) || a.price-b.price; })[0]; }
  /* Same product in the car's size / grade when the feed has it, otherwise the best-value deal in that group. */
  function forSpec(d, group, spec){
    if(!d || !spec) return d;
    if(st.tab==="tyres"){
      if(d.size===spec) return d;
      var same=group.filter(function(x){ return x.size===spec && x.brand===d.brand && x.model===d.model; })[0];
      return same || bestOf(group.filter(function(x){ return x.size===spec; })) || null;
    }
    if(d.category!=="oil" || String(d.grade).toUpperCase()===spec) return d;
    var oils=group.filter(function(x){ return x.category==="oil" && String(x.grade).toUpperCase()===spec; });
    return oils.filter(function(x){ return x.brand===d.brand; })[0] || bestOf(oils) || null;
  }
  function inSpec(d, spec){
    if(!spec) return true;
    if(st.tab==="tyres") return d.size===spec;
    return d.category!=="oil" || String(d.grade).toUpperCase()===spec;
  }

  function render(){
    var tab=st.tab, D=F[tab], all=D.deals||[], h="";
    var spec=activeSpec(), saved=SAVED[tab];
    /* Saved size/grade and nothing typed or picked: tidy weekly + today view, narrowed to that spec. */
    var savedView=!!saved && !st.q.trim() && st.cat==="all";
    var searching=!savedView && (!!st.q.trim() || st.cat!=="all");
    var pool=all.filter(function(d){ return (st.cat==="all"||d.category===st.cat) && matches(d,st.q); });
    var wider=[];
    if(saved && !st.wide && st.tab==="tyres" && !sizeOf(st.q)){ wider=pool; pool=pool.filter(function(d){ return d.size===saved; }); }
    if(saved && !st.wide && st.tab==="parts" && !gradeOf(st.q)){ wider=pool.filter(function(d){ return d.category==="oil"; }); pool=pool.filter(function(d){ return d.category!=="oil" || String(d.grade).toUpperCase()===saved; }); }
    if(savedView) pool=all.filter(function(d){ return inSpec(d,spec); });
    else if(saved && st.cat!=="all" && !st.q.trim()) pool=pool.filter(function(d){ return inSpec(d,spec); });

    if(searching){
      if(pool.length){
        var best=pool.slice().sort(function(a,b){ return value(b)-value(a) || a.price-b.price; })[0];
        h+='<h2>Best deal'+(st.q.trim()?' for “'+esc(st.q.trim())+'”':'')+'</h2>'+card(best,"Best match",best.whyBest,true);
      } else if(wider.length){
        var what=st.q.trim() || CAT_NAME[st.cat] || "";
        h+='<div class="emptyBox"><p class="empty">No '+esc(saved)+(tab==="tyres"?'':' oil')+' matches for “'+esc(what)+'”.</p>'+
          '<button type="button" class="wideBtn" id="showWide">Show all '+(tab==="tyres"?'tyre sizes':'oil grades')+' ('+wider.length+')</button></div>';
      } else {
        h+='<p class="empty">No deals match that yet. Try a tyre size like 225/45 R17, or a brand.</p>';
      }
    } else {
      var wk=byId(all,D.weeklyBest&&D.weeklyBest.id), wkWhy=D.weeklyBest&&D.weeklyBest.whyBest;
      if(wk && savedView){ var wkCat=all.filter(function(d){ return d.category===wk.category; }); var w2=forSpec(wk, tab==="tyres"?wkCat:all, spec); if(w2!==wk) wkWhy=w2&&w2.whyBest; wk=w2; }
      if(wk) h+='<h2>This week’s best deal</h2>'+card(wk,"Weekly best · "+prov(wk),wkWhy,true);
      var cats=(tab==="tyres"?TYRE_CATS:PART_CATS).slice(1);
      h+='<h2>Today’s best deals</h2>';
      cats.forEach(function(c){
        var db=D.dailyBest&&D.dailyBest[c[0]], d=db&&byId(all,db.id), why=db&&db.whyBest;
        if(d && savedView){ var grp=all.filter(function(x){ return x.category===c[0]; }); var d2=forSpec(d,grp,spec); if(d2!==d) why=d2&&d2.whyBest; d=d2; }
        if(d) h+=card(d,"Today · "+c[1],why,false);
      });
    }

    var list=searching?pool.slice():[];
    if(searching && list.length){ var bid=list.slice().sort(function(a,b){ return value(b)-value(a) || a.price-b.price; })[0].id; list=list.filter(function(d){return d.id!==bid}); }
    if(list.length){
      list.sort(st.sort==="price"? function(a,b){return a.price-b.price} : function(a,b){ return value(b)-value(a) || a.price-b.price; });
      h+='<div class="listHead"><h2>'+(searching?'All matching deals ('+(list.length+1)+')':'All deals ('+list.length+')')+'</h2><div class="sort" role="group" aria-label="Sort">'+
        '<button type="button" data-sort="value" aria-pressed="'+(st.sort==="value")+'">Best value</button><button type="button" data-sort="price" aria-pressed="'+(st.sort==="price")+'">Lowest price</button></div></div>';
      list.forEach(function(d){ h+=row(d); });
    }
    $("out").innerHTML=h;
  }

  function paintControls(){
    var tab=st.tab;
    $("tabTyres").setAttribute("aria-selected", tab==="tyres");
    $("tabParts").setAttribute("aria-selected", tab==="parts");
    var saved=SAVED[tab];
    $("q").placeholder = saved ? (tab==="tyres" ? "Search another size or brand" : "Search another oil grade or part")
      : (tab==="tyres" ? "Tyre size or brand, e.g. 225/45 R17" : "Oil grade or part, e.g. 5W-40");
    $("q").value=st.q;
    var chips=saved ? (tab==="tyres" ? [] : PART_CHIPS.filter(function(c){ return !gradeOf(c); })) : (tab==="tyres"?TYRE_CHIPS:PART_CHIPS);
    $("quick").hidden = !chips.length;
    var yl=$("yourLine"), spec=activeSpec(), nm=carName();
    if(saved){
      var typedSpec = tab==="tyres" ? sizeOf(st.q) : gradeOf(st.q);
      var moved = !!typedSpec && typedSpec!==saved;
      var label = tab==="tyres" ? "Your tyre size: " : "Your oil: ";
      yl.innerHTML='<span class="yourPill">'+esc(label+saved)+(nm?' <span class="yourCar">· '+esc(nm)+'</span>':'')+'</span>'+
        (moved?'<button type="button" class="resetLink" id="resetSpec">Back to '+(tab==="tyres"?'your size ':'your oil ')+esc(saved)+'</button>':'');
      yl.hidden=false;
    } else { yl.hidden=true; yl.innerHTML=""; }
    $("carLine").hidden = !!saved || !$("carLine").textContent;
    $("quick").innerHTML=chips.map(function(c){ var on = tab==="tyres" ? sizeOf(st.q)===c : norm(st.q)===norm(c); return '<button type="button" class="chip'+(on?' on':'')+'" data-q="'+esc(c)+'">'+esc(c)+'</button>'; }).join("");
    $("cats").innerHTML=(tab==="tyres"?TYRE_CATS:PART_CATS).map(function(c){ return '<button type="button" class="pill" data-cat="'+c[0]+'" aria-pressed="'+(st.cat===c[0])+'">'+c[1]+'</button>'; }).join("");
  }
  function paint(){ paintControls(); render(); }

  function setTab(tab){
    if(tab===st.tab) return;
    st.tab=tab; st.cat="all"; st.q=""; st.wide=false; paint(); window.scrollTo(0,0);
  }
  document.querySelector(".seg").addEventListener("click",function(e){ var b=e.target.closest("[data-tab]"); if(b) setTab(b.getAttribute("data-tab")); });
  $("quick").addEventListener("click",function(e){ var b=e.target.closest("[data-q]"); if(!b) return; var v=b.getAttribute("data-q"); st.q = (st.tab==="tyres"? sizeOf(st.q)===v : norm(st.q)===norm(v)) ? "" : v; paint(); });
  $("cats").addEventListener("click",function(e){ var b=e.target.closest("[data-cat]"); if(!b) return; st.cat=b.getAttribute("data-cat"); paint(); });
  $("q").addEventListener("input",function(){ st.wide=false; st.q=this.value; paintControls(); render(); });
  function paintChipsOnly(){ var tab=st.tab; Array.prototype.forEach.call($("quick").children,function(b){ var c=b.getAttribute("data-q"); b.className="chip"+((tab==="tyres"? sizeOf(st.q)===c : norm(st.q)===norm(c))?" on":""); }); }
  $("yourLine").addEventListener("click",function(e){ if(e.target.closest("#resetSpec")){ st.q=""; st.cat="all"; st.wide=false; paint(); } });
  $("out").addEventListener("click",function(e){ if(e.target.closest("#showWide")){ st.wide=true; render(); } });
  $("out").addEventListener("click",function(e){ var b=e.target.closest("[data-sort]"); if(!b) return; st.sort=b.getAttribute("data-sort"); render(); });

  /* Start */
  var p=new URLSearchParams(location.search);
  if(p.get("tab")==="parts") st.tab="parts";
  st.q="";
  var nm=[C.make,C.model].filter(Boolean).join(" ")||C.name||C.nick||"";
  $("carLine").textContent = nm ? nm + (C.plate?" · "+String(C.plate).toUpperCase():"") : "";
  if(F.label) $("feedNote").textContent = F.label + " · Referral links ready";
  try{ var ref=document.referrer; if(ref && new URL(ref).origin===location.origin && /\.html$/.test(new URL(ref).pathname) && history.length>1){ $("backBtn").addEventListener("click",function(e){ e.preventDefault(); history.back(); }); } }catch(e){}
  paint();
  window.T3Deals={state:st, render:paint};
})();
