/* Trac3 App colour picker (Settings): preset dots + one horizontal hue slider (rainbow) + Strength and Brightness sliders + live preview.
   Replaces the old hue/saturation wheel with sliders (colour-slider branch, 9 Dec 2026).
   T3AccentPicker.mount(el). Uses T3Accent (accent.js): presets are saved as their name, any other colour as "#rrggbb" in gt.accent.
   --on-accent (text on a solid accent button) is worked out from the colour's contrast by accent.js. */
(function(){
  var A=window.T3Accent; if(!A) return;
  var VMIN=0.35; // keep the colour readable on the dark background
  var HUE="linear-gradient(90deg,#f00 0%,#ff0 17%,#0f0 33%,#0ff 50%,#00f 67%,#f0f 83%,#f00 100%)";
  var CSS=
  '.apCard{margin-top:12px;padding:12px 18px 6px;border-radius:16px;background:#121519;border:1px solid rgba(255,255,255,.07)}'+
  '.apSlide{display:block;margin:0 0 4px}'+
  '.apSlideTop{display:flex;justify-content:space-between;align-items:baseline;font-size:13px;color:#aab3bd;padding:6px 2px 0}'+
  '.apSlide input[type=range]{-webkit-appearance:none;appearance:none;display:block;width:100%;height:44px;margin:0;padding:0;background:transparent;border:0;touch-action:pan-y}'+
  '.apSlide input[type=range]::-webkit-slider-runnable-track{height:14px;border-radius:999px;background:var(--ap-track,#333);box-shadow:inset 0 0 0 1px rgba(255,255,255,.12)}'+
  '.apSlide input[type=range]::-moz-range-track{height:14px;border-radius:999px;background:var(--ap-track,#333);box-shadow:inset 0 0 0 1px rgba(255,255,255,.12)}'+
  '.apSlide input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:30px;height:30px;margin-top:-8px;border-radius:50%;background:var(--ap-thumb,#fff);border:3px solid #fff;box-shadow:0 0 0 1px rgba(0,0,0,.45),0 2px 6px rgba(0,0,0,.55)}'+
  '.apSlide input[type=range]::-moz-range-thumb{width:24px;height:24px;border-radius:50%;background:var(--ap-thumb,#fff);border:3px solid #fff;box-shadow:0 0 0 1px rgba(0,0,0,.45),0 2px 6px rgba(0,0,0,.55)}'+
  '.apSlide input[type=range]:focus-visible{outline:none}.apSlide input[type=range]:focus-visible::-webkit-slider-thumb{box-shadow:0 0 0 4px rgba(var(--accent-rgb),.55)}'+
  '.apPrevRow{display:flex;align-items:center;gap:10px;margin-top:12px}'+
  '.apPrevRow .apHex{margin-left:auto}';
  function styles(){ if(document.getElementById("apSliderCss")) return; var s=document.createElement("style"); s.id="apSliderCss"; s.textContent=CSS; document.head.appendChild(s); }
  function slide(id,label){ return '<label class="apSlide" for="'+id+'"><span class="apSlideTop"><span>'+label+'</span></span><input id="'+id+'" type="range" aria-label="'+label+'" data-noswipe></label>'; }
  function mount(el){
    styles();
    el.innerHTML=
      '<div class="apHead"><span class="apLab" id="apLab">App colour</span><span class="apName" id="apName"></span></div>'+
      '<div class="apRow" id="apSw" role="radiogroup" aria-labelledby="apLab"></div>'+
      '<div class="apCard" data-noswipe>'+
        slide("apH","Colour").replace('type="range"','type="range" min="0" max="359" step="1"')+
        slide("apS","Strength").replace('type="range"','type="range" min="0" max="100" step="1"')+
        slide("apV","Brightness").replace('type="range"','type="range" min="'+Math.round(VMIN*100)+'" max="100" step="1"')+
      '</div>'+
      '<div class="apPrevRow"><div class="apPrev" id="apPrev"><span class="apDot"></span><span class="apBtn">Preview</span></div><code class="apHex" id="apHex"></code></div>';
    var H=el.querySelector("#apH"), S=el.querySelector("#apS"), V=el.querySelector("#apV"), hex=el.querySelector("#apHex"), nm=el.querySelector("#apName"), sw=el.querySelector("#apSw");
    var st={h:200,s:.5,v:1};
    function cur(){ return A.hsv2hex(st.h,st.s,st.v); }
    function track(inp,bg,thumb){ inp.style.setProperty("--ap-track",bg); inp.style.setProperty("--ap-thumb",thumb); }
    function ui(fromState){
      var c=fromState?cur():A.hex;
      H.value=Math.round(st.h); S.value=Math.round(st.s*100); V.value=Math.round(st.v*100);
      H.setAttribute("aria-valuetext",Math.round(st.h)+" degrees");
      track(H,HUE,A.hsv2hex(st.h,Math.max(st.s,.6),Math.max(st.v,.8)));
      track(S,"linear-gradient(90deg,"+A.hsv2hex(st.h,0,st.v)+","+A.hsv2hex(st.h,1,st.v)+")",A.hsv2hex(st.h,st.s,st.v));
      track(V,"linear-gradient(90deg,"+A.hsv2hex(st.h,st.s,VMIN)+","+A.hsv2hex(st.h,st.s,1)+")",A.hsv2hex(st.h,st.s,st.v));
      hex.textContent=c.toUpperCase();
      nm.textContent=A.isCustom()?"Custom":A.palette[A.key].name;
      sw.innerHTML=A.order.map(function(k){ var p=A.palette[k], on=A.key===k; return '<button type="button" class="apS" role="radio" data-acc="'+k+'" aria-checked="'+on+'" aria-label="'+p.name+'" title="'+p.name+'" style="color:'+p.hex+'"><i style="background:'+p.hex+'"></i></button>'; }).join("");
    }
    function fromHex(h){ var o=A.hex2hsv(h); st.h=o.h; st.s=o.s; st.v=Math.max(VMIN,o.v); }
    function apply(){ A.set(cur()); ui(true); }
    H.addEventListener("input",function(){ st.h=(+H.value||0)%360; apply(); });
    S.addEventListener("input",function(){ st.s=Math.max(0,Math.min(1,(+S.value||0)/100)); apply(); });
    V.addEventListener("input",function(){ st.v=Math.max(VMIN,(+V.value||100)/100); apply(); });
    sw.addEventListener("click",function(e){ var b=e.target.closest("[data-acc]"); if(!b) return; A.set(b.getAttribute("data-acc")); fromHex(A.hex); ui(false); });
    window.addEventListener("t3accent",function(){ if(A.hex.toLowerCase()!==cur().toLowerCase()) fromHex(A.hex); ui(false); });
    fromHex(A.hex); ui(false);
  }
  window.T3AccentPicker={mount:mount};
})();
