/* Trac3 Deals feed (T3DealsFeed): TEST FEED with indicative UK prices, NOT live quotes.
   Built so a daily/weekly Cloudflare Worker can replace this one file (or serve the same JSON at /deals-feed.json) with no UI changes.
   Shape:
   { label, example:true, updated, weekOf,
     tyres: { weeklyBest:{id, whyBest}, dailyBest:{ budget:{id,whyBest}, midrange:{}, highend:{}, offroad:{} },
              deals:[ {id, provider, brand, model, size, category:"budget"|"midrange"|"highend"|"offroad", price, typical, fitted:bool, wet?, fuel?, url, whyBest} ] },
     parts: { weeklyBest:{id, whyBest}, dailyBest:{ oil:{}, filters:{}, brakes:{}, wipers:{}, batteries:{}, bulbs:{} },
              deals:[ {id, provider, category:"oil"|"filters"|"brakes"|"wipers"|"batteries"|"bulbs", tier?:"budget"|"midrange"|"highend",
                       brand, title, spec, grade?, tags[], price, typical, url, whyBest} ] } }
   price/typical = GBP inc VAT: tyres each (fitted where noted), oil one 5 litre pack, parts as sold.
   url = the retailer's own page; deals.js passes it through T3Affiliate.buildReferralUrl(). */
