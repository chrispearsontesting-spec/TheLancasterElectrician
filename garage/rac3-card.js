/* rac3 Battle Card on the home screen.
   Tap the rac3 pill at the top of the photo: a Pixel Wave of blue squares sweeps down and turns the screen into the
   Digital Dissolve card back, then the card flips (3D) to the front. Tap the rac3 pill on the card, Android back or Esc to return.
   Reads gt.garage (read only) and Performance runs (gt.driveLog + IndexedDB "driv3-runs"). Never writes storage. */
(function(){
"use strict";
var LOGO="./rac3-logo.svg";
var stage=null, wave=null, open=false, busy=false, pushed=false, timers=[];
var reduce=window.matchMedia&&matchMedia("(prefers-reduced-motion: reduce)").matches;

function garage(){try{var g=JSON.parse(localStorage.getItem("gt.garage")||"null");if(g&&g.cars)return g;}catch(e){}return {i:0,cars:[]};}
function car(){var g=garage();return g.cars[g.i]||g.cars[0]||null;}
function vrn(p){return String(p||"").toUpperCase().replace(/[^A-Z0-9]/g,"");}
function esc(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];});}
function num(v){var n=parseFloat(String(v==null?"":v).replace(/,/g,""));return isFinite(n)&&n>0?n:0;}
function comma(n){return String(n).replace(/\B(?=(\d{3})+(?!\d))/g,",");}
function later(fn,ms){timers.push(setTimeout(fn,ms));}
function clearTimers(){timers.forEach(clearTimeout);timers=[];}

/* ---------- colours ---------- */
var ACC={RED:"#e5484d",BLUE:"#2f7fe0",GREEN:"#2fae63",YELLOW:"#f0d23c",ORANGE:"#f08a2c",GOLD:"#d4af37",PURPLE:"#9a6be0",
 BROWN:"#a0714a",BRONZE:"#c08a4a",SILVER:"#c4c7cc",GREY:"#9aa0a8",GRAY:"#9aa0a8",WHITE:"#f1f1f1",MAROON:"#c2414f",
 BEIGE:"#d8c7a3",CREAM:"#efe4c8",PINK:"#ea7aa8",TURQUOISE:"#2cc0c0",BLACK:"#0061B0"};
function accent(c){
  var k=String((c&&(c.colour||c.color))||"").toUpperCase().trim();
  if(!k) return "#0061B0";
  if(ACC[k]) return ACC[k];
  var words=k.split(/[^A-Z]+/);
  for(var i=words.length-1;i>=0;i--) if(ACC[words[i]]) return ACC[words[i]];
  return "#0061B0";
}

/* ---------- verified 0-60 ---------- */
function ownsRun(plate,c){
  var g=garage(), me=vrn(c.plate), v=vrn(plate);
  if(!me) return true;
  if(v) return v===me;
  var L=""; try{L=vrn(localStorage.getItem("gt.legacyPlate")||"");}catch(e){}
  if(!L){var f=g.cars[0]||{};L=vrn(f.plate);}
  return L===me;
}
function is060(label){return /^0\s*[\u2013\u2014-]\s*60\s*mph$/i.test(String(label||"").trim());}
function logTimes(c){
  var out=[];
  try{ (JSON.parse(localStorage.getItem("gt.driveLog")||"[]")||[]).forEach(function(r){
    if(r&&r.type==="run"&&is060(r.from)&&ownsRun(r.plate,c)){var t=num(r.time||r.to);if(t)out.push(t);}
  }); }catch(e){}
  return out;
}
function dbTimes(c){
  return new Promise(function(ok){
    try{
      if(!window.indexedDB) return ok([]);
      var open_=function(){
        var rq=indexedDB.open("driv3-runs",1), created=false;
        rq.onupgradeneeded=function(){created=true;try{rq.transaction.abort();}catch(e){}};
        rq.onerror=function(){ok([]);};
        rq.onsuccess=function(){
          var d=rq.result;
          if(created||!d.objectStoreNames.contains("runs")){d.close();return ok([]);}
          try{
            var g=d.transaction("runs","readonly").objectStore("runs").getAll();
            g.onsuccess=function(){var out=[];(g.result||[]).forEach(function(r){if(r&&is060(r.label)&&ownsRun(r.plate,c)){var t=num(r.time);if(t)out.push(t);}});d.close();ok(out);};
            g.onerror=function(){d.close();ok([]);};
          }catch(e){d.close();ok([]);}
        };
      };
      if(indexedDB.databases){ indexedDB.databases().then(function(l){ if((l||[]).some(function(x){return x.name==="driv3-runs";})) open_(); else ok([]); }, open_); }
      else open_();
    }catch(e){ ok([]); }
  });
}
function verified(c){
  var official=num(c.s060);
  if(!official) return Promise.resolve(0);
  return dbTimes(c).then(function(db){
    var all=logTimes(c).concat(db); if(!all.length) return 0;
    var best=Math.min.apply(null,all);
    return best<=official?best:0;
  });
}

