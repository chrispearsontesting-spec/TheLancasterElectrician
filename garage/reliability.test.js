import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const mem = {};
globalThis.localStorage = { getItem:k => (k in mem ? mem[k] : null), setItem:(k,v) => { mem[k]=String(v); }, removeItem:k => { delete mem[k]; } };
await import('./reliability.js');
await import('./outlook.js');
globalThis.window = globalThis; await import('./ved.js');
await import('./buy-compare.js');
const here = new URL('.', import.meta.url).pathname;
for (const f of ['data/mot-rel.js','data/survival-uk.js','data/safetygate-cars.js','data/nhtsa-notes.js'].map(x => here + x)) if (fs.existsSync(f)) (0,eval)(fs.readFileSync(f,'utf8'));
const R = globalThis.T3Rel, C = globalThis.T3Compare;
const Y = new Date().getFullYear();
const t = (d, m, defects=[], extra={}) => Object.assign({ completedDate:d, testResult:'PASSED', odometerValue:String(m), odometerUnit:'mi', odometerResultType:'READ', defects }, extra);

test('model MOT record: Focus diesel finds a model cell with real counts', () => {
  const r = R.motRel('FORD','FOCUS','Diesel',9,90000,9000);
  assert.ok(r, 'needs data/mot-rel.js');
  assert.equal(r.level, 'model'); assert.equal(r.conf, 'High');
  assert.ok(r.n > 1000 && r.pass > 0.4 && r.pass < 0.95);
  assert.ok(r.nextCost > 0 && r.ukNextCost > 0);
  assert.equal(r.comps.length, 9);
  assert.equal(R.motRel('ZZZZ','NOPE','Petrol',9,50000,8000).level, 'uk');
});
test('text scan picks up structural rust, oil and repeats', () => {
  const s = R.textScan([
    t('2022-03-01',60000,[{type:'ADVISORY',text:'Nearside sill corroded'}]),
    t('2023-03-01',70000,[{type:'MAJOR',text:'Offside sill excessively corroded'},{type:'ADVISORY',text:'Oil leak, but not excessive'}]),
    t('2024-03-01',80000,[{type:'ADVISORY',text:'Engine oil leak'}])]);
  const k = Object.fromEntries(s.hits.map(h=>[h.k,h]));
  assert.ok(k.rustS && k.rustS.fails === 1 && k.rustS.repeat);
  assert.ok(k.oil && k.oil.tests === 2);
  assert.ok(!k.rust, 'plain rust not double counted');
  assert.ok(s.penalty > 0 && s.penalty <= 24);
});
test('clocking: rollback is red, gaps and unread are amber, clean history has no flags', () => {
  const back = R.clocking([t('2021-01-01',80000), t('2022-01-01',90000), t('2023-01-01',60000)], 9000);
  assert.equal(back.flags[0].lvl, 'red');
  const gap = R.clocking([t('2018-01-01',30000), t('2021-06-01',40000)], 9000);
  assert.ok(gap.flags.some(f=>f.k==='gap' && f.lvl==='amber'));
  const unread = R.clocking([t('2021-01-01',0,[],{odometerResultType:'UNREADABLE'}), t('2022-01-01',0,[],{odometerResultType:'UNREADABLE'}), t('2023-01-01',50000)], 9000);
  assert.ok(unread.flags.some(f=>f.k==='unread' && f.lvl==='amber'));
  const ok = R.clocking([t('2021-01-01',30000), t('2022-01-01',39000), t('2023-01-01',48000)], 9000);
  assert.equal(ok.flags.length, 0); assert.ok(Math.abs(ok.perYear-9000)<50);
});
test('clean air zones follow the Euro 4 petrol / Euro 6 diesel rule', () => {
  assert.equal(R.caz('diesel','2016-03-01').ok, true);
  assert.equal(R.caz('diesel','2012-03-01').ok, false);
  assert.equal(R.caz('diesel','2014-06-01').ok, null);
  assert.equal(R.caz('petrol','2008-03-01').ok, true);
  assert.equal(R.caz('petrol','1999-03-01').ok, false);
  assert.equal(R.caz('diesel','2012-03-01',null,'Euro 6').ok, true, 'V5C Euro status wins');
});
test('recall severity: fire, airbags, brakes and steering count 3', () => {
  assert.equal(R.severity({group:'brakes',concern:'pipe may chafe'}), 3);
  assert.equal(R.severity({group:'engine',concern:'risk of fire'}), 3);
  assert.equal(R.severity({group:'gearbox',concern:'clutch plate'}), 2);
  assert.equal(R.severity({group:'labels',concern:'tyre label wrong'}), 1);
});
test('survival lookup finds Focus and Mercedes C Class', () => {
  if (!globalThis.T3_SURVIVAL) return;
  const f = R.survival('FORD','FOCUS',2012); assert.ok(f && f.idx > 0 && f.pct > 0);
  assert.ok(R.survival('MERCEDES-BENZ','C220 CDI',2012));
});
test('CO2 from official NEDC mpg', () => {
  assert.equal(R.co2FromMpg(65.7,'diesel','NEDC'), Math.round(282.480936/65.7*26.5));
  assert.equal(R.co2FromMpg(50,'petrol','WLTP'), null);
});
test('hidden slots stay off without a key or affiliate id', async () => {
  assert.deepEqual(R.checkLinks('AB12CDE'), []);
  assert.equal(await R.fetchVes('AB12CDE'), null);
});

