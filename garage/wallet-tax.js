/* Trac3 Wallet > Financial > Tax export: UK tax year, claim method, odometer per car and year,
   live summary, accountant CSVs (receipts/invoices and business journeys) and a printable summary.
   Settings per car: gt.taxYear.<carId> = {method:"simple"|"actual", years:{"2026":{start,end}}}. */
(function(){
  "use strict";
  var R=window.D3Receipts, Store=window.D3WalletStore, year=null;
  function key(api){ return "gt.taxYear."+Store.carId(api.car()); }
  function prefs(api){ var p=api.rd(key(api),{}); if(!p||typeof p!=="object") p={}; p.years=p.years||{}; p.method=p.method==="actual"?"actual":"simple"; return p; }
  function savePrefs(api,p){ try{ localStorage.setItem(key(api),JSON.stringify(p)); }catch(e){} }
  function g_multi(api){ var g=api.rd("gt.garage",{})||{}; return (g.cars||[]).length>1; }
  function n1(v){ v=+v||0; return (Math.round(v*10)/10).toLocaleString("en-GB"); }
  function n0(v){ return Math.round(+v||0).toLocaleString("en-GB"); }
  function data(api){
    if(year==null) year=R.taxYearOf(Date.now());
    var rg=R.taxYearRange(year), c=api.car(), p=prefs(api), odo=p.years[year]||{};
    var docs=api.docs().filter(function(d){ if(d.slot!=="receipt"&&d.slot!=="invoice") return false; var w=R.whenOf(d); return w>=rg.from&&w<rg.to; });
    var tags=api.rd("gt.journeyTags",{});
    var js=R.forCar(api.rd("gt.driveLog",[]),c&&c.plate).filter(function(j){ return j.when>=rg.from&&j.when<rg.to; }).sort(function(a,b){ return a.when-b.when; });
    var biz=js.filter(function(j){ return (tags[j.id]||{}).biz; });
    var bizMiles=biz.reduce(function(s,j){ return s+(+j.miles||0); },0);
    var g=api.rd("gt.garage",{})||{};
    var al=R.allowanceSplit({year:year,log:api.rd("gt.driveLog",[]),tags:tags,cars:g.cars||[],plate:c&&c.plate});
    var total=(+odo.end>+odo.start&&+odo.start>=0)?(+odo.end- +odo.start):0;
    var cats={}, spend=0, vat=0, todo=0;
    docs.forEach(function(d){ var t=R.num(d.total)||0, c2=R.categoryOf(d); cats[c2]=(cats[c2]||0)+t; spend+=t; vat+=R.num(d.vat)||0; if(!d.checked) todo++; });
    return {al:al,rg:rg,p:p,odo:odo,docs:docs,tags:tags,biz:biz,bizMiles:bizMiles,total:total,pct:total?Math.min(100,bizMiles/total*100):0,cats:cats,spend:spend,vat:vat,todo:todo};
  }
  function row(k,v,cls){ return '<div class="wgRow'+(cls?" "+cls:"")+'"><span>'+k+'</span><b>'+v+'</b></div>'; }
  function html(api){
    var d=data(api), e=api.esc, m=api.money, cur=R.taxYearOf(Date.now()), simple=d.p.method==="simple", alb=d.al;
    var h=api.head("Tax export");
    h+='<div class="wgNoPrint"><label class="wgLab" for="wgYear">Tax year</label><select id="wgYear">'+[cur,cur-1].map(function(y){ return '<option value="'+y+'"'+(y===year?" selected":"")+'>'+e(R.taxYearLabel(y))+'</option>'; }).join("")+'</select>'+
      '<div class="wgSeg" role="radiogroup" aria-label="Claim method"><button type="button" role="radio" data-m="simple" aria-checked="'+simple+'">Simplified mileage ('+(alb.bike?alb.rates.bike+"p":alb.rates.first+"p / "+alb.rates.after+"p")+')</button>'+
      '<button type="button" role="radio" data-m="actual" aria-checked="'+(!simple)+'">Actual vehicle costs</button></div>'+
      '<div class="wgOdo"><div><label class="wgLab" for="wgOdoS">Odometer at start</label><input id="wgOdoS" type="number" inputmode="numeric" min="0" value="'+e(d.odo.start||"")+'" placeholder="miles"/></div>'+
      '<div><label class="wgLab" for="wgOdoE">Odometer at end</label><input id="wgOdoE" type="number" inputmode="numeric" min="0" value="'+e(d.odo.end||"")+'" placeholder="miles"/></div></div></div>';
    h+='<section class="wgSum"><h2 class="wgMonth">'+e(R.taxYearLabel(year))+'</h2><div class="wgInfo">'+
      row("Total miles",d.total?n0(d.total)+" mi":"Add odometer")+
      row("Business miles",d.bizMiles.toFixed(1)+" mi"+(d.total?" ("+d.pct.toFixed(0)+"%)":""));
    if(simple){
      var al=d.al;
      if(al.bike) h+=row("Motorcycle: "+n1(al.bikeMiles)+" mi × "+al.rates.bike+"p",m(al.amount));
      else {
        if(al.first>0||!al.after) h+=row(n1(al.first)+" mi × "+al.rates.first+"p",m(al.firstAmt));
        if(al.after>0) h+=row(n1(al.after)+" mi × "+al.rates.after+"p",m(al.afterAmt));
      }
      h+=row("Mileage allowance",m(al.amount),"hi");
      if(!al.bike&&al.cross) h+='<p class="wgSwap">Rate changed to '+al.rates.after+'p after '+n0(R.THRESHOLD)+' business miles on '+e(api.fmtDay(al.cross.when))+'</p>';
      else if(!al.bike&&al.allMiles>0&&al.left>0) h+='<p class="wgNote">'+n1(al.left)+' mi until '+al.rates.after+'p</p>';
      if(!al.bike&&(g_multi(api))) h+='<p class="wgNote">'+n0(R.THRESHOLD)+' business miles counted across all your cars</p>';
      h+=(d.cats["Parking & tolls"]?row("Parking &amp; tolls (on top)",m(d.cats["Parking & tolls"])):"");
    }
    else h+=row("Business share of costs",d.total?m(d.spend*d.pct/100):"Add odometer","hi");
    h+='</div><div class="wgInfo">';
    R.CATS.forEach(function(c){ if(d.cats[c]) h+=row(e(c),m(d.cats[c])); });
    h+=row("Total spend",m(d.spend),"hi")+row("Total VAT",m(d.vat))+(d.todo?row("Need checking",String(d.todo),"warn"):row("Need checking","0"))+'</div></section>';
    h+='<div class="wgNoPrint"><button class="btn wide" type="button" data-t="csv" data-ico="save">Download CSV</button>'+
      '<button class="btn wide" type="button" data-t="jcsv" data-ico="map">Business journeys CSV</button>'+
      '<button class="btn wide" type="button" data-t="print" data-ico="doc">Print / Save summary</button></div>'+
      '<p class="wgNote">Record-keeping helper only — check with your accountant before filing.</p>';
    return h;
  }
  function saveFile(name,text){
    text="\ufeff"+text; /* BOM so spreadsheet apps read £ correctly */
    var f=null; try{ f=new File([text],name,{type:"text/csv"}); }catch(e){}
    if(f&&navigator.canShare&&navigator.canShare({files:[f]})){ navigator.share({files:[f],title:name}).catch(function(){}); return; }
    var a=document.createElement("a"); a.href=URL.createObjectURL(new Blob([text],{type:"text/csv"})); a.download=name;
    document.body.appendChild(a); a.click(); setTimeout(function(){ URL.revokeObjectURL(a.href); a.remove(); },1000);
  }
  function bind(page,api){
    var p=prefs(api);
    page.querySelector("#wgYear").onchange=function(){ year=+this.value; api.rerender(); };
    page.querySelectorAll("[data-m]").forEach(function(b){ b.onclick=function(){ p.method=b.getAttribute("data-m"); savePrefs(api,p); api.rerender(); }; });
    function odo(){ var y=p.years[year]||{}; y.start=page.querySelector("#wgOdoS").value; y.end=page.querySelector("#wgOdoE").value; p.years[year]=y; savePrefs(api,p); api.rerender(); }
    page.querySelector("#wgOdoS").onchange=odo; page.querySelector("#wgOdoE").onchange=odo;
    var tag=(Store.vrn(api.car())||"car")+"-"+year+"-"+String((year+1)%100).padStart(2,"0");
    page.querySelector('[data-t="csv"]').onclick=function(){ saveFile("trac3-receipts-"+tag+".csv",R.receiptsCsv(data(api).docs)); };
    page.querySelector('[data-t="jcsv"]').onclick=function(){ var d=data(api); saveFile("trac3-business-journeys-"+tag+".csv",R.journeysCsv(d.biz,d.tags,d.al.bike?null:d.al.marks)); };
    page.querySelector('[data-t="print"]').onclick=function(){ try{ window.print(); }catch(e){} };
  }
  window.D3WalletTax={html:html,bind:bind,data:data};
})();