/* ---------- Digital Dissolve back (same look as the approved mock-up) ---------- */
function drawBack(cv){
  var r=cv.getBoundingClientRect(), dpr=Math.min(window.devicePixelRatio||1,2);
  var W=Math.max(1,Math.round(r.width)), H=Math.max(1,Math.round(r.height));
  cv.width=W*dpr; cv.height=H*dpr;
  var x=cv.getContext("2d"); x.setTransform(dpr,0,0,dpr,0,0);
  x.fillStyle="#0e1117"; x.fillRect(0,0,W,H);
  // subtle carbon weave
  for(var yy=0;yy<H;yy+=8) for(var xx=0;xx<W;xx+=8){
    var odd=((xx/8)+(yy/8))%2===0;
    x.fillStyle=odd?"#131720":"#0b0e13"; x.fillRect(xx,yy,8,8);
  }
  var g=x.createLinearGradient(0,0,W,H); g.addColorStop(0,"rgba(0,0,0,.35)"); g.addColorStop(.5,"rgba(0,0,0,0)");
  x.fillStyle=g; x.fillRect(0,0,W,H);
  var artInfo=[]; // Change 20: look of each back-art square (grid gx,gy), so flip cubes can land on it exactly
  var seed=7, rnd=function(){seed=(seed*16807)%2147483647;return seed/2147483647;};
  var cell=Math.max(12,Math.round(W/27)), gap=2.2, sc=cell/15;
  function px(a,b,w,h){ x.fillRect(a+gap/2*sc,b+gap/2*sc,w-gap*sc,h-gap*sc); }
  for(var gy=0;gy*cell<H;gy++) for(var gx=0;gx*cell<W;gx++){
    var a=gx*cell, b=gy*cell;
    var p=Math.max(0,Math.min(1,(a/W*0.95+b/H*1.05-0.78)/0.9));
    if(p<=0.02){ artInfo.push(null); continue; }
    if(rnd()>p*1.05){ artInfo.push(null); continue; }
    var t=rnd();
    if(t<0.22){ x.strokeStyle="#0061B0"; x.lineWidth=1.2*sc; x.globalAlpha=.5+.5*p;
      x.strokeRect(a+gap/2*sc+.6,b+gap/2*sc+.6,cell-gap*sc-1.2,cell-gap*sc-1.2); artInfo.push({o:1,a:x.globalAlpha}); x.globalAlpha=1; continue; }
    var fill, op;
    if(t<0.34&&p<0.8){ fill="#1c2330"; op=.95; }
    else { fill=p>0.75&&t>0.55?"#2da8ff":(t>0.7?"#0a4f93":"#0061B0"); op=0.35+0.65*Math.min(1,p*1.3)*Math.pow(rnd(),0.4); }
    x.globalAlpha=op; x.fillStyle=fill; px(a,b,cell,cell); artInfo.push({o:0,a:op,f:fill}); x.globalAlpha=1;
  }
  for(var i=0;i<26;i++){
    var sx=Math.floor(rnd()*W/cell)*cell, sy=Math.floor(rnd()*H/cell)*cell, q=(sx/W*0.95+sy/H*1.05-0.78)/0.9;
    if(q>0.1||q<-0.45) continue;
    x.globalAlpha=0.25+rnd()*0.35; x.fillStyle="#0061B0"; px(sx,sy,cell,cell); x.globalAlpha=1;
  }
  var artCols=Math.ceil(W/cell), artRows=Math.ceil(H/cell);
  cv.__art={info:artInfo,cols:artCols,rows:artRows,cell:cell,W:W,H:H,halo:Math.max(W,H)*0.32};
  // dark halo behind the centre logo
  var rg=x.createRadialGradient(W/2,H/2,10,W/2,H/2,Math.max(W,H)*0.32);
  rg.addColorStop(0,"rgba(11,14,20,.94)"); rg.addColorStop(.65,"rgba(11,14,20,.8)"); rg.addColorStop(1,"rgba(11,14,20,0)");
  x.save(); x.translate(W/2,H/2); x.scale(1,0.8); x.translate(-W/2,-H/2); x.fillStyle=rg; x.fillRect(0,0,W,H); x.restore();
}

