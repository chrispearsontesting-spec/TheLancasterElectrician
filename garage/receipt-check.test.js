const R=require("./receipt-check.js"), assert=require("assert");
assert.strictEqual(R.autoVat(120,"Fuel"),20);
assert.strictEqual(R.autoVat(54.85,"MOT"),0);
assert.ok(R.vatNoOk("GB 123 4567 89")); assert.ok(!R.vatNoOk("GB12345")); assert.ok(R.vatNoOk(""));
const fuel={slot:"receipt",category:"Fuel",dateISO:"2026-12-01",time:"08:15",supplier:"Station",total:72.40,vat:12.07,litres:48.2,ppl:150.2,vatNo:"GB123456789"};
assert.ok(R.check(fuel).ok, JSON.stringify(R.check(fuel)));
assert.ok(!R.check(Object.assign({},fuel,{total:80})).ok);
assert.ok(!R.check(Object.assign({},fuel,{vat:99})).ok);
assert.ok(!R.check({slot:"receipt",total:10}).ok);
assert.strictEqual(R.categoryOf({slot:"receipt",litres:30}),"Fuel");
const t=R.whenOf(fuel), next=Object.assign({},fuel,{id:"b",dateISO:"2026-12-14",time:"17:48"});
const w=R.tankWindow(Object.assign({id:"a"},fuel),[next],Date.now());
const log=[{id:1,when:t-1000,miles:5,plate:"AB04CDE"},{id:2,when:t+3600e3,miles:10,plate:"AB04CDE"},{id:3,when:t+7200e3,miles:3,plate:"XX11XXX"},{id:4,when:R.whenOf(next)+1,miles:7}];
assert.deepStrictEqual(R.journeysBetween(log,w.from,w.to,"AB04 CDE").map(j=>j.id),[2]);
assert.strictEqual(R.taxYearOf(new Date(2026,3,5).getTime()),2025);
assert.strictEqual(R.taxYearOf(new Date(2026,3,6).getTime()),2026);
assert.strictEqual(R.mileageAllowance(12000,2025),5000);
assert.ok(R.receiptsCsv([fuel]).split("\r\n")[1].startsWith("2026-12-01,08:15,Receipt,Fuel,Station,GB123456789,60.33,12.07,72.40,Needs checking"));
assert.ok(R.csv([["a,b",'q"']]).startsWith('"a,b","q"""'));

assert.strictEqual(R.categoryOf({slot:"receipt",supplier:"TEST FUEL",total:45.94}),"Fuel");
assert.strictEqual(R.categoryOf({slot:"receipt",supplier:"Shell Lancaster",text:"UNLEADED"}), "Fuel");
assert.strictEqual(R.categoryOf({slot:"receipt",supplier:"Local Garage",text:"Brake pads"}), "Servicing & repairs");
assert.strictEqual(R.categoryOf({slot:"receipt",supplier:"TEST FUEL",category:"Servicing & repairs"}), "Servicing & repairs");
assert.strictEqual(R.categoryOf({slot:"invoice",supplier:"Smith Motors",text:"fuel filter"}), "Servicing & repairs");
console.log("receipt-check ok");
{
// Mileage rates by tax year (HMRC, checked 2026-12-17)
assert.deepStrictEqual([R.mileageRates(2025).first,R.mileageRates(2026).first,R.mileageRates(2011).first,R.mileageRates(2030).first],[45,55,45,55]);
assert.strictEqual(R.mileageRates(2026).bike,24);
assert.strictEqual(R.mileageAllowance(11000,2026),5750);
assert.strictEqual(R.mileageAllowance(11000,2025),4750);
assert.ok(R.isMotorcycle({typeApproval:"L3"})); assert.ok(!R.isMotorcycle({typeApproval:"M1"})); assert.ok(!R.isMotorcycle({})); assert.ok(!R.isMotorcycle({typeApproval:"L5"}));
// 10,000 threshold across cars, in date order
const D=(s)=>new Date(s).getTime();
const cars=[{plate:"AA11AAA"},{plate:"BB22BBB",typeApproval:"L3"}];
const log=[{id:"a",when:D("2026-06-01T09:00"),miles:6000,plate:"AA11AAA"},{id:"b",when:D("2026-07-01T09:00"),miles:5000,plate:"CC33CCC"},
  {id:"c",when:D("2026-08-01T09:00"),miles:2000,plate:"AA11AAA"},{id:"m",when:D("2026-08-02T09:00"),miles:300,plate:"BB22BBB"},
  {id:"p",when:D("2026-08-03T09:00"),miles:50,plate:"AA11AAA"},{id:"o",when:D("2025-08-03T09:00"),miles:9000,plate:"AA11AAA"}];
const tags={a:{biz:1},b:{biz:1},c:{biz:1},m:{biz:1},p:{biz:0},o:{biz:1}};
let s1=R.allowanceSplit({year:2026,log,tags,cars,plate:"AA11AAA"});
// car A: 6000 @55p + 1000 of journey c @55p + 1000 @25p = 3850 + 250 = 4100
assert.strictEqual(s1.first,6000); assert.strictEqual(s1.after,2000); assert.strictEqual(s1.amount,3800);
assert.strictEqual(s1.crossId,"b"); assert.strictEqual(s1.marks.b,"Rate changes to 25p"); assert.strictEqual(s1.marks.c,"25p");
let s2=R.allowanceSplit({year:2026,log,tags,cars,plate:"CC33CCC"});
assert.strictEqual(s2.first,4000); assert.strictEqual(s2.after,1000); assert.strictEqual(s2.amount,2450, s2.amount);
let s3=R.allowanceSplit({year:2026,log,tags,cars,plate:"BB22BBB"});
assert.ok(s3.bike); assert.strictEqual(s3.amount,72);
let s4=R.allowanceSplit({year:2025,log,tags,cars,plate:"AA11AAA"});
assert.strictEqual(s4.amount,4050); assert.strictEqual(s4.cross,null);
assert.ok(R.journeysCsv([{id:"b",when:D("2026-08-01T09:00"),miles:2000}],tags,s1.marks).indexOf("Rate changes to 25p")>0);
console.log("mileage rates ok");
}
