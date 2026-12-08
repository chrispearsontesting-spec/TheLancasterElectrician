/* Home card: yearly road tax estimate, clean air zone check and the weekly tax and MOT watch alerts (uses car-watch.js, ved.js, gov-rates.js). */
(function(root){
  "use strict";
  function $(i){ return document.getElementById(i); }
  function esc(x){ return String(x==null?"":x).replace(/[&<>"']/g,function(c){ return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]; }); }
  function cur(){ try{ var g=JSON.parse(localStorage.getItem("gt.garage")||"null"); if(g&&g.cars&&g.cars.length) return g.cars[g.i>=0&&g.i<g.cars.length?g.i:0]; }catch(e){} return null; }
  function dateTxt(t){ var d=new Date(t); return isNaN(d)?"":d.toLocaleDateString("en-GB",{day:"numeric",month:"short",year:"numeric"}); }
  function row(st,ic,title,main,sub){
    return "<div class='cfRow "+st+"'><i aria-hidden='true'>"+ic+"</i><div><b>"+esc(title)+"</b><em>"+esc(main)+"</em>"+(sub?"<small>"+esc(sub)+"</small>":"")+"</div></div>";
  }
  function taxRow(c){
    var v=root.vedAnnual?root.vedAnnual(root.D3Watch.info(c)):null;
    if(!v) return "";
    if(v.ok&&v.amount===0) return row("ok","£","Road tax",v.label,v.note);
    if(v.ok) return row("ok","£","Road tax","£"+v.amount+" a year"+(v.exact?"":" (estimate)"),v.short);
    var hint=/CO₂/.test(v.label)?"Tap Edit, then Populate details to add CO₂.":/Engine/.test(v.label)?"Add the engine size in Edit.":/year/i.test(v.label)?"Add the plate in Edit.":v.note;
    return row("miss","£","Road tax","Not worked out yet",hint);
  }
  function cazRow(c){
    var R=root.T3Rates; if(!R||!R.caz) return "";
    var z=R.caz(root.D3Watch.info(c));
    var st=z.ok===true?"ok":z.ok===false?"no":"miss", ic=z.ok===true?"✓":z.ok===false?"!":"?";
    var main=z.ok===true?(z.est?"Likely no charge":"No charge"):z.ok===false?(z.est?"Probably charged":"Charged"):z.est&&z.ok===null&&/not checked/i.test(z.lab)?"Not checked yet":"May be charged";
    return row(st,ic,"Clean air zones",main+(z.ok===null&&/not checked/i.test(z.lab)?"":" in ULEZ and CAZ"),z.why);
  }
  function renderAlerts(){
    var box=$("watchAlerts"); if(!box||!root.D3Watch) return;
    var c=cur(), pl=c?String(c.plate||"").toUpperCase().replace(/[^A-Z0-9]/g,""):"";
    var list=root.D3Watch.alerts().filter(function(a){ return !pl||a.plate===pl; });
    box.innerHTML=list.map(function(a){
      var bad=/untaxed|motout|export/.test(a.kind), amb=a.kind==="sorn";
      return "<div class='remB' style='border-left:4px solid "+(bad?"#ff5a5a":amb?"#f59e0b":"#5aa9ff")+"'><div style='flex:1'><b>"+esc(a.title)+"</b><span>"+esc(a.body)+"</span></div><button type='button' class='btn' data-wdone='"+esc(a.id)+"'>OK</button></div>";
    }).join("");
  }
  function render(){
    var box=$("carFacts"); if(!box||!root.D3Watch) return;
    var c=cur();
    if(!c||!c.plate){ box.hidden=true; renderAlerts(); return; }
    var at=root.D3Watch.lastChecked(c);
    box.hidden=false;
    box.innerHTML=taxRow(c)+cazRow(c)+"<div class='cfFoot'><span>"+(at?"Tax and MOT checked "+esc(dateTxt(at)):c.watch&&c.watch.tried?"Couldn't check tax and MOT yet":"Checking tax and MOT…")+"</span><button type='button' id='cfCheck'>Check now</button></div>";
    renderAlerts();
  }
  document.addEventListener("click",function(e){
    var b=e.target.closest&&e.target.closest("[data-wdone]"); if(b){ root.D3Watch.dismiss(b.getAttribute("data-wdone")); return; }
    if(e.target&&e.target.id==="cfCheck"){ e.target.textContent="Checking…"; e.target.disabled=true; root.D3Watch.run(true).then(render,render); }
  });
  document.addEventListener("d3watchchanged",function(){ if(typeof root.paint==="function"){ try{ root.paint(); return; }catch(e){} } render(); });
  root.D3Facts={render:render};
  if(document.readyState==="loading") document.addEventListener("DOMContentLoaded",render); else render();
})(window);