/* ---------- front ---------- */
function fuelWord(f){f=String(f||"").trim();return f?f.charAt(0).toUpperCase()+f.slice(1).toLowerCase():"";}
function cell(k,v,u,gold){
  var star=gold?'<svg class="r3star" viewBox="0 0 24 24" aria-label="Verified"><path fill="#f5c542" d="M12 2l2.9 6.3 6.9.8-5.1 4.7 1.4 6.8L12 17.2 5.9 20.6l1.4-6.8L2.2 9.1l6.9-.8z"/></svg>':"";
  return '<div class="r3cell'+(gold?" gold":"")+'"><span class="r3k">'+k+'</span><span class="r3v">'+star+'<span class="r3n">'+esc(v)+'</span>'+(u&&v!=="\u2014"?'<span class="r3u">'+u+'</span>':"")+'</span></div>';
}
function fig(v,dec){var n=num(v);if(!n)return "\u2014";return dec?n.toFixed(dec):comma(Math.round(n));}
function fillFront(best){
  var c=car()||{};
  var front=stage.querySelector(".r3front");
  var name=[c.make,c.model].filter(Boolean).join(" ")||c.nick||c.name||"Your car";
  var eng=num(c.engine), bits=[];
  if(eng) bits.push((eng/1000).toFixed(1)+"L");
  if(c.fuel) bits.push(fuelWord(c.fuel));
  var tq=num(c.tq), nm=tq?Math.round(tq/0.737562):0;
  var z=best?best.toFixed(2):fig(c.s060,1);
  var rows=[
    ["Engine",fig(c.engine),"cc","Top speed",fig(c.mph),"mph"],
    ["Power",fig(c.bhp),"bhp","0\u201360 mph",z,"s"],
    ["Torque",nm?comma(nm):"\u2014","Nm","Weight",fig(c.kg),"kg"],
    ["Official mpg",num(c.mpg)?String(Math.round(num(c.mpg)*10)/10):"\u2014","mpg","Tank",fig(c.tank),"L"],
    ["Fuel",c.fuel?esc(fuelWord(c.fuel)):"\u2014","","Year",c.year?esc(c.year):"\u2014",""]
  ];
  var html=rows.map(function(r,i){
    return '<div class="r3tr">'+cell(r[0],r[1],r[2])+'<div class="r3gap"></div>'+cell(r[3],r[4],r[5],i===1&&!!best)+'</div>';
  }).join("");
  var photo=c.photo?'<img alt="" src="'+esc(c.photo)+'">':'<span class="r3nophoto">No photo yet</span>';
  front.style.setProperty("--r3acc",accent(c));
  front.innerHTML='<div class="r3hd"><button type="button" class="r3pill" aria-label="Back to home"><img src="'+LOGO+'" alt="rac3"></button>'+
    '<div class="r3title"><span class="r3name">'+esc(name)+'</span></div></div>'+
    '<div class="r3photo">'+photo+'</div><div class="r3tbl">'+html+'</div>';
  front.querySelector(".r3pill").addEventListener("click",close);
}

