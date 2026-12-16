/* Trac3 shopping data (T3ShopData): EXAMPLE PRICES ONLY until the affiliate feeds are approved (Awin, Webgains, eBay Partner Network).
   Swap this one file for the real feed later: keep the same shape and set example:false. Nothing else needs changing.

   Feed shape (what shop.js reads):
   T3ShopData = {
     example: true|false,          // true shows "Example price" on every price
     updated: "YYYY-MM-DD",
     sellers: { id: {name, kind:"tyre"|"parts"|"ebay", plateUrl?, searchUrl?} },   // plateUrl = seller's own reg/plate check
     offers: [ {
       id, seller,                  // seller id from sellers
       src: "retailer"|"ebay",      // eBay listings are always shown in their own section, never ranked with retailers
       part: "tyres"|"oil"|"oilfilter"|...,   // see PARTS in shop.js
       brand, title, partNo?,       // brand decides the tier (data/shop-brands.js)
       cond: "new"|"used",
       price,                       // GBP inc VAT, each (tyres: each, fitted; oil: one 5 litre pack)
       rimPrice?: {"16":..,"17":..} // tyres only: real feed gives price per size; examples scale from price (16 inch)
       visc?, specs?[],             // oil only, e.g. "5W-30", ["VW 504.00","ACEA C3"]
       post?,                       // postage for the order (0 = free)
       multi?: {qty, pct|off},      // multi-buy, e.g. {qty:4,pct:10} = 10% off 4 or more
       code?, codePct?|codeOff?,    // voucher code and what it takes off (already counted in the total shown)
       url                          // affiliate (tracked) link
     } ],
     variants(car) -> [{id,label}]  // likely variants for the "Confirm your car" step (real version: eBay's UK car list)
   } */
