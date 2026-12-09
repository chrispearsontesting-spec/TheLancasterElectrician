/* Trac3 number plate style, read early so every page draws the same plate.
   gt.plateStyle (unchanged key): "rear" (default, key removed) | "front" | "classic".
   Older saved values map to the nearest of the three, so nobody's choice breaks:
   glass, four -> rear; gel, brushed -> front; carbon, neon -> classic. Sets <html data-plate>. */
(function(){
  "use strict";
  var M={rear:"rear",front:"front",classic:"classic",glass:"rear",four:"rear",gel:"front",brushed:"front",carbon:"classic",neon:"classic"};
  function get(){ var v=null; try{ v=localStorage.getItem("gt.plateStyle"); }catch(e){} return Object.prototype.hasOwnProperty.call(M,v)?M[v]:"rear"; }
  function apply(){ try{ document.documentElement.setAttribute("data-plate",get()); }catch(e){} }
  window.T3PlateStyle={get:get,apply:apply,map:M};
  apply();
})();