/* ---------- stage ---------- */
function build(){
  if(stage) return;
  stage=document.createElement("div"); stage.id="rac3Stage"; stage.hidden=true; stage.setAttribute("role","dialog"); stage.setAttribute("aria-label","rac3 Battle Card");
  stage.innerHTML='<div class="r3flip"><div class="r3face r3back"><canvas class="r3bg"></canvas><div class="r3backMid"><img src="'+LOGO+'" alt="rac3"><i></i><span class="r3bc">BATTLE CARD</span></div></div><div class="r3face r3front"></div></div>';
  document.body.appendChild(stage);
  wave=document.createElement("canvas"); wave.id="rac3Wave"; wave.hidden=true; document.body.appendChild(wave);
}

/* Pixel Dissolve: tiny 10px pixels (9px + 1px gap) pop in one at a time around the rac3 pill, scattering outward and
   downward as a loose speckled cloud (no rows, no hard ring), momentum building until the screen is covered (~2 s).
   Then every pixel flips over on the spot (3D tile flip via width = size * |cos|), changing to a new Trac3 blue each time it
   passes edge-on (~1.05 s, 2 flips, staggered), then one last flip away (~0.6 s) revealing the Digital Dissolve card back.
   Spread: each pixel drawn once onto a persistent layer. Flips: batched by colour, axis-aligned fillRect only. */
