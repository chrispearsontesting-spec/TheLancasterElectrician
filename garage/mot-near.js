/* Find an MOT centre: DVSA active MOT test stations (OGL v3), bundled in data/mot-near/<area>.json, loaded only when needed. */
(function(){
  function $(i){return document.getElementById(i);}
  var OC=null, cache={};
  function esc(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];});}
  function j(u){return fetch(u).then(function(r){if(!r.ok)throw new Error("x");return r.json();});}
  function outcodes(){return OC?Promise.resolve(OC):j("data/mot/outcodes.json").then(function(d){OC=d;return d;});}
  function area(a){return cache[a]?Promise.resolve(cache[a]):j("data/mot-near/"+a+".json").then(function(d){cache[a]=d;return d;}).catch(function(){return [];});}
  function mi(a,b){var R=3959,r=Math.PI/180,dl=(b[0]-a[0])*r,dn=(b[1]-a[1])*r,x=Math.sin(dl/2)*Math.sin(dl/2)+Math.cos(a[0]*r)*Math.cos(b[0]*r)*Math.sin(dn/2)*Math.sin(dn/2);return 2*R*Math.asin(Math.sqrt(x));}
  function search(pt){
    $("err").textContent=""; $("list").innerHTML="<p class='muted' style='text-align:center'>Searching…</p>";
    return outcodes().then(function(O){
      var near=Object.keys(O).map(function(k){return [k,mi(pt,O[k])];}).sort(function(a,b){return a[1]-b[1];}).slice(0,15);
      var areas={}; near.forEach(function(n){areas[(n[0].match(/^[A-Z]+/)||[""])[0]]=1;});
      return Promise.all(Object.keys(areas).map(area)).then(function(lists){
        var out=[]; lists.forEach(function(l){l.forEach(function(s){var c=O[s[2].split(" ")[0]]; if(c) out.push({s:s,d:mi(pt,c)});});});
        out.sort(function(a,b){return a.d-b.d;}); paint(out.slice(0,25));
      });
    }).catch(function(){ $("list").innerHTML=""; $("err").textContent="Couldn't load the MOT centre list. Try again."; });
  }
  function paint(rows){
    if(!rows.length){ $("list").innerHTML="<p class='muted' style='text-align:center'>No MOT centres found nearby.</p>"; return; }
    $("list").innerHTML=rows.map(function(r){var s=r.s,q=encodeURIComponent(s[0]+", "+s[2]),tel=String(s[3]||"").replace(/[^0-9+]/g,"");
      return "<div class='st'><span class='km'>"+(r.d<1?"under 1 mi":"about "+Math.round(r.d)+" mi")+"</span><b>"+esc(s[0])+"</b><p>"+esc(s[1])+" "+esc(s[2])+"</p><div class='acts'>"+
        (tel?"<a href='tel:"+tel+"'>Call</a>":"")+"<a href='https://www.google.com/maps/dir/?api=1&destination="+q+"' target='_blank' rel='noopener' class='btnNav'>Directions</a></div></div>";}).join("");
  }
  function byPostcode(){
    var v=$("pc").value.toUpperCase().replace(/[^A-Z0-9 ]/g,"").trim(); if(!v){$("err").textContent="Type a postcode.";return;}
    var oc=v.indexOf(" ")>0?v.split(" ")[0]:(v.length>4?v.slice(0,v.length-3):v);
    outcodes().then(function(O){ if(O[oc]) return search(O[oc]);
      return j("https://api.postcodes.io/outcodes/"+encodeURIComponent(oc)).then(function(d){ if(d&&d.result) return search([d.result.latitude,d.result.longitude]); throw 0; })
        .catch(function(){ $("err").textContent="Postcode not recognised."; }); });
    try{localStorage.setItem("gt.motNearPc",v);}catch(e){}
  }
  $("find").onclick=byPostcode;
  $("pc").addEventListener("keydown",function(e){if(e.key==="Enter")byPostcode();});
  $("here").onclick=function(){
    if(!navigator.geolocation){$("err").textContent="Location isn't available on this phone.";return;}
    $("err").textContent="Finding you…";
    navigator.geolocation.getCurrentPosition(function(p){search([p.coords.latitude,p.coords.longitude]);},function(){$("err").textContent="Location is off. Type a postcode instead.";},{timeout:12000,maximumAge:600000});
  };
  try{var last=localStorage.getItem("gt.motNearPc"); if(last){$("pc").value=last;}}catch(e){}
  j("data/mot/meta.json").then(function(m){ if(m&&m.built) $("cred").textContent+=" List updated "+new Date(m.built+"T12:00:00").toLocaleDateString("en-GB",{month:"short",year:"numeric"})+"."; }).catch(function(){});
})();
