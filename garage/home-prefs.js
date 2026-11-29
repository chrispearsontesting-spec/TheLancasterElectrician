/* Trac3 home Settings: Logo position (gt.logoPos: left | centre | right), Show number plate on home (gt.showHomePlate), and the App colour picker. */
(function(){
  var KEY="gt.logoPos", HP="gt.showHomePlate", root=document.documentElement;
  function get(){ var v=""; try{ v=localStorage.getItem(KEY)||""; }catch(e){} return v==="centre"||v==="right"?v:"left"; }
  function plateOn(){ var v=""; try{ v=localStorage.getItem(HP)||""; }catch(e){} return v==="1"; }
  function paint(){
    root.setAttribute("data-logo",get());
    [].forEach.call(document.querySelectorAll("#lpSeg [data-lp]"),function(b){ b.setAttribute("aria-checked",b.getAttribute("data-lp")===get()?"true":"false"); });
    root.setAttribute("data-homeplate",plateOn()?"on":"off");
    [].forEach.call(document.querySelectorAll("#hpSeg [data-hp]"),function(b){
      var on=b.getAttribute("data-hp")==="on";
      b.setAttribute("aria-checked",(on===plateOn())?"true":"false");
    });
  }
  var seg=document.getElementById("lpSeg");
  if(seg) seg.addEventListener("click",function(e){ var b=e.target.closest("[data-lp]"); if(!b) return; var v=b.getAttribute("data-lp");
    try{ if(v==="left") localStorage.removeItem(KEY); else localStorage.setItem(KEY,v); }catch(x){} paint(); });
  var hp=document.getElementById("hpSeg");
  if(hp) hp.addEventListener("click",function(e){ var b=e.target.closest("[data-hp]"); if(!b) return;
    try{ if(b.getAttribute("data-hp")==="on") localStorage.setItem(HP,"1"); else localStorage.removeItem(HP); }catch(x){} paint(); });
  paint();
  var host=document.getElementById("accSet"); if(host&&window.T3AccentPicker) T3AccentPicker.mount(host);
})();