var BLUES=["#003566","#004B8D","#0061B0","#197AD2","#3D9BE9","#6EC0FF"];
var SPREAD=2000, FLIP=1050, OUT=600, HEAD=12, THEAD=640;
function ease(u){ return u<.5 ? 2*u*u : 1-Math.pow(-2*u+2,2)/2; }
// rank i -> reveal time: count grows smoothly and almost linearly, speeding up only gently (no slow head then surge)
function revealAt(i,N){
  return SPREAD*Math.pow(N>1?i/(N-1):1,1/1.15);
}
// draw one cube: outlined ones are black with a blue outline (like the card back art) once "outlined" is on
function paintCube(g,k,size,col,outlined){
  if(outlined&&k.ol){ g.fillStyle="#0b0e14"; g.fillRect(k.cx-size/2,k.cy-size/2,size,size);
    g.strokeStyle="#0061B0"; g.lineWidth=k.lw; g.strokeRect(k.cx-size/2+k.lw/2,k.cy-size/2+k.lw/2,size-k.lw,size-k.lw); }
  else { g.fillStyle=col; g.fillRect(k.cx-size/2,k.cy-size/2,size,size); }
}
function pixelWave(done){
  var btn=document.getElementById("rac3Btn"), b=btn?btn.getBoundingClientRect():{left:innerWidth/2,top:40,width:0,height:0};
  var ox=b.left+b.width/2, oy=b.top+b.height/2;
  var dpr=Math.min(window.devicePixelRatio||1,1.5), W=innerWidth, H=innerHeight;
  wave.width=Math.round(W*dpr); wave.height=Math.round(H*dpr); wave.style.width=W+"px"; wave.style.height=H+"px"; wave.hidden=false;
  var x=wave.getContext("2d");
  var lay=document.createElement("canvas"); lay.width=wave.width; lay.height=wave.height;
  var L=lay.getContext("2d"); L.setTransform(dpr,0,0,dpr,0,0);
  // cubes match the pixel squares of the Digital Dissolve back (same formula as drawBack), with a 1px gap
  var cardW=Math.max(1,W-16), artCell=Math.max(12,Math.round(cardW/27)), artSc=artCell/15;
  var S=Math.round((artCell-2.2*artSc)*10)/10, cell=S+1, cols=Math.ceil(W/cell), rows=Math.ceil(H/cell);
  var maxD=Math.hypot(Math.max(ox,W-ox),Math.max(oy,H-oy))||1, cells=[];
  for(var r=0;r<rows;r++) for(var c=0;c<cols;c++){
    var cx=c*cell+cell/2, cy=r*cell+cell/2, dn=Math.hypot(cx-ox,cy-oy)/maxD;
    // loose speckled cloud spreading outward and downward: distance + downward drift + strong random scatter
    var down=Math.max(0,(cy-oy)/H);
    var score=dn*0.45+down*0.15+Math.random()*0.55;
    if(dn<0.05) score*=0.3; // the very closest few sprout right around the rac3 pill
    cells.push({cx:cx,cy:cy,score:score,tie:Math.random(),ci:Math.floor(Math.random()*BLUES.length),
      ph:Math.random(),ph2:Math.random(),fc:1+Math.floor(Math.random()*5),ol:Math.random()<0.18?1:0,lw:1.2*artSc});
  }
  // Change 20: cubes settle onto the back artwork grid in phase 3 (no flip-away), landing exactly on the art
  var bgc=stage.querySelector(".r3bg"), art=bgc&&bgc.__art, AB=art?document.createElement("canvas"):null;
  if(art){
    var br=bgc.getBoundingClientRect(); AB.width=wave.width; AB.height=wave.height;
    var A=AB.getContext("2d"); A.setTransform(dpr,0,0,dpr,0,0); A.drawImage(bgc,br.left,br.top,br.width,br.height);
    var aS=art.cell-2.2*art.cell/15;
    cells.forEach(function(k){
      var gx=Math.floor((k.cx-br.left)/art.cell), gy=Math.floor((k.cy-br.top)/art.cell);
      k.tx=br.left+gx*art.cell+art.cell/2; k.ty=br.top+gy*art.cell+art.cell/2;
      var ai=(gx>=0&&gy>=0&&gx<art.cols&&gy<art.rows)?art.info[gy*art.cols+gx]:null;
      k.ai=ai||null;
      // halo darkening over the art square (same radial halo as drawBack)
      var hx=(k.tx-br.left-art.W/2), hy=(k.ty-br.top-art.H/2)/0.8, hd=Math.hypot(hx,hy)/art.halo;
      k.ha=hd>=1?0:hd<=0.65?0.94-(0.94-0.8)*(hd/0.65):0.8*(1-(hd-0.65)/0.35);
      // colour under a gap/empty spot: the artwork's own pixels there
      if(!ai){ var d=A.getImageData(Math.round(k.tx*dpr),Math.round(k.ty*dpr),1,1).data; k.bg="rgb("+d[0]+","+d[1]+","+d[2]+")"; }
      else if(ai.o){ var d2=A.getImageData(Math.round(k.tx*dpr),Math.round(k.ty*dpr),1,1).data; k.bg="rgb("+d2[0]+","+d2[1]+","+d2[2]+")"; }
    });
  }
  cells.sort(function(p,q){return (p.score-q.score)||(p.tie-q.tie);});
  var N=cells.length;
  cells.forEach(function(k,i){ k.at=revealAt(i,N); });
  var next=0, t0=performance.now(), backShown=false, buckets=[[],[],[],[],[],[]];
  function clearAll(){ x.setTransform(dpr,0,0,dpr,0,0); x.globalAlpha=1; x.clearRect(0,0,W,H); }
  function frame(now){
    var t=now-t0;
    if(t<SPREAD){
      // Phase 1: scattered spread
      while(next<N && cells[next].at<=t){ var k=cells[next++]; paintCube(L,k,S,BLUES[k.ci],false); }
      x.setTransform(1,0,0,1,0,0); x.globalAlpha=1; x.clearRect(0,0,wave.width,wave.height);
      if(t>SPREAD-300){ x.globalAlpha=ease((t-(SPREAD-300))/300); x.fillStyle="#041122"; x.fillRect(0,0,wave.width,wave.height); x.globalAlpha=1; }
      x.drawImage(lay,0,0);
    } else if(t<SPREAD+FLIP){
      // Phase 2: flip over on the spot, new blue each time a pixel passes edge-on
      if(!backShown){ backShown=true; while(next<N){ var kk=cells[next++]; paintCube(L,kk,S,BLUES[kk.ci],false); } }
      clearAll();
      var u=(t-SPREAD)/FLIP, bk;
      // backing fades in over the last 300 ms of the spread (below), so it is already solid here: no flash of the home screen
      x.globalAlpha=1; x.fillStyle="#041122"; x.fillRect(0,0,W,H);
      for(bk=0;bk<6;bk++) buckets[bk].length=0;
      for(var i=0;i<N;i++){
        var q=cells[i];
        // staggered start: each pixel begins its flips a little later; 2 flips over the phase
        var lu=Math.max(0,Math.min(1,(u-q.ph*0.3)/0.7));
        var ang=ease(lu)*2*Math.PI; // 2 flips: edge-on at PI/2 and 3PI/2
        q.sx=Math.abs(Math.cos(ang));
        var flips=Math.floor(ang/Math.PI+0.5); // passes through edge-on at PI/2, 3PI/2, ...
        q.flips=flips; q.col=(q.ci+flips)%6;
        buckets[q.col].push(q);
      }
      x.globalAlpha=1;
      for(bk=0;bk<6;bk++){
        x.fillStyle=BLUES[bk];
        var arr=buckets[bk];
        for(var j=0;j<arr.length;j++){ var p=arr[j], w=S*p.sx; if(w<=0.3) continue;
          // outlined cubes turn black with a blue outline after their first edge-on pass
          if(p.ol&&p.flips>=1){ x.fillStyle="#0b0e14"; x.fillRect(p.cx-w/2,p.cy-S/2,w,S);
            if(w>p.lw*2){ x.strokeStyle="#0061B0"; x.lineWidth=p.lw; x.strokeRect(p.cx-w/2+p.lw/2,p.cy-S/2+p.lw/2,w-p.lw,S-p.lw); }
            x.fillStyle=BLUES[bk]; }
          else x.fillRect(p.cx-w/2,p.cy-S/2,w,S); }
      }
    } else {
      // Phase 3 (Change 20): cubes glide onto the back artwork grid, turn into the artwork's own squares and fade
      // their difference away, so the last frame is exactly the Digital Dissolve card back: no pop
      if(stage.style.opacity!=="1"){ stage.style.transition="none"; stage.style.opacity="1"; }
      clearAll();
      var v=Math.min(1,(t-SPREAD-FLIP)/OUT);
      if(!art){ x.globalAlpha=1-ease(v); x.fillStyle="#041122"; x.fillRect(0,0,W,H); }
      else {
        var e=ease(v), fd=ease(Math.max(0,(v-0.55)/0.45)); // settle first, then dissolve the backing + outside cubes
        // backing: #041122 -> artwork, fading with fd (outside the card the artwork copy is transparent -> stage colour)
        x.drawImage(AB,0,0,W,H); x.globalAlpha=1-fd; x.fillStyle="#041122"; x.fillRect(0,0,W,H);
        for(var m=0;m<N;m++){
          var z=cells[m], px0=z.cx+(z.tx-z.cx)*e, py0=z.cy+(z.ty-z.cy)*e, sz=S+(aS-S)*e;
          var ai=z.ai, X0=px0-sz/2, Y0=py0-sz/2;
          if(!ai){
            // no square in the art here: cube fades into the artwork background
            var al0=1-e; if(al0<=0.01) continue;
            x.globalAlpha=al0*(z.ol?1:1); x.fillStyle=z.ol?"#0b0e14":BLUES[z.col===undefined?z.ci:z.col]; x.fillRect(X0,Y0,sz,sz);
            if(z.ol){ x.strokeStyle="#0061B0"; x.lineWidth=z.lw; x.strokeRect(X0+z.lw/2,Y0+z.lw/2,sz-z.lw,sz-z.lw); }
            continue;
          }
          // start look (end of phase 2)
          x.globalAlpha=1; x.fillStyle=z.ol?"#0b0e14":BLUES[z.col===undefined?z.ci:z.col]; x.fillRect(X0,Y0,sz,sz);
          if(z.ol){ x.strokeStyle="#0061B0"; x.lineWidth=z.lw; x.strokeRect(X0+z.lw/2,Y0+z.lw/2,sz-z.lw,sz-z.lw); }
          // artwork look fades in on top
          if(ai.o){
            if(e>0){ x.globalAlpha=e; x.fillStyle=z.bg; x.fillRect(X0,Y0,sz,sz);
              x.strokeStyle="#0061B0"; x.lineWidth=z.lw; var ins=(0.6+z.lw/2); x.globalAlpha=e*ai.a; x.strokeRect(X0+ins,Y0+ins,sz-2*ins,sz-2*ins); }
          } else if(e>0){ x.globalAlpha=e*ai.a; x.fillStyle=ai.f; x.fillRect(X0,Y0,sz,sz);
            if(z.ha>0.01){ x.globalAlpha=e*z.ha; x.fillStyle="#0b0e14"; x.fillRect(X0,Y0,sz,sz); } }
        }
        x.globalAlpha=1;
        // logo + "BATTLE CARD" sit under the wave: let the settled artwork dissolve away over the last 30% so they fade in smoothly
        wave.style.opacity=String(1-ease(Math.max(0,(v-0.7)/0.3)));
      }
      x.globalAlpha=1;
    }
    if(t<SPREAD+FLIP+OUT && open) requestAnimationFrame(frame);
    else { clearAll(); wave.style.opacity=""; wave.hidden=true; stage.style.transition=""; stage.style.opacity="1"; done(); }
  }
  requestAnimationFrame(frame);
}

