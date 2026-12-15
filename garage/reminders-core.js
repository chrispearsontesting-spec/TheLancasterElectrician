/* Driv3 reminders core — pure, no DOM. Used by home.html, calendar.html, reminders.html
   and the native (Capacitor) build to schedule local notifications.
   Browser: window.D3Rem.  CommonJS: module.exports. */
(function(root){
  var KEY="gt.reminders";
  var TYPES=[
    {type:"mot",label:"MOT",icon:"🛠",color:"#5aa9ff",field:"mot",book:true,job:"mot"},
    {type:"tax",label:"Tax",icon:"£",color:"#ffd166",field:"tax"},
    {type:"insurance",label:"Insurance",icon:"🛡",color:"#7ee0a1",field:"ins"},
    {type:"service",label:"Full service",icon:"🔧",color:"#ff9f68",field:"oil",book:true,job:"service"},
    {type:"belt",label:"Timing belt",icon:"⚙",color:"#c792ea",book:true,job:"belt"},
    {type:"tyres",label:"Tyres",icon:"◉",color:"#80cbc4",book:true,job:"tyre"}
  ];
  var DEFAULTS={version:2,hour:9,types:{
    mot:{on:true,lead:21,every:1},tax:{on:true,lead:7,every:1},insurance:{on:true,lead:7,every:1},
    service:{on:true,lead:14,every:1},belt:{on:true,lead:30,every:0},tyres:{on:true,lead:21,every:7}}};
  /* every: repeat interval in days counted from lead start (1 daily, 2 every other day, 3, 7 weekly, 0 once at start). Due day always fires. */
  var EVERY=[1,2,3,7,0];
  function clone(o){return JSON.parse(JSON.stringify(o))}
  function settings(raw){
    var s=clone(DEFAULTS),r=raw;
    if(typeof r==="string"){try{r=JSON.parse(r)}catch(e){r=null}}
    if(r&&typeof r==="object"){
      if(r.hour>=0&&r.hour<=23)s.hour=+r.hour;
      for(var k in s.types)if(r.types&&r.types[k]){var t=r.types[k];
        if(typeof t.on==="boolean")s.types[k].on=t.on;
        if(typeInfo(k).book)s.types[k].book=t.book===true;
        if(t.lead>=0&&t.lead<=365)s.types[k].lead=Math.round(+t.lead);
        if(typeof t.daily==="boolean")s.types[k].every=t.daily?1:0; /* legacy */
        if(t.every!=null&&EVERY.indexOf(+t.every)>=0)s.types[k].every=+t.every;
      }
    }
    for(var q in s.types){s.types[q].daily=s.types[q].every===1;if(typeInfo(q).book)s.types[q].book=s.types[q].book===true;}
    return s;
  }
  function load(ls){ls=ls||(typeof localStorage!=="undefined"?localStorage:null);return settings(ls&&ls.getItem(KEY))}
  function save(s,ls){ls=ls||localStorage;ls.setItem(KEY,JSON.stringify(settings(s)))}
  function vrn(p){return String(p||"").toUpperCase().replace(/[^A-Z0-9]/g,"")}
  function plate(p){p=vrn(p);return p.length>=7?p.slice(0,4)+" "+p.slice(4):p}
  function beltDue(c){if(!c.beltDate)return "";var d=new Date(c.beltDate+"T12:00:00");if(isNaN(d))return "";d.setFullYear(d.getFullYear()+(+(c.beltYears||5)));return iso(d)}
  function iso(d){return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0")}
  function day(s){var m=/^(\d{4})-(\d{2})-(\d{2})(?:$|T)/.exec(s||"");if(!m)return null;var d=new Date(+m[1],+m[2]-1,+m[3]);return d.getFullYear()===+m[1]&&d.getMonth()===+m[2]-1&&d.getDate()===+m[3]?d:null}
  /* Same estimate as the home tread-life gauge: fitted date + expected life / annual miles. */
  function tyreDue(c){var d=day(c.tyreDate);if(!d||!(+c.tyreLife>0)||!(+c.miles>0))return "";d.setDate(d.getDate()+Math.round(+c.tyreLife/+c.miles*365));return isNaN(d)?"":iso(d)}
  function dueOf(c,type){type=type==="tyre"?"tyres":type;var t=typeInfo(type);return type==="belt"?beltDue(c):type==="tyres"?tyreDue(c):t?c[t.field]||"":""}
  function bookLink(c,type){return "book.html?car="+encodeURIComponent(c.id||vrn(c.plate)).replace(/'/g,"%27")+"&job="+(type==="tyre"?"tyres":type)}
  function phone(c){return String(c.motPhone||"").replace(/[^+0-9]/g,"")}
  /* Booking is offered automatically once the car has a valid garage email or a phone number. */
  function garageSaved(c){return !!(phone(c)||/^[^@\s?&#]+@[^@\s?&#]+\.[^@\s?&#]+$/.test(String(c&&c.motEmail||"").trim()))}
  function opened(c,type){var due=dueOf(c,type),b=c.garageBookings&&c.garageBookings[type];return !!(due&&b&&b.due===due)}
  function niceDate(s){var d=day(s);return d?d.toLocaleDateString("en-GB",{weekday:"short",day:"numeric",month:"short",year:"numeric"}):""}
  function garageOf(g){if(typeof g==="string"){try{g=JSON.parse(g)}catch(e){g=null}}return g&&g.cars?g:{i:0,cars:[]}}
  function typeInfo(t){for(var i=0;i<TYPES.length;i++)if(TYPES[i].type===t)return TYPES[i];return null}
  /* All due dates: [{type,label,icon,color,due:"YYYY-MM-DD",carIndex,plate,vrn,name,book}] */
  function dueItems(garage){
    var g=garageOf(garage),out=[];
    g.cars.forEach(function(c,ci){TYPES.forEach(function(t){
      var due=dueOf(c,t.type);
      if(!day(due))return;
      out.push({type:t.type,label:t.label,icon:t.icon,color:t.color,due:String(due).slice(0,10),carIndex:ci,plate:plate(c.plate),vrn:vrn(c.plate),name:c.nick||c.name||"Car",book:!!t.book,bookLink:bookLink(c,t.type),phone:phone(c),garageSaved:garageSaved(c),emailOpened:opened(c,t.type),estimated:t.type==="tyres"});
    })});
    return out.sort(function(a,b){return a.due<b.due?-1:1});
  }
  function fireDays(start,due,every){
    var out=[],d=new Date(start);
    if(every>0){for(;d<due;d.setDate(d.getDate()+every))out.push(new Date(d))}else if(start<due)out.push(new Date(start));
    out.push(new Date(due));return out;
  }
  function daysUntil(due,now){var d=day(due),n=new Date(now||Date.now());n=new Date(n.getFullYear(),n.getMonth(),n.getDate());return Math.round((d-n)/86400000)}
  function phrase(type,days){
    var noun={mot:"MOT",tax:"road tax",insurance:"insurance",service:"full service",belt:"timing belt change",tyres:"tyre check / change"}[type];
    var v=type==="insurance"?"expires":"is due",v2=type==="insurance"?"expired":"was due";
    return {noun:noun,tail:days<0?v2+" "+(-days)+" day"+(days===-1?"":"s")+" ago":days===0?(type==="insurance"?"expires today":"is due today"):v+" in "+days+" day"+(days===1?"":"s")};
  }
  function text(it,days,offer){
    var t=typeInfo(it.type),p=phrase(it.type,days);
    return {title:t.label+" reminder — "+it.plate,body:"Your "+p.noun+" for "+it.plate+" "+p.tail+"."+(it.estimated?" Estimated date; check your tread.":"")+(offer?" Would you like to book it in? Tap to email your garage.":"")};
  }
  function link(it){return it.book?it.bookLink:"home.html#remind="+it.type+"&car="+it.vrn}
  function offer(it,s){return !!(it.book&&it.garageSaved&&!it.emailOpened)}
  function actions(it,s){return offer(it,s)?[{action:"book",title:"Book by email"}].concat(it.phone?[{action:"call",title:"Call garage"}]:[]):[]}
  function nid(s){var h=7;for(var i=0;i<s.length;i++)h=(h*31+s.charCodeAt(i))|0;return Math.abs(h)%2000000000}
  /* Items whose reminder window is open today (incl. overdue up to 30 days). */
  function active(garage,setts,now,includeOff){
    var s=settings(setts);
    return dueItems(garage).filter(function(it){var t=s.types[it.type];if(!t||(!t.on&&!includeOff))return false;var d=daysUntil(it.due,now);return d<=t.lead&&d>=-30})
      .map(function(it){var d=daysUntil(it.due,now),bk=offer(it,s),x=text(it,d,bk);it.days=d;it.title=x.title;it.body=x.body;it.link=link(it);it.offer=bk;it.actions=actions(it,s);it.action=bk?"email-garage":"open";return it});
  }
  /* Notifications to schedule for the next `horizon` days (default 60).
     Each: {id,type,carIndex,plate,vrn,due,fireAt:Date(local hour),fireAtISO,title,body,action,link,extra} */
  function upcoming(garage,setts,now,horizon){
    var s=settings(setts),n=new Date(now||Date.now()),H=horizon||60,out=[];
    var today=new Date(n.getFullYear(),n.getMonth(),n.getDate());
    dueItems(garage).forEach(function(it){
      var t=s.types[it.type];if(!t||!t.on)return;
      var due=day(it.due),start=new Date(due);start.setDate(start.getDate()-t.lead);
      var dates=[];
      dates=fireDays(start,due,t.every);
      dates.forEach(function(d){
        var f=new Date(d.getFullYear(),d.getMonth(),d.getDate(),s.hour,0,0);
        if(f<=n||(f-today)/86400000>H)return;
        var left=Math.round((new Date(d.getFullYear(),d.getMonth(),d.getDate())-new Date(due.getFullYear(),due.getMonth(),due.getDate()))/-86400000);
        var bk=offer(it,s),x=text(it,left,bk);
        out.push({id:nid(it.type+"|"+it.vrn+"|"+iso(d)),type:it.type,carIndex:it.carIndex,plate:it.plate,vrn:it.vrn,due:it.due,daysLeft:left,
          fireAt:f,fireAtISO:f.toISOString(),title:x.title,body:x.body,offer:bk,actions:actions(it,s),action:bk?"email-garage":"open",link:link(it),
          extra:{type:it.type,car:it.vrn,link:link(it),bookLink:it.bookLink,phone:it.phone,due:it.due}});
      });
    });
    return out.sort(function(a,b){return a.fireAt-b.fireAt});
  }

  /* Change 22: tyre type suggestion. Car class from saved body type, else make/model lists. */
  var SUV_RE=/\b(suv|4x4|4wd|pick[\s-]?up|crossover|cross country|allroad|alltrack|scout|off[\s-]?road)\b|\b(l200|defender|discovery|range rover|evoque|velar|freelander|xc40|xc60|xc90|v60cc|v90cc|outback|forester|xv|crosstrek|duster|jogger|qashqai|x[\s-]?trail|juke|sportage|sorento|seltos|niro|tucson|santa fe|kona|3008|5008|2008|tiguan|t[\s-]?roc|t[\s-]?cross|touareg|kuga|puma|ecosport|rav4|c[\s-]?hr|yaris cross|corolla cross|hilux|land cruiser|jimny|vitara|s[\s-]?cross|q2|q3|q5|q7|q8|gla|glb|glc|gle|gls|x1|x2|x3|x4|x5|x6|x7|karoq|kodiaq|kamiq|ateca|arona|tarraco|captur|kadjar|austral|koleos|mokka|crossland|grandland|cx[\s-]?3|cx[\s-]?30|cx[\s-]?5|cx[\s-]?60|hr[\s-]?v|cr[\s-]?v|leaf.*e\+|enyaq|model [xy]|ariya|atto|seal u|formentor)\b/i;
  var PERF_RE=/\b(s[1-8]|rs\s?[0-9q]|tts?|m[2-8]|amg|type[\s-]?r|st|rs|gti|gtd|r|n|cupra|vrs|svr|sv|quadrifoglio|trophy|alpine|porsche|lotus|ferrari|lamborghini|mclaren|aston martin|abarth|gt|gts|performance)\b/i;
  function tyreClass(c){
    c=c||{};
    var body=String(c.bodyType||c.body||"").toLowerCase();
    var h=[c.make,c.model,c.name,c.nick,c.variant,c.trim].filter(Boolean).join(" ");
    if(/suv|4x4|pick|crossover|estate.*cross/.test(body)||SUV_RE.test(h)||/van|pickup/.test(body)&&/pick/.test(body)) return "suv";
    var bhp=+c.bhp||0, s060=+c.s060||0;
    if(PERF_RE.test(h)||bhp>=300||(s060>0&&s060<=5.5)) return "performance";
    return "standard";
  }
  /* Small curated table: well-reviewed all-round, good-value picks (see run-through notes for sources). */
  var TYRE_PICKS={
    standard:{budget:["Firestone Roadhawk 2","strong value all-rounder"],mid:["Falken Ziex ZE320","2026 Auto Express test winner"],premium:["Continental PremiumContact 7","2026 ADAC test winner"]},
    performance:{budget:["Kumho Ecsta HS52","well-reviewed value sporty tyre"],mid:["Goodyear Eagle F1 Asymmetric 6","top-rated sporty all-rounder"],premium:["Michelin Pilot Sport 5","top-rated ultra-high-performance tyre"]},
    suv:{budget:["Firestone Roadhawk 2","strong value all-rounder"],mid:["Falken Ziex ZE320","2026 Auto Express test winner"],premium:["Pirelli Scorpion","2025 SUV test winner"],offroad:["BFGoodrich Mud-Terrain T/A KM3","tough mud-terrain pick"],allterrain:["Falken Wildpeak A/T4W","2025 all-terrain test winner"]}
  };
  var TYRE_TYPES={budget:"budget",mid:"mid-range",premium:"premium",offroad:"off-road",allterrain:"all-terrain"};
  function tyrePick(c,t){ var k=tyreClass(c), row=TYRE_PICKS[k]||TYRE_PICKS.standard; return row[t]||TYRE_PICKS.standard[t]||null; }

  /* Friendly booking email. Short: greeting, the ask, cost/time, thanks. No dates or job facts. */
  function titleCar(s){
    return String(s||"").trim().split(/\s+/).map(function(w){
      if(/^[A-Z]{4,}$/.test(w)) return w.charAt(0)+w.slice(1).toLowerCase();
      return w;
    }).join(" ");
  }
  function email(car,type,opts){
    var c=car||{},o=opts||{};type=type==="tyre"?"tyres":type;
    var pl=plate(c.plate);
    var model=titleCar([c.make,c.model].filter(Boolean).join(" ")||c.name||c.nick||"car");
    var job={mot:"an MOT",service:"a full service",belt:"a timing belt change",tyres:"a tyre check"}[type]||"a service";
    /* Booking page options: number of tyres, service level (wording only changes when chosen). */
    var tc=String(o.tyreCount||""), sl=String(o.serviceLevel||""), ask="", detail="";
    if(type==="tyres"&&/^[1-4]$/.test(tc)){ job=tc==="1"?"a new tyre":tc+" new tyres"; ask="sizes"; }
    var tsz=type==="tyres"?String(c.tyreSize||"").trim():"";
    var tt=type==="tyres"?String(o.tyreType||""):"", tSug=tt?String(o.tyreSuggest||"").trim():"";
    if(tt&&TYRE_TYPES[tt]&&/^[1-4]$/.test(tc)) job=tc==="1"?"a new "+TYRE_TYPES[tt]+" tyre":tc+" new "+TYRE_TYPES[tt]+" tyres";
    else if(tt&&TYRE_TYPES[tt]) job="new "+TYRE_TYPES[tt]+" tyres";
    if(type==="tyres"&&tc==="unsure") detail=" I'm not sure how many need replacing, so could you check them over and let me know?";
    if(type==="service"&&sl){
      job={interim:"an interim service",full:"a full service",major:"a major service",unsure:"a service"}[sl]||job;
      detail={interim:" (oil and filter change, fluid top-ups and basic safety checks)",
        full:" (oil and filters, brakes and the usual checks)",
        major:" (a full service plus spark plugs, cabin filter, brake fluid and anything else that's due)",
        unsure:" I'm not sure which service is due, so could you advise?"}[sl]||"";
    }
    var subj={mot:"MOT",service:"Full service",belt:"Timing belt change",tyres:"Tyre check"}[type]||"Booking";
    if(type==="tyres"&&/^[1-4]$/.test(tc)) subj=tc==="1"?"New tyre":tc+" new tyres";
    if(type==="service"&&sl) subj={interim:"Interim service",full:"Full service",major:"Major service",unsure:"Service"}[sl]||subj;
    /* Only the day the user picked on the booking page is mentioned, never fitted/due dates. */
    var when=day(o.preferredDate)?" on "+niceDate(o.preferredDate):"";
    var askLine;
    if(ask==="sizes") askLine="Could you let me know what "+(tsz?"brands":"sizes/brands")+" you'd recommend, "+(when?"if that day works":"when you can fit it in")+", and roughly what it'll cost?";
    else askLine=(when?"Let me know if that day works":"Let me know when you can fit it in")+", and roughly what it'll cost.";
    var sent=detail.charAt(0)===" "&&detail.charAt(1)!=="(";
    var sizeBit=tsz&&/^[1-4]$/.test(tc)?" ("+tsz+")":"";
    var lines=["Hi "+(String(c.motName||"").trim()||"there")+",","","Could I book my "+model+(pl?" ("+pl+")":"")+" in for "+job+sizeBit+(sent?"":detail)+when+(tSug?" \u2013 something like the "+tSug+", or whatever you'd recommend":"")+"?"+(sent?detail:"")+(tsz&&!/^[1-4]$/.test(tc)?" My tyre size is "+tsz+".":"")];
    if(String(o.comments||"").trim()) lines.push("",String(o.comments).trim().slice(0,4000));
    lines.push("",askLine,"","Thanks!");
    var subject=subj+(pl?" for "+pl:""),to=String(c.motEmail||"").trim(),body=lines.join("\n");
    return {to:to,subject:subject,body:body,href:/^[^@\s?&#]+@[^@\s?&#]+\.[^@\s?&#]+$/.test(to)?"mailto:"+encodeURIComponent(to).replace(/%40/g,"@")+"?subject="+encodeURIComponent(subject)+"&body="+encodeURIComponent(body):""};
  }
  /* Parse "#remind=mot&car=AB12CDE" -> {type,car} or null */
  function parseLink(h){var m=/remind=([a-z]+)/.exec(h||""),c=/car=([A-Za-z0-9]+)/.exec(h||"");return m?{type:m[1],car:c?c[1].toUpperCase():""}:null}
  var api={KEY:KEY,TYPES:TYPES,DEFAULTS:DEFAULTS,settings:settings,EVERY:EVERY,fireDays:fireDays,load:load,save:save,dueItems:dueItems,active:active,upcoming:upcoming,email:email,tyreClass:tyreClass,tyrePick:tyrePick,parseLink:parseLink,daysUntil:daysUntil,beltDue:beltDue,tyreDue:tyreDue,dueOf:dueOf,bookLink:bookLink,phone:phone,garageSaved:garageSaved,opened:opened,iso:iso,plate:plate,vrn:vrn,niceDate:niceDate};
  if(typeof module!=="undefined"&&module.exports)module.exports=api;else root.D3Rem=api;
})(typeof self!=="undefined"?self:this);
