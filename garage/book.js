/* Booking drafts and cycle acknowledgements stay in gt.garage, on this phone only. */
(function(){
  "use strict";
  var R=window.D3Rem,q=new URLSearchParams(location.search),type=q.get("job")||"mot";
  if(type==="tyre")type="tyres";
  var info=R.TYPES.filter(function(t){return t.type===type&&t.book})[0],key=q.get("car"),form=document.getElementById("booking"),timer;
  function el(id){return document.getElementById(id)}
  function read(){try{var g=JSON.parse(localStorage.getItem("gt.garage")||"null");return g&&Array.isArray(g.cars)?g:{i:0,cars:[]}}catch(e){return {i:0,cars:[]}}}
  function find(g){return g.cars.findIndex(function(c){return key?c.id===key||R.vrn(c.plate)===R.vrn(key):c===g.cars[g.i||0]})}
  var initial=read(),ci=find(initial),car=initial.cars[ci];
  function message(t,bad){el("status").textContent=t;el("status").classList.toggle("bad",!!bad)}
  if(!info||!car){el("missing").hidden=false;return}
  /* Always target the same car, even if another screen changes the selected car. */
  key=car.id||R.vrn(car.plate);
  var due=R.dueOf(car,type),draft=(car.garageBookingDrafts||{})[type]||{};
  if(draft.due!==due)draft={};
  form.hidden=false;el("jobTitle").textContent="Book your "+(type==="mot"?"MOT":info.label.toLowerCase())+" (auto email)";el("dot").style.background=info.color;
  el("carTitle").textContent=(car.name||car.nick||"Car")+" · "+R.plate(car.plate);
  el("due").textContent=due?(type==="tyres"?"Estimated check / change: ":"Due: ")+R.niceDate(due):"No due date saved — you can still book.";
  if(type==="tyres")el("due").textContent+=" Estimate only; check tread and condition regularly.";
  el("preferredDate").min=R.iso(new Date());el("preferredDate").value=draft.preferredDate||"";
  el("comments").value=draft.comments||"";el("garageEmail").value=draft.email!=null?draft.email:car.motEmail||"";
  el("garageName").textContent=car.motName||"No garage name saved";
  el("emailSearch").href="https://www.google.com/search?q="+encodeURIComponent([car.motName||"garage",car.motPhone||"",car.motAddress||"","email"].filter(Boolean).join(" "));
  
  /* Pre-fill the garage email when none is saved: remembered contacts, then the garage website. */
  var autoEmail=car.motEmailAuto&&car.motEmail?car.motEmail:"";
  function showFound(t){el("emailFound").textContent=t||"";el("emailFound").hidden=!t}
  if(autoEmail&&el("garageEmail").value===autoEmail)showFound("Found automatically - please check");
  if(!el("garageEmail").value.trim()&&window.D3GarageContact&&D3GarageContact.needs(car)){
    showFound("Looking for their email…");
    D3GarageContact.find(car).then(function(r){
      var box=el("garageEmail");
      if(!r.email||(box.value.trim()&&box.value!==autoEmail)){if(el("emailFound").textContent==="Looking for their email…")showFound("");return}
      box.value=r.email;autoEmail=r.email;showFound(D3GarageContact.hint(r.source));
      try{update(function(c){if(!String(c.motEmail||"").trim()||c.motEmailAuto){c.motEmail=r.email;c.motEmailAuto=true}if(r.postcode&&!c.motPostcode){c.motPostcode=r.postcode;c.motTown=r.town||""}if(r.website&&!c.motWeb)c.motWeb=r.website})}catch(e){}
      preview();keepDraft();
    });
  }
  el("garageEmail").addEventListener("input",function(){if(el("garageEmail").value!==autoEmail)showFound("")});
  var tel=R.phone(car);el("callGarage").hidden=!tel;el("callGarage").href=tel?"tel:"+tel:"#";
  el("noContact").hidden=!!(tel||car.motEmail);
  function current(){var g=read(),i=find(g);if(i<0)throw new Error("This car is no longer saved. Go Home and choose a car.");return {g:g,c:g.cars[i]}}
  function update(fn){var x=current();fn(x.c);localStorage.setItem("gt.garage",JSON.stringify(x.g));car=x.c;return car}
  var tyreCount=draft.tyreCount||"",serviceLevel=draft.serviceLevel||"",edited=!!draft.edited;
  var tyreKind=R.tyreClass?R.tyreClass(car):"standard", tyreType=draft.tyreType||"", tyreSuggest=draft.tyreSuggest!=null?draft.tyreSuggest:"";
  if(tyreType&&(tyreType==="offroad"||tyreType==="allterrain")&&tyreKind!=="suv"){tyreType="";tyreSuggest="";}
  if(type==="tyres"){ el("tyreTypePick").hidden=false; if(tyreKind==="suv") document.querySelectorAll("#tyreTypePick [data-ttype=offroad],#tyreTypePick [data-ttype=allterrain]").forEach(function(b){b.hidden=false}); }
  function paintSug(){
    var on=type==="tyres"&&!!tyreType; el("tyreSug").hidden=!on;
    if(!on) return;
    if(document.activeElement!==el("tyreSugIn")) el("tyreSugIn").value=tyreSuggest;
    var pk=R.tyrePick(car,tyreType);
    el("tyreSugNote").textContent=pk&&tyreSuggest===pk[0]?"Suggested: "+pk[0]+" ("+pk[1]+")":tyreSuggest?"":"No suggestion - the email will just ask the garage.";
  }
  el("tyreTypePick").addEventListener("click",function(e){var b=e.target.closest("[data-ttype]");if(!b)return;
    tyreType=tyreType===b.dataset.ttype?"":b.dataset.ttype;
    var pk=tyreType&&R.tyrePick(car,tyreType); tyreSuggest=pk?pk[0]:"";
    paintChips();preview();keepDraft()});
  el("tyreSugIn").addEventListener("input",function(){tyreSuggest=el("tyreSugIn").value.trim();paintSug()});
  el("tyreSugClear").onclick=function(){tyreSuggest="";el("tyreSugIn").value="";paintSug();preview();keepDraft()};
  var SVC={interim:"Oil and filter change, fluid top-ups, basic safety checks.",full:"Interim, plus air and fuel filters, brake check, more checks.",major:"Full, plus spark plugs, cabin filter, brake fluid and other items as due.",unsure:"Not sure? Ask the garage to advise."};
  function paintChips(){
    document.querySelectorAll("#tyrePick [data-tyres]").forEach(function(b){b.setAttribute("aria-checked",b.dataset.tyres===tyreCount?"true":"false")});
    document.querySelectorAll("#tyreTypePick [data-ttype]").forEach(function(b){b.setAttribute("aria-checked",b.dataset.ttype===tyreType?"true":"false")});
    paintSug();
    document.querySelectorAll("#svcPick [data-svc]").forEach(function(b){b.setAttribute("aria-checked",b.dataset.svc===serviceLevel?"true":"false")});
    el("svcDesc").textContent=SVC[serviceLevel]||"";el("svcDesc").hidden=!SVC[serviceLevel];
  }
  if(type==="tyres")el("tyrePick").hidden=false;
  if(type==="service")el("svcPick").hidden=false;
  el("tyrePick").addEventListener("click",function(e){var b=e.target.closest("[data-tyres]");if(!b)return;tyreCount=tyreCount===b.dataset.tyres?"":b.dataset.tyres;paintChips();preview();keepDraft()});
  el("svcPick").addEventListener("click",function(e){var b=e.target.closest("[data-svc]");if(!b)return;serviceLevel=serviceLevel===b.dataset.svc?"":b.dataset.svc;paintChips();preview();keepDraft()});
  paintChips();
  ["emailSubject","emailBody"].forEach(function(id){el(id).addEventListener("input",function(e){e.stopPropagation();edited=true;editUI();clearTimeout(timer);timer=setTimeout(keepDraft,250)})});
  el("editMail").onclick=function(){el("emailBody").focus()};
  el("resetMail").onclick=function(){edited=false;preview();keepDraft()};
  function options(){var last="";try{var work=JSON.parse(localStorage.getItem("gt.diy")||"[]");work.forEach(function(w){if(R.vrn(w.plate)===R.vrn(car.plate)&&w.kind==="service"&&w.date>last&&w.date<=R.iso(new Date()))last=w.date})}catch(e){}return {preferredDate:el("preferredDate").value,comments:el("comments").value,lastService:last,tyreCount:tyreCount,serviceLevel:serviceLevel,tyreType:tyreType,tyreSuggest:tyreSuggest}}
  function email(){var c=Object.assign({},car,{motEmail:el("garageEmail").value.trim()});var e=R.email(c,type,options());
    /* User edits win: Send uses exactly what is in the email box. */
    if(edited){e.subject=el("emailSubject").value;e.body=el("emailBody").value;
      e.href=e.href?e.href.split("?")[0]+"?subject="+encodeURIComponent(e.subject)+"&body="+encodeURIComponent(e.body):"";}
    return e}
  function editUI(){el("resetMail").hidden=el("editedNote").hidden=!edited}
  function preview(){el("dateChosen").textContent=R.niceDate(el("preferredDate").value);if(edited){editUI();return}var e=email();el("emailSubject").value=e.subject;el("emailBody").value=e.body;editUI()}
  function cycleUI(){el("opened").hidden=el("askAgain").hidden=!R.opened(car,type)}
  function keepDraft(){clearTimeout(timer);try{update(function(c){c.garageBookingDrafts=c.garageBookingDrafts||{};c.garageBookingDrafts[type]={due:R.dueOf(c,type),preferredDate:el("preferredDate").value,comments:el("comments").value,email:el("garageEmail").value,tyreCount:tyreCount,serviceLevel:serviceLevel,tyreType:tyreType,tyreSuggest:tyreSuggest,edited:edited,subject:edited?el("emailSubject").value:undefined,body:edited?el("emailBody").value:undefined}})}catch(e){message("Could not save this draft on your phone. "+e.message,true)}}
  form.addEventListener("input",function(){preview();clearTimeout(timer);timer=setTimeout(keepDraft,250)});
  form.addEventListener("change",keepDraft);window.addEventListener("pagehide",keepDraft);
  el("askAgain").onclick=function(){try{update(function(c){if(c.garageBookings)delete c.garageBookings[type]});cycleUI();message("Booking prompts restored for this due date.")}catch(e){message(e.message,true)}};
  function external(url){return window.driv3OpenExternal?window.driv3OpenExternal(url):Promise.resolve().then(function(){location.href=url})}
  form.onsubmit=function(e){e.preventDefault();if(!form.reportValidity())return;
    var out,cycle;try{car=current().c;out=email();cycle=R.dueOf(car,type)}catch(err){message(err.message,true);return}if(!out.href){message("Please enter a valid garage email.",true);return}
    el("send").disabled=true;
    var typed=out.to!==autoEmail;
    try{keepDraft();update(function(c){var changed=String(c.motEmail||"").toLowerCase()!==out.to.toLowerCase();c.motEmail=out.to;c.motEmailAuto=!typed;if(typed&&changed&&window.D3GarageContact&&c.motPostcode)D3GarageContact.remember(c.motName,c.motPostcode,out.to)})}catch(err){message("Could not save the garage email. "+err.message,true);el("send").disabled=false;return}
    external(out.href).then(function(){
      update(function(c){c.garageBookings=c.garageBookings||{};c.garageBookings[type]={due:cycle,openedAt:Date.now(),preferredDate:el("preferredDate").value}});
      if(window.driv3Reschedule)window.driv3Reschedule();
      cycleUI();message("Email opened. Press Send there, then wait for your garage to confirm. Didn’t open? Check you have an email app.");
    }).catch(function(err){message("Could not open your email app. Check one is set up and try again. "+(err.message||""),true)}).finally(function(){el("send").disabled=false});
  };
  if(window.D3BookVoice) D3BookVoice.attach({
    mic:el("mic"), micText:el("micText"), hint:el("voiceHint"),
    box:el("comments"), live:el("commentsLive"), wrap:el("commentsWrap"),
    max:4000, onCommit:function(){ preview(); keepDraft(); }
  });
  else { el("mic").disabled=true; el("voiceHint").textContent="Use the microphone on your keyboard to speak, or type your comments. This phone does not support the separate mic button."; }
  if(edited){el("emailSubject").value=draft.subject!=null?draft.subject:"";el("emailBody").value=draft.body!=null?draft.body:""}
  preview();cycleUI();
  if(q.get("call")==="1"&&tel){message("Opening your phone. If it does not open, tap Call garage.");external("tel:"+tel).catch(function(){message("Tap Call garage to open your phone.")})}
})();