function showStage(){
  build();
  stage.hidden=false;
  var flip=stage.querySelector(".r3flip");
  flip.style.transition="none"; flip.classList.remove("front");
  void flip.offsetWidth; flip.style.transition="";
  drawBack(stage.querySelector(".r3bg"));
  fillFront(0);
  var c=car();
  if(c) verified(c).then(function(best){ if(open&&best) fillFront(best); });
}

function openCard(){
  if(open||busy||!car()) return;
  open=true; busy=true;
  showStage();
  if(!reduce){ stage.style.transition="none"; stage.style.opacity="0"; } // home stays visible while pixels trickle in
  try{ history.pushState({rac3:1},""); pushed=true; }catch(e){}
  if(reduce){
    stage.querySelector(".r3flip").classList.add("front"); busy=false; return;
  }
  // card back sits under the wave; once the wave has covered the screen the home screen is hidden behind it
  pixelWave(function(){
    if(!open) return;
    later(function(){ if(!open) return; stage.querySelector(".r3flip").classList.add("front"); later(function(){busy=false;},920); },2500); // hold the Digital Dissolve back ~2.5 s
  });
}

function finish(){
  open=false; busy=false; clearTimers();
  if(stage){ stage.hidden=true; stage.querySelector(".r3flip").classList.remove("front"); }
  if(wave) wave.hidden=true;
}
function close(fromPop){
  if(!open) return;
  if(pushed&&fromPop!==true){ pushed=false; try{ history.back(); }catch(e){} }
  pushed=false;
  if(reduce||!stage){ finish(); return; }
  busy=true;
  var flip=stage.querySelector(".r3flip");
  flip.classList.remove("front");
  later(function(){
    // fade the back away
    stage.style.transition="opacity .22s"; stage.style.opacity="0";
    later(function(){ stage.style.transition=""; stage.style.opacity=""; finish(); },230);
  },900);
}
window.addEventListener("popstate",function(){ if(open){ pushed=false; close(true); } });
document.addEventListener("keydown",function(e){ if(e.key==="Escape"&&open) close(); });

function addBtn(){
  var wrap=document.querySelector("#pgLive .heroWrap")||document.querySelector(".heroWrap");
  if(!wrap||document.getElementById("rac3Btn")) return;
  var b=document.createElement("button"); b.type="button"; b.id="rac3Btn"; b.setAttribute("aria-label","rac3 Battle Card"); b.title="rac3 Battle Card";
  b.innerHTML='<img src="'+LOGO+'" alt="rac3">';
  b.addEventListener("click",openCard);
  wrap.appendChild(b);
  var sync=function(){ b.hidden=document.body.classList.contains("noCars"); };
  sync(); new MutationObserver(sync).observe(document.body,{attributes:true,attributeFilter:["class"]});
}
if(document.readyState==="loading") document.addEventListener("DOMContentLoaded",addBtn); else addBtn();
window.Rac3Card={open:openCard,close:close,accent:accent};
})();