function car(plate, make, model, fuel, year, tests, extra={}) {
  return { plate, name:`${make} ${model}`, fuel:/diesel/i.test(fuel)?'diesel':'petrol', mpg:extra.mpg||50, official:extra.mpg||50, scheme:'NEDC',
    info:{ make, model, fuel, year, engine:extra.cc||1498, name:`${make} ${model}`, raw:{ hasOutstandingRecall:extra.recall||'No', firstUsedDate:`${year}-06-01` }, tests } };
}
const monthCost = (mpg) => 1000/mpg*4.546*1.75;
const good = car('AA11AAA','TOYOTA','YARIS','Petrol',Y-8,[t(`${Y-2}-03-01`,40000),t(`${Y-1}-03-01`,47000),t(`${Y}-03-01`,54000)]);
const clocked = car('BB22BBB','FORD','FIESTA','Petrol',Y-8,[t(`${Y-2}-03-01`,70000),t(`${Y-1}-03-01`,78000),t(`${Y}-03-01`,41000)],{mpg:60});

test('a red-flagged car is never the better buy, and flags show above the score', () => {
  const r = C.compare(C.prep(clocked), C.prep(good), { miles:10000, monthCost });
  assert.ok(r.redA.length);
  assert.notEqual(r.best, 'a');
  const h = C.html(r);
  assert.ok(h.indexOf('t3flag red') > 0 && h.indexOf('t3flag red') < h.indexOf('t3scores'));
  assert.ok(/red flag/i.test(r.verdict));
});
test('winner gap needs 5/8/12 points by confidence; missing data is listed', () => {
  const r = C.compare(C.prep(good), C.prep(good), { miles:10000, monthCost });
  assert.equal(r.best, '');
  assert.equal(r.gapNeed, {High:5,Medium:8,Low:12}[r.conf]);
  assert.ok(Array.isArray(r.missing.a));
  assert.ok(/Based on 3 MOTs/.test(C.html(r)));
});
test('ULEZ charge is added only when days are set and the car is charged', () => {
  const old = car('CC33CCC','FORD','FOCUS','Diesel',2012,[t('2024-03-01',90000),t('2025-03-01',99000)],{mpg:55});
  const a = C.compare(C.prep(old), C.prep(good), { miles:10000, monthCost, store:{zone:'london',zoneDays:0} });
  const b = C.compare(C.prep(old), C.prep(good), { miles:10000, monthCost, store:{zone:'london',zoneDays:4} });
  assert.equal(a.zoneA, 0); assert.equal(b.zoneA, 12.5*4*12); assert.equal(b.zoneB, 0);
  assert.ok(b.runA - a.runA === 600);
});
test('NCAP shows plain text with the test year, no star art', () => {
  const h = C.html(C.compare(C.prep(good), C.prep(clocked), { miles:10000, monthCost }));
  assert.ok(!/<img|svg/i.test(h.replace(/t3[a-z]+/g,'')));
  assert.ok(/Sources and credits/.test(h));
  assert.ok(/Open Government Licence/.test(C.creditsHtml()) && /CC0/.test(C.creditsHtml()));
});
