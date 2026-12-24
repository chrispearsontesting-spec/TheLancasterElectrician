/* Trac3 referral links (T3Affiliate): one place that builds every "View deal" link on deals.html.
   mode: "direct-test"   -> opens the real UK retailer page, plus utm_source=trac3&utm_medium=referral_test (works today, no affiliate account needed)
         "affiliate-live" -> wraps the same page in the provider's Awin / Optimise tracking link, using the IDs below.
   To go live: paste the publisher IDs and each retailer's merchant ID, then set mode to "affiliate-live".
   If an ID is still a PENDING_... placeholder, that provider safely falls back to the direct test link. */
(function(root){
  "use strict";
  var C={
    mode:"direct-test",
    publisher:{ awin:"PENDING_AWIN_ID", optimise:"PENDING_OPTIMISE_ID" },
    providers:{
      /* Tyres */
      asdatyres:   {name:"Asda Tyres",      kind:"tyre",  home:"https://www.asdatyres.co.uk/",       network:"awin",     merchantId:"PENDING_AWIN_MID_ASDATYRES"},
      blackcircles:{name:"Blackcircles",    kind:"tyre",  home:"https://www.blackcircles.com/",      network:"awin",     merchantId:"PENDING_AWIN_MID_BLACKCIRCLES"},
      halfords:    {name:"Halfords",        kind:"both",  home:"https://www.halfords.com/",          network:"awin",     merchantId:"PENDING_AWIN_MID_HALFORDS"},
      national:    {name:"National Tyres",  kind:"tyre",  home:"https://www.national.co.uk/",        network:"optimise", merchantId:"PENDING_OPTIMISE_MID_NATIONAL"},
      /* ATS Euromaster closed its UK centres in 2026 (site now shows "no longer able to serve you"), so MyTyres takes its place. */
      mytyres:     {name:"MyTyres",         kind:"tyre",  home:"https://www.mytyres.co.uk/",         network:"awin",     merchantId:"PENDING_AWIN_MID_MYTYRES"},
      /* Oil, filters & parts */
      opieoils:    {name:"Opie Oils",       kind:"parts", home:"https://www.opieoils.co.uk/",       network:"awin",     merchantId:"PENDING_AWIN_MID_OPIEOILS"},
      ecp:         {name:"Euro Car Parts",  kind:"parts", home:"https://www.eurocarparts.com/",     network:"awin",     merchantId:"PENDING_AWIN_MID_ECP"},
      gsf:         {name:"GSF Car Parts",   kind:"parts", home:"https://www.gsfcarparts.com/",      network:"awin",     merchantId:"PENDING_AWIN_MID_GSF"},
      amazon:      {name:"Amazon UK",       kind:"parts", home:"https://www.amazon.co.uk/",         network:"optimise", merchantId:"PENDING_OPTIMISE_MID_AMAZON"},
      cp4l:        {name:"CarParts4Less",   kind:"parts", home:"https://www.carparts4less.co.uk/",  network:"awin",     merchantId:"PENDING_AWIN_MID_CP4L"}
    }
  };
  function pending(v){ return !v || /^PENDING_/.test(String(v)); }
  function withUtm(u){
    try{ var x=new URL(u); x.searchParams.set("utm_source","trac3"); x.searchParams.set("utm_medium","referral_test"); return x.toString(); }
    catch(e){ return u; }
  }
  /* Retailer search page for a tyre size ("225/45 R17") or a part / oil grade ("5W-40", "oil filter"). */
  function searchUrl(providerId, query){
    var p=C.providers[providerId], q=String(query||"").trim(), e=encodeURIComponent(q);
    if(!p) return "";
    var m=/^(\d{3})\s*\/\s*(\d{2,3})\s*(?:Z?R)\s*(\d{2})/i.exec(q);
    if(p.kind==="tyre" && m){
      if(providerId==="blackcircles") return "https://www.blackcircles.com/tyres/"+m[1]+"-"+m[2]+"-r"+m[3];
      if(providerId==="national") return "https://www.national.co.uk/tyres-search/"+m[1]+"-"+m[2]+"-"+m[3];
      if(providerId==="mytyres") return "https://www.mytyres.co.uk/search?width="+m[1]+"&profile="+m[2]+"&size="+m[3];
      if(providerId==="asdatyres") return "https://www.asdatyres.co.uk/tyre-sizes/"+m[1]+"-"+m[2]+"-"+m[3];
    }
    if(!q) return p.home;
    if(providerId==="halfords") return "https://www.halfords.com/search?q="+e;
    if(providerId==="amazon") return "https://www.amazon.co.uk/s?k="+e;
    if(providerId==="opieoils") return "https://www.opieoils.co.uk/search.aspx?search="+e;
    if(providerId==="ecp") return "https://www.eurocarparts.com/search?query="+e;
    if(providerId==="cp4l") return "https://www.carparts4less.co.uk/search?query="+e;
    if(providerId==="gsf") return "https://www.gsfcarparts.com/catalogsearch/result/?q="+e;
    if(providerId==="blackcircles"||providerId==="national"||providerId==="mytyres"||providerId==="asdatyres") return "https://www.halfords.com/search?q="+encodeURIComponent(q+" tyres");
    return p.home + (p.home.indexOf("?")<0?"?":"&") + "q="+e;
  }
  function buildReferralUrl(providerId, targetUrl){
    var p=C.providers[providerId], target=targetUrl || (p && p.home) || "";
    if(!/^https:\/\//.test(target)) target = p ? p.home : "https://trac3.co.uk/";
    if(C.mode!=="affiliate-live" || !p) return withUtm(target);
    var pub=C.publisher[p.network];
    if(pending(pub) || pending(p.merchantId)) return withUtm(target);
    if(p.network==="awin") return "https://www.awin1.com/cread.php?awinmid="+encodeURIComponent(p.merchantId)+"&awinaffid="+encodeURIComponent(pub)+"&clickref=trac3&ued="+encodeURIComponent(target);
    if(p.network==="optimise") return "https://clk.omgt5.com/?AID="+encodeURIComponent(pub)+"&PID="+encodeURIComponent(p.merchantId)+"&UID=trac3&r="+encodeURIComponent(target);
    return withUtm(target);
  }
  root.T3Affiliate={ config:C, buildReferralUrl:buildReferralUrl, searchUrl:searchUrl,
    providerName:function(id){ return C.providers[id]?C.providers[id].name:id; } };
  if(typeof module!=="undefined"&&module.exports) module.exports=root.T3Affiliate;
})(typeof window!=="undefined"?window:globalThis);