(function(root){
  "use strict";
  var S={
    blackcircles:{name:"Blackcircles",kind:"tyre",searchUrl:"https://www.blackcircles.com/"},
    tyreshopper:{name:"Tyre Shopper",kind:"tyre",searchUrl:"https://www.tyreshopper.co.uk/"},
    tirendo:{name:"Tirendo",kind:"tyre",searchUrl:"https://www.tirendo.co.uk/"},
    asdatyres:{name:"Asda Tyres",kind:"tyre",searchUrl:"https://www.asdatyres.co.uk/"},
    ecp:{name:"Euro Car Parts",kind:"parts",searchUrl:"https://www.eurocarparts.com/",plateUrl:"https://www.eurocarparts.com/"},
    gsf:{name:"GSF Car Parts",kind:"parts",searchUrl:"https://www.gsfcarparts.com/",plateUrl:"https://www.gsfcarparts.com/"},
    autodoc:{name:"Autodoc",kind:"parts",searchUrl:"https://www.autodoc.co.uk/",plateUrl:"https://www.autodoc.co.uk/"},
    ebay:{name:"eBay",kind:"ebay",searchUrl:"https://www.ebay.co.uk/sch/i.html?_nkw="}
  };
  /* Retailer deals (example): code and percentage, postage */
  var DEAL={ecp:{code:"EXAMPLE20",codePct:20,post:0},gsf:{code:"EXAMPLE10",codePct:10,post:0},autodoc:{post:5.95}};
  var O=[], n=0;
  function add(o){ o.id=o.id||("x"+(++n)); O.push(o); }
  function q(s){ return encodeURIComponent(s).replace(/%20/g,"+"); }

  /* Tyres: price each, fitted, for a 16 inch tyre */
  [["blackcircles","Davanti","DX640",52,{code:"EXAMPLE5",codeOff:5}],["blackcircles","Hankook","Ventus Prime 4",74,{}],["blackcircles","Michelin","Primacy 4+",104,{code:"EXAMPLE5",codeOff:5}],
   ["tyreshopper","Landsail","LS388",49,{multi:{qty:4,pct:10}}],["tyreshopper","Falken","Ziex ZE310",71,{multi:{qty:4,pct:10}}],["tyreshopper","Continental","PremiumContact 7",109,{multi:{qty:4,pct:10}}],
   ["tirendo","Linglong","Comfort Master",47,{post:0}],["tirendo","Kumho","Ecsta HS52",69,{}],["tirendo","Pirelli","Cinturato P7",101,{code:"EXAMPLE8",codePct:8}],
   ["asdatyres","Powertrac","Adamas H/P",45,{}],["asdatyres","Nexen","N'Fera Primus",66,{multi:{qty:2,off:10}}],["asdatyres","Goodyear","EfficientGrip Perf. 2",99,{}]
  ].forEach(function(r){ var o={seller:r[0],src:"retailer",part:"tyres",brand:r[1],title:r[2],cond:"new",price:r[3],post:0,url:S[r[0]].searchUrl}; for(var k in r[4]) o[k]=r[4][k]; add(o); });

  /* Engine oil: one 5 litre pack */
  var OIL=[["Castrol","EDGE 5W-30 LL","5W-30",["VW 504.00","VW 507.00","ACEA C3","BMW LL-04"],52],
    ["Mobil 1","ESP 5W-30","5W-30",["VW 504.00","VW 507.00","ACEA C3","MB 229.51","BMW LL-04"],49],
    ["Comma","Xtech 5W-30","5W-30",["VW 504.00","VW 507.00","ACEA C3","MB 229.51"],34],
    ["Triple QX","Fully Syn C3 5W-30","5W-30",["VW 504.00","VW 507.00","ACEA C3"],24],
    ["Castrol","Magnatec 5W-30 A5","5W-30",["Ford WSS-M2C913-D","ACEA A5/B5"],38],
    ["Comma","Eco-F 5W-20","5W-20",["Ford WSS-M2C948-B","ACEA A1/B1"],30],
    ["Shell","Helix Ultra 5W-40","5W-40",["VW 502.00","VW 505.00","ACEA A3/B4","MB 229.5"],44],
    ["Millers","XF Longlife 5W-40","5W-40",["VW 502.00","VW 505.00","ACEA A3/B4","MB 229.5"],33],
    ["Granville","Fully Syn 5W-40","5W-40",["VW 502.00","VW 505.00","ACEA A3/B4"],23],
    ["Mobil 1","FS 0W-30","0W-30",["ACEA C2","PSA B71 2312"],55],["Comma","Eco-P 0W-30","0W-30",["ACEA C2","PSA B71 2312"],37],
    ["Castrol","GTX 10W-40","10W-40",["ACEA A3/B4"],29],["Triple QX","Semi Syn 10W-40","10W-40",["ACEA A3/B4"],18]];
  OIL.forEach(function(p){ ["ecp","gsf","autodoc"].forEach(function(s,i){ var d=DEAL[s]; add({seller:s,src:"retailer",part:"oil",brand:p[0],title:p[1]+" 5L",visc:p[2],specs:p[3],cond:"new",
    price:Math.round(p[4]*[1.25,1.15,0.98][i]*100)/100-0.01,post:d.post,code:d.code,codePct:d.codePct,url:S[s].searchUrl+"search?q="+q(p[0]+" "+p[1])}); }); });

  /* Parts: [part, brand, partNo, base price]. Retailers list price is higher, codes bring it down; Autodoc cheap but has postage. */
  var P=[["oilfilter","Mann","HU 719/7x",11],["oilfilter","Bosch","F 026 407 095",10],["oilfilter","Blue Print","ADV182108",7],["oilfilter","Ridex","7O0110",4],
    ["airfilter","Mann","C 35 154",18],["airfilter","Mahle","LX 1006/1D",17],["airfilter","Purflux","A1278",12],["airfilter","Stark","SKAF-0060012",7],
    ["cabin","Bosch","1 987 432 097",14],["cabin","Comline","EKF161",9],["cabin","Ridex","424I0045",5],
    ["fuelfilter","Mann","WK 69/2",22],["fuelfilter","Delphi","HDF924E",15],["fuelfilter","Mapco","63854",8],
    ["plugs","NGK","BKR6EQUP (set of 4)",32],["plugs","Champion","OE205 (set of 4)",20],["plugs","Stark","SKSP-1990057 (set of 4)",11],
    ["fpads","Brembo","P 85 075",42],["fpads","Mintex","MDB2589",28],["fpads","Juratek","JCP1491",14],["fpads","Ridex","402B0123",11],
    ["fdiscs","Brembo","09.A425.11 (pair)",78],["fdiscs","Pagid","50251 (pair)",58],["fdiscs","Stark","SKBD-0020026 (pair)",31],
    ["rpads","TRW","GDB1622",36],["rpads","Mintex","MDB2681",24],["rpads","Juratek","JCP1622",12],
    ["wipers","Bosch","Aerotwin A863S",28],["wipers","Valeo","Silencio VF863",24],["wipers","Starline","ST SRX6055",9],
    ["bulb","Philips","H7 X-tremeVision (pair)",22],["bulb","Osram","H7 Night Breaker (pair)",19],["bulb","Ring","H7 +130 (pair)",11],["bulb","Powermax","H7 (pair)",5],
    ["batt","Varta","E44 096",118],["batt","Yuasa","YBX5096",95],["batt","Exide","EB740",88],["batt","Powerdrive","096",62],
    ["belt","Gates","KP15559XS kit + water pump",165],["belt","INA","530 0201 30 kit",128],["belt","Dayco","KTB259 kit",96],["belt","Triscan","8647 29022 kit",68],
    ["damp","Bilstein","B4 22-046 (each)",72],["damp","KYB","Excel-G 334834 (each)",54],["damp","Monroe","G7382 (each)",48],["damp","Stark","SKSA-0131 (each)",27]];
  P.forEach(function(p){
    [["ecp",1.4],["gsf",1.25],["autodoc",1.02]].forEach(function(r,i){
      if((p[0]==="batt"||p[0]==="belt")&&r[0]==="autodoc") return;   /* example gaps: no Autodoc match -> "Check on Autodoc" */
      if(i===1&&/fuelfilter|damp/.test(p[0])) return;                /* and no GSF match for these */
      var d=DEAL[r[0]]; add({seller:r[0],src:"retailer",part:p[0],brand:p[1],title:p[1]+" "+p[2],partNo:p[2],cond:"new",price:Math.round(p[3]*r[1]*100)/100-0.01,post:d.post,code:d.code,codePct:d.codePct,url:S[r[0]].searchUrl+"search?q="+q(p[1]+" "+p[2])});
    });
    add({seller:"ebay",src:"ebay",part:p[0],brand:p[1],title:p[1]+" "+p[2],partNo:p[2],cond:"new",price:Math.round(p[3]*0.95*100)/100-0.01,post:p[3]>60?0:2.99,url:S.ebay.searchUrl+q(p[1]+" "+p[2])});
    if(!/oilfilter|airfilter|cabin|fuelfilter|plugs|wipers|bulb/.test(p[0])) add({seller:"ebay",src:"ebay",part:p[0],brand:p[1],title:p[1]+" "+p[2]+" (used)",partNo:p[2],cond:"used",price:Math.round(p[3]*0.5*100)/100-0.01,post:4.99,url:S.ebay.searchUrl+q(p[1]+" "+p[2]+" used")});
  });

  /* Likely variants from what DVLA gave us (example list; the real one comes from eBay's UK car list). */
  function variants(c){
    c=c||{}; var v=c.ves||{};
    var name=String([c.make,c.model].filter(Boolean).join(" ")||c.name||c.nick||"Your car").trim();
    var cc=+v.cc||parseFloat(String(c.engine||"").replace(/[^0-9.]/g,""))||0; if(cc&&cc<20) cc=cc*1000;
    var L=cc?(Math.round(cc/100)/10).toFixed(1)+" ":"";
    var fuel=String(v.fuel||c.fuel||"").toLowerCase(); fuel=/diesel/.test(fuel)?"diesel":/electric/.test(fuel)?"electric":/hybrid/.test(fuel)?"hybrid":/petrol/.test(fuel)?"petrol":"";
    var y=+v.year||+c.year||0, yrs=y?" ("+(y-2)+"–"+(y+2)+")":"";
    var awd=/audi/i.test(name)?"quattro":/bmw/i.test(name)?"xDrive":/volkswagen|\bvw\b/i.test(name)?"4MOTION":/mitsubishi|volvo|subaru|land rover|toyota|ford/i.test(name)?"4WD":"";
    var base=name+" "+L+(fuel?fuel+" ":"");
    var out=[{id:"m",label:base+"manual"+yrs},{id:"a",label:base+"automatic"+yrs}];
    if(awd){ out.push({id:"m4",label:base+awd+" manual"+yrs}); out.push({id:"a4",label:base+awd+" automatic"+yrs}); }
    return out;
  }
  root.T3ShopData={example:true,updated:"2026-12-16",sellers:S,offers:O,variants:variants};
  if(typeof module!=="undefined"&&module.exports) module.exports=root.T3ShopData;
})(typeof window!=="undefined"?window:globalThis);
