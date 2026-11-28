/* Road charges on the route (static official prices, checked 28 Nov 2026). Zone shapes are approximate circles. */
(function(){
  var Z=[
    {n:"London Congestion Charge",c:[51.5145,-0.1100],r:2.3,p:"£18 a day",when:"7am–6pm weekdays, noon–6pm weekends",ev:"Electric cars £13.50 on Auto Pay",url:"https://tfl.gov.uk/modes/driving/congestion-charge/paying-the-congestion-charge",all:1},
    {n:"London ULEZ",c:[51.507,-0.128],r:20,p:"£12.50 a day",when:"Every day, all day",url:"https://tfl.gov.uk/modes/driving/ultra-low-emission-zone",zone:1},
    {n:"Dartford Crossing",c:[51.4656,0.2603],r:0.6,p:"£3.50 each way",when:"6am–10pm, free overnight · £2.80 with a pre-pay account",url:"https://www.gov.uk/pay-dartford-crossing-charge",all:1},
    {n:"Birmingham Clean Air Zone",c:[52.4800,-1.8990],r:1.4,p:"£8 a day",when:"Every day, all day",url:"https://www.gov.uk/clean-air-zones",zone:1},
    {n:"Bristol Clean Air Zone",c:[51.4545,-2.5930],r:0.9,p:"£9 a day",when:"Every day, all day",url:"https://www.gov.uk/clean-air-zones",zone:1},
    {n:"Glasgow Low Emission Zone",c:[55.8610,-4.2550],r:0.9,p:"£60 fine",when:"No pay-to-enter. Non-compliant cars are fined",url:"https://www.lowemissionzones.scot/",zone:1},
    {n:"Edinburgh Low Emission Zone",c:[55.9520,-3.1930],r:0.9,p:"£60 fine",when:"No pay-to-enter. Non-compliant cars are fined",url:"https://www.lowemissionzones.scot/",zone:1},
    {n:"Aberdeen Low Emission Zone",c:[57.1470,-2.0960],r:0.6,p:"£60 fine",when:"No pay-to-enter. Non-compliant cars are fined",url:"https://www.lowemissionzones.scot/",zone:1},
    {n:"Dundee Low Emission Zone",c:[56.4610,-2.9700],r:0.6,p:"£60 fine",when:"No pay-to-enter. Non-compliant cars are fined",url:"https://www.lowemissionzones.scot/",zone:1}
  ];
  window.T3RoadCharges=Z;
  function km(a,b){var r=Math.PI/180,dl=(b[0]-a[0])*r,dn=(b[1]-a[1])*r,x=Math.sin(dl/2)*Math.sin(dl/2)+Math.cos(a[0]*r)*Math.cos(b[0]*r)*Math.sin(dn/2)*Math.sin(dn/2);return 12742*Math.asin(Math.sqrt(x));}
  function hits(coords){var out=[];Z.forEach(function(z){for(var i=0;i<coords.length;i+=Math.max(1,Math.floor(coords.length/1500))){if(km(z.c,[coords[i][1],coords[i][0]])<=z.r){out.push(z);break;}}});
    if(out.some(function(z){return z.n==="London Congestion Charge";})) out=out.filter(function(z){return z.n!=="London ULEZ";}).concat(Z.filter(function(z){return z.n==="London ULEZ";}));
    return out;}
  function car(){try{var s=JSON.parse(localStorage.getItem("gt.garage")||"null");return s&&s.cars&&(s.cars[s.i]||s.cars[0])||null;}catch(e){return null;}}
  function clean(c){ if(!c) return null; var f=String(c.fuel||"").toLowerCase(),y=+c.year||0;
    if(/elec/.test(f)&&!/hybrid/.test(f)) return true; if(!y) return null;
    if(/diesel/.test(f)) return y>=2016?true:(y<2015?false:null); return y>=2006?true:(y<2001?false:null);}
  function esc(s){return String(s).replace(/[&<>"]/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c];});}
  function paint(){
    var res=document.getElementById("result"); if(!res) return;
    var el=document.getElementById("chargeCard"); if(!el){el=document.createElement("div");el.id="chargeCard";el.className="card";var cc=document.getElementById("compareCard");if(cc&&cc.parentNode)cc.parentNode.insertBefore(el,cc);else res.appendChild(el);}
    var g=window.RoutePlus&&RoutePlus.main&&RoutePlus.main.geo, H=g&&g.coordinates?hits(g.coordinates):[];
    if(!H.length){el.classList.add("hide");return;} el.classList.remove("hide");
    var ok=clean(car());
    el.innerHTML="<b>Road charges on this route</b>"+H.map(function(z){
      var note=z.zone?(ok===true?"Your car looks compliant, so no charge.":ok===false?"Your car may not meet the emissions standard.":"Only if your car doesn't meet the emissions standard."):z.when;
      var faded=z.zone&&ok===true;
      return "<div class='rchg"+(faded?" ok":"")+"'><div><span>"+esc(z.n)+"</span><em>"+esc(note)+(z.ev?" · "+esc(z.ev):"")+"</em></div><b>"+(faded?"£0":esc(z.p))+"</b>"+
        (faded?"":"<a href='"+z.url+"' target='_blank' rel='noopener'>"+(/fine/.test(z.p)?"Rules":"Pay")+"</a>")+"</div>";}).join("")+
      "<p class='muted'>Official prices, checked Nov 2026. Zone edges are approximate.</p>";
  }
  if(typeof window.paintResult==="function"){var _p=window.paintResult;window.paintResult=function(){_p.apply(this,arguments);try{paint();}catch(e){}};}
  window.T3RouteCharges={hits:hits,paint:paint};
})();