(function(root){
  "use strict";
  var F={
    label:"Test feed · indicative UK prices",
    example:true,
    updated:"2026-12-24",
    weekOf:"2026-12-21",
    tyres:{
      weeklyBest:{id:"t06", whyBest:"Top-rated mid-range tyre, £13 under its usual price, fitted."},
      dailyBest:{
        budget:{id:"t02", whyBest:"£9 under its usual price and a solid wet-grip B rating."},
        midrange:{id:"t06", whyBest:"Best wet grip in mid-range today, £13 below typical."},
        highend:{id:"t10", whyBest:"A-rated wet grip and £16 off the usual price, fitted."},
        offroad:{id:"t14", whyBest:"Proven all-terrain tyre for £20 less than usual, fitted."}
      },
      deals:[]
    },
    parts:{
      weeklyBest:{id:"p02", whyBest:"Trusted mid-range 5W-30, 5 litres, £7 under its usual price."},
      dailyBest:{
        oil:{id:"p02", whyBest:"Meets most VW, BMW and Mercedes specs, £7 below typical."},
        filters:{id:"p12", whyBest:"Bosch quality oil filter for £3 less than usual."},
        brakes:{id:"p18", whyBest:"Brembo front pads, £9 under the usual price."},
        wipers:{id:"p21", whyBest:"Bosch Aerotwin pair, £6 off and free delivery."},
        batteries:{id:"p23", whyBest:"Yuasa 4-year battery, £15 under typical."},
        bulbs:{id:"p26", whyBest:"Osram Night Breaker pair, 150% brighter, £4 off."}
      },
      deals:[]
    }
  };
  function q(s){ return encodeURIComponent(s); }
  function tslug(size,sep){ var m=/(\d{3})\/(\d{2,3}) R(\d{2})/.exec(size); return m[1]+sep+m[2]+sep+(sep==="-"?"r":"")+m[3]; }
  function tyreUrl(p,size){
    if(p==="blackcircles") return "https://www.blackcircles.com/tyres/"+tslug(size,"-");
    if(p==="national") return "https://www.national.co.uk/tyres-search/"+tslug(size,"-").replace(/-r/,"-");
    if(p==="mytyres"){ var m=/(\d{3})\/(\d{2,3}) R(\d{2})/.exec(size); return "https://www.mytyres.co.uk/search?width="+m[1]+"&profile="+m[2]+"&size="+m[3]; }
    if(p==="asdatyres") return "https://www.asdatyres.co.uk/tyre-sizes/"+tslug(size,"-").replace(/-r/,"-");
    return "https://www.halfords.com/search?q="+q(size+" tyres");
  }
  /* [provider, brand, model, category, price16, typical16, wet, fuel, fitted] : price for a 16 inch tyre */
  var TB=[
    ["asdatyres","Powertrac","Adamas H/P","budget",45,49,"C","E",true],
    ["blackcircles","Davanti","DX640","budget",48,57,"B","C",true],
    ["national","Avon","ZV7","budget",54,58,"B","C",true],
    ["halfords","Landsail","LS388","budget",46,50,"C","C",true],
    ["asdatyres","Nexen","N'Fera Primus","midrange",66,71,"B","B",true],
    ["blackcircles","Hankook","Ventus Prime 4","midrange",71,84,"A","B",true],
    ["mytyres","Kumho","Ecsta HS52","midrange",69,74,"A","B",true],
    ["halfords","Falken","Ziex ZE310","midrange",70,73,"A","C",true],
    ["national","Goodyear","EfficientGrip Performance 2","midrange",88,92,"A","A",true],
    ["blackcircles","Michelin","Primacy 4+","highend",102,118,"A","B",true],
    ["asdatyres","Continental","PremiumContact 7","highend",106,112,"A","B",true],
    ["mytyres","Pirelli","Cinturato P7","highend",99,104,"A","B",true],
    ["halfords","Bridgestone","Turanza 6","highend",104,109,"A","A",true],
    ["halfords","General Tire","Grabber AT3","offroad",118,136,"B","C",true],
    ["national","BFGoodrich","All-Terrain T/A KO2","offroad",142,149,"C","D",true],
    ["blackcircles","Falken","Wildpeak A/T AT3WA","offroad",126,131,"B","C",true],
    ["mytyres","Cooper","Discoverer AT3 4S","offroad",121,127,"B","D",true]
  ];
  var SIZES=[["205/55 R16",16],["225/45 R17",17],["225/40 R18",18],["235/60 R18",18],["245/65 R17",17]], n=0;
  SIZES.forEach(function(s){
    var k=1+0.14*(s[1]-16)+(s[0]==="245/65 R17"?0.12:0)+(s[0]==="235/60 R18"?0.05:0);
    TB.forEach(function(t){
      if(t[3]==="offroad" && s[1]<17) return;
      var price=Math.round(t[4]*k)-0.01, typical=Math.round(t[5]*k)-0.01;
      F.tyres.deals.push({id:"t"+(++n<10?"0":"")+n, provider:t[0], brand:t[1], model:t[2], size:s[0], category:t[3],
        price:price, typical:typical, fitted:t[8], wet:t[6], fuel:t[7], url:tyreUrl(t[0],s[0]),
        whyBest:"£"+(typical-price).toFixed(0)+" under its usual price"+(t[6]==="A"?", A-rated wet grip":"")+(t[8]?", fitted":"")+"."});
    });
  });
  /* The headline picks point at 205/55 R16 listings of that product; other sizes show the same product scaled. */
  function findTyre(brand,model){ for(var i=0;i<F.tyres.deals.length;i++){ var d=F.tyres.deals[i]; if(d.brand===brand&&d.model===model&&d.size==="205/55 R16") return d.id; } return null; }
  function findOff(brand,model){ for(var i=0;i<F.tyres.deals.length;i++){ var d=F.tyres.deals[i]; if(d.brand===brand&&d.model===model) return d.id; } return null; }
  F.tyres.weeklyBest.id=findTyre("Hankook","Ventus Prime 4");
  F.tyres.dailyBest.budget.id=findTyre("Davanti","DX640");
  F.tyres.dailyBest.midrange.id=findTyre("Hankook","Ventus Prime 4");
  F.tyres.dailyBest.highend.id=findTyre("Michelin","Primacy 4+");
  F.tyres.dailyBest.offroad.id=findOff("General Tire","Grabber AT3");

  function partUrl(p,term){
    if(p==="halfords") return "https://www.halfords.com/search?q="+q(term);
    if(p==="amazon") return "https://www.amazon.co.uk/s?k="+q(term);
    if(p==="opieoils") return "https://www.opieoils.co.uk/search.aspx?search="+q(term);
    if(p==="ecp") return "https://www.eurocarparts.com/search?query="+q(term);
    if(p==="cp4l") return "https://www.carparts4less.co.uk/search?query="+q(term);
    return "https://www.gsfcarparts.com/catalogsearch/result/?q="+q(term);
  }
  /* [provider, category, tier, brand, title, spec, grade, price, typical, whyBest] */
  var PB=[
    ["amazon","oil","budget","Comma","Comma X-Flow 5W-30 5L","ACEA A3/B4","5W-30",21.99,24.99,"Budget 5W-30 from a known UK brand, £3 off."],
    ["opieoils","oil","midrange","Castrol","Castrol EDGE 5W-30 LL 5L","VW 504.00/507.00","5W-30",36.99,43.99,"Long-life VW spec, £7 below typical."],
    ["ecp","oil","midrange","Mobil","Mobil 1 ESP 5W-30 5L","ACEA C3, MB 229.51","5W-30",38.49,42.00,"Low-ash C3 oil for modern diesels, £3.51 off."],
    ["gsf","oil","highend","Motul","Motul 8100 X-cess 5W-40 5L","ACEA A3/B4","5W-40",44.99,49.99,"High-end fully synthetic, £5 under usual."],
    ["opieoils","oil","midrange","Millers","Millers XF Longlife 5W-40 5L","ACEA A3/B4, VW 502.00","5W-40",33.99,37.99,"UK-blended, £4 off today."],
    ["halfords","oil","budget","Halfords","Halfords Advanced 5W-40 5L","ACEA A3/B4","5W-40",24.00,28.00,"£4 off and collect in store today."],
    ["amazon","oil","highend","Shell","Shell Helix Ultra 5W-40 5L","ACEA A3/B4, BMW LL-01","5W-40",39.99,45.99,"Premium oil, £6 under typical."],
    ["opieoils","oil","midrange","Fuchs","Fuchs Titan GT1 0W-20 5L","ACEA C5","0W-20",41.99,45.99,"Low-viscosity C5 for newer engines, £4 off."],
    ["ecp","oil","budget","Comma","Comma Eco-FE 0W-20 5L","ACEA C5","0W-20",26.99,29.99,"Budget 0W-20, £3 off."],
    ["opieoils","oil","highend","Liqui Moly","Liqui Moly Top Tec 4200 0W-30 5L","VW 504.00/507.00","0W-30",47.99,52.99,"Top-rated long-life oil, £5 off."],
    ["gsf","oil","midrange","Castrol","Castrol EDGE 0W-30 5L","ACEA C2","0W-30",37.49,40.99,"£3.50 off a trusted C2 oil."],
    ["halfords","filters","midrange","Bosch","Bosch oil filter","Fits most 1.6–2.0 petrol","",8.99,11.99,"Bosch quality, £3 less than usual."],
    ["ecp","filters","budget","Blueprint","Blueprint oil filter","Budget replacement","",4.99,6.49,"Cheapest reliable oil filter today."],
    ["gsf","filters","midrange","Mann","Mann air filter","OE-supplier brand","",12.49,14.99,"OE-supplier brand, £2.50 off."],
    ["amazon","filters","midrange","Bosch","Bosch cabin filter (activated carbon)","Traps pollen and odours","",13.99,17.99,"Carbon cabin filter, £4 off."],
    ["ecp","filters","midrange","Mahle","Mahle fuel filter","Diesel fuel filter","",15.99,18.49,"OE-supplier diesel filter, £2.50 off."],
    ["halfords","brakes","midrange","Bosch","Bosch front brake pads (set)","Low dust, quiet","",27.99,32.99,"£5 off a quiet, low-dust set."],
    ["ecp","brakes","highend","Brembo","Brembo front brake pads (set)","OE quality","",38.99,47.99,"Brembo OE quality, £9 under usual."],
    ["gsf","brakes","budget","Pagid","Pagid front brake discs (pair)","Budget pair","",34.99,39.99,"Pair of discs £5 under typical."],
    ["amazon","brakes","midrange","ATE","ATE front brake discs (pair)","OE-supplier brand","",52.99,58.99,"OE-supplier discs, £6 off."],
    ["halfords","wipers","midrange","Bosch","Bosch Aerotwin wiper blades (pair)","Flat blades, front pair","",19.99,25.99,"£6 off with free delivery."],
    ["amazon","wipers","budget","Michelin","Michelin Stealth wiper blades (pair)","Front pair","",14.99,17.99,"Budget pair, £3 off."],
    ["ecp","batteries","midrange","Yuasa","Yuasa YBX3000 car battery","4-year guarantee","",89.99,104.99,"£15 under typical, 4-year guarantee."],
    ["halfords","batteries","highend","Halfords","Halfords Advanced battery","5-year guarantee, free fitting","",119.00,135.00,"Free fitting and £16 off."],
    ["gsf","batteries","budget","GSF","GSF car battery","3-year guarantee","",69.99,79.99,"Budget battery £10 off."],
    ["amazon","bulbs","midrange","Osram","Osram Night Breaker 200 H7 (pair)","150% brighter","",21.99,25.99,"150% brighter, £4 off."],
    ["halfords","bulbs","budget","Ring","Ring H7 headlight bulbs (pair)","Standard replacement","",8.99,10.99,"Standard pair, £2 off."],
    /* Major UK brands across the common grades */
    ["opieoils","oil","midrange","Castrol","Castrol EDGE 5W-40 5L","ACEA A3/B4","5W-40",35.99,41.99,"Trusted Castrol 5W-40, £6 off."],
    ["amazon","oil","highend","Castrol","Castrol EDGE 0W-20 5L","ACEA C5","0W-20",38.99,43.99,"Castrol low-viscosity C5, £5 off."],
    ["opieoils","oil","highend","Castrol","Castrol EDGE 0W-30 5L","ACEA C2","0W-30",39.49,43.99,"Castrol C2 for many Ford and PSA engines, £4.50 off."],
    ["amazon","oil","highend","Shell","Shell Helix Ultra 5W-30 5L","ACEA C3","5W-30",37.99,42.99,"Premium Shell 5W-30, £5 off."],
    ["opieoils","oil","highend","Shell","Shell Helix Ultra 0W-30 5L","ACEA C2","0W-30",40.99,44.99,"£4 off a premium 0W-30."],
    ["ecp","oil","midrange","Mobil","Mobil 1 ESP 5W-40 5L","ACEA C3","5W-40",39.99,43.99,"Low-ash C3 5W-40, £4 off."],
    ["halfords","oil","budget","Halfords","Halfords Advanced 5W-30 5L","ACEA C3","5W-30",23.00,27.00,"£4 off and collect in store today."],
    ["gsf","filters","midrange","Mann","Mann oil filter","OE-supplier brand","",7.99,9.99,"OE-supplier oil filter, £2 off."],
    ["halfords","filters","midrange","Bosch","Bosch air filter","OE-supplier brand","",13.49,15.99,"Bosch air filter, £2.50 off."],
    ["ecp","wipers","midrange","Bosch","Bosch Aerotwin wiper blades (pair)","Flat blades, front pair","",20.49,25.99,"Bosch Aerotwin pair, £5.50 off."],
    ["halfords","batteries","midrange","Bosch","Bosch S4 car battery","4-year guarantee","",94.99,109.99,"Bosch battery, £15 under typical."],
    ["cp4l","batteries","budget","Yuasa","Yuasa YBX3000 car battery","4-year guarantee","",87.99,104.99,"Yuasa battery £17 under typical."]
  ];
  PB.forEach(function(p,i){
    F.parts.deals.push({id:"p"+(i+1<10?"0":"")+(i+1), provider:p[0], category:p[1], tier:p[2], brand:p[3], title:p[4], spec:p[5], grade:p[6]||undefined,
      tags:[p[1],p[2],p[6]].filter(Boolean), price:p[7], typical:p[8], url:partUrl(p[0],p[4].replace(/ \(.*\)/,"")), whyBest:p[9]});
  });
  root.T3DealsFeed=F;
  if(typeof module!=="undefined"&&module.exports) module.exports=F;
})(typeof window!=="undefined"?window:globalThis);
