function bindPlaceSearch(input){
  if(!input) return;
  var wrap=document.createElement("div");
  wrap.className="suggest";
  input.parentNode.insertBefore(wrap,input);
  wrap.appendChild(input);
  var list=document.createElement("div");
  list.className="suggest-list hide";
  wrap.appendChild(list);
  var t=null, seq=0;
  var SP=window.T3SavedPlaces, savedOn=!!(SP&&SP.on());
  function hide(){list.className="suggest-list hide";list.innerHTML=""}
  function label(f){
    var p=f.properties||{};
    return [p.name,p.street,p.postcode,p.city||p.town||p.village,p.county,p.state].filter(Boolean).filter(function(v,i,a){return a.indexOf(v)===i}).slice(0,4).join(", ");
  }
  function show(hits,q){
    var saved=savedOn?SP.match(q==null?input.value:q):[];
    if(!hits.length&&!saved.length&&!(savedOn&&input.value.trim())){hide();return}
    list.className="suggest-list";
    list.innerHTML=saved.map(function(s,i){
      return "<button type='button' class='suggest-hit sp-hit' data-s='"+i+"'><b>\u2605 "+SP.esc(s.label)+"</b> <span class='sp-addr'>"+SP.esc(s.address)+"</span></button>";
    }).join("")+hits.map(function(f,i){
      return "<button type='button' class='suggest-hit' data-i='"+i+"'><b>"+label(f)+"</b></button>";
    }).join("")+(savedOn&&input.value.trim()?"<button type='button' class='suggest-hit sp-save'>Save this place\u2026</button>":"");
    list._hits=hits; list._saved=saved;
  }
  input.addEventListener("input",function(){
    var q=input.value.trim();
    clearTimeout(t);
    if(q.length<2&&!(savedOn&&q.length>=1)){hide();return}
    if(savedOn) show([],q);
    t=setTimeout(function(){
      var n=++seq;
      fetch("https://photon.komoot.io/api/?q="+encodeURIComponent(q+", United Kingdom")+"&limit=6&lang=en")
        .then(function(r){return r.json()})
        .then(function(data){
          if(n!==seq) return;
          show((data.features||[]).slice(0,6),q);
        }).catch(function(){ if(n===seq&&savedOn) show([],q); });
    },220);
  });
  list.addEventListener("mousedown",function(e){
    var sv=e.target.closest(".sp-save");
    if(sv){ e.preventDefault(); var v=input.value.trim(); hide(); if(v) SP.saveDialog(v); return; }
    var sb=e.target.closest(".sp-hit");
    if(sb){ e.preventDefault(); var s=(list._saved||[])[+sb.getAttribute("data-s")]; if(s){ input.value=s.address; hide(); input.dispatchEvent(new Event("change",{bubbles:true})); } return; }
    var b=e.target.closest(".suggest-hit"); if(!b)return;
    e.preventDefault();
    var f=list._hits[+b.getAttribute("data-i")];
    if(!f)return;
    input.value=label(f);
    hide();
  });
  input.addEventListener("blur",function(){setTimeout(hide,180)});
}
bindPlaceSearch(document.getElementById("from"));
bindPlaceSearch(document.getElementById("to"));
