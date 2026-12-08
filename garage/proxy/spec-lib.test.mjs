import test from 'node:test';
import assert from 'node:assert/strict';
import { specKey, cleanFields, consensus, communitySave, communityGet, rdwLookup, specHandle, _resetSpec } from './spec-lib.js';
import { vesLookup, _resetVes } from './ves-lib.js';
import { handle, vesTaxAnswer } from './mot-lib.js';
const kv = () => { const m = new Map(); return { m, async get(k) { return m.has(k) ? JSON.parse(m.get(k)) : null; }, async put(k, v) { m.set(k, v); } }; };
const car = { make: 'Volvo', model: 'xc60', year: 2012, cc: 2400, fuel: 'DIESEL' };
test('key is normalised and needs make, model and year', () => {
  assert.equal(specKey(car), 'spec1|VOLVO|XC60|-|2012|2400|D');
  assert.equal(specKey({ ...car, make: 'volvo ', model: 'XC60!' }), specKey(car));
  assert.equal(specKey({ ...car, variant: 'D5 SE' }), 'spec1|VOLVO|XC60|D5 SE|2012|2400|D');
  assert.equal(specKey({ make: 'Volvo', model: '', year: 2012 }), '');
  assert.equal(specKey({ ...car, year: 'x' }), '');
  assert.equal(specKey({ ...car, make: 'Mercedes Benz' }).split('|')[1], 'MERCEDES-BENZ');
});
test('field values are range-checked and junk is dropped', () => {
  assert.deepEqual(cleanFields({ bhp: '205', tq: 'abc', s060: '8.34', mph: '9999', kg: '1809', tank: '70', mpg: '' }), { bhp: 205, s060: 8.3, kg: 1809, tank: 70 });
  assert.deepEqual(cleanFields(new URLSearchParams('bhp=150&tank=5')), { bhp: 150 });
});
test('consensus is the most common of the newest values, newest wins a tie', () => {
  assert.deepEqual(consensus([60, 70, 70]), { v: 70, n: 2, of: 3 });
  assert.equal(consensus([60, 70]).v, 70);
  assert.equal(consensus([]), null);
});
test('a saved value comes back for the next owner, also a year either side', async () => {
  _resetSpec();
  const env = { GARAGE_CONTACTS: kv() };
  const s1 = await communitySave(car, { tank: 70, bhp: 205 }, env, '2026-12-08');
  assert.equal(s1.saved, true);
  const g = await communityGet({ ...car, year: 2013 }, env);
  assert.equal(g.fields.tank.v, 70); assert.equal(g.fields.bhp.v, 205);
  const g2 = await communityGet({ ...car, year: 2016 }, env);
  assert.deepEqual(g2.fields, {});
  // a correction from two people beats one old value
  await communitySave(car, { tank: 67 }, env); await communitySave(car, { tank: 67 }, env);
  assert.equal((await communityGet(car, env)).fields.tank.v, 67);
  assert.equal((await communitySave(car, {}, env)).saved, false);
});
test('a variant save is found by variant, and the plain car still finds the plain record', async () => {
  const env = { GARAGE_CONTACTS: kv() };
  await communitySave({ ...car, variant: 'D5 SE' }, { kg: 1810 }, env);
  assert.equal((await communityGet({ ...car, variant: 'D5 SE' }, env)).fields.kg.v, 1810);
  assert.deepEqual((await communityGet(car, env)).fields, {});
});
const rdwFake = (calls) => async (url) => {
  calls.push(url);
  if (url.includes('m9d7-ebf2')) return new Response(JSON.stringify([1, 2, 3, 4].map(i => ({ kenteken: 'K' + i, handelsbenaming: 'XC60', massa_rijklaar: String(1800 + i) }))), { status: 200 });
  return new Response(JSON.stringify([1, 2, 3, 4].map(i => ({ kenteken: 'K' + i, brandstof_omschrijving: 'Diesel', nettomaximumvermogen: String(150 + i) }))), { status: 200 });
};
test('RDW lookup gives median power and kerb weight, and is cached', async () => {
  _resetSpec();
  const env = { GARAGE_CONTACTS: kv() }, calls = [];
  const r = await rdwLookup(car, env, rdwFake(calls));
  assert.equal(r.kg, 1803); assert.ok(Math.abs(r.bhp - 152.5 * 1.34102) < 1);
  const n = calls.length; await rdwLookup(car, env, rdwFake(calls)); assert.equal(calls.length, n);
  assert.equal(calls.some(u => /api[_-]?key/i.test(u)), false);
});
test('RDW answers nothing when engines are too different, or on an electric car', async () => {
  _resetSpec();
  const mixed = async (url) => url.includes('m9d7-ebf2') ? new Response(JSON.stringify([1, 2, 3].map(i => ({ kenteken: 'K' + i, handelsbenaming: 'XC60', massa_rijklaar: String(1500 * i) }))), { status: 200 }) : new Response(JSON.stringify([1, 2, 3].map(i => ({ kenteken: 'K' + i, brandstof_omschrijving: 'Diesel', nettomaximumvermogen: String(80 * i) }))), { status: 200 });
  assert.equal(await rdwLookup(car, {}, mixed), null);
  assert.equal(await rdwLookup({ ...car, fuel: 'ELECTRIC' }, {}, mixed), null);
  assert.equal(await rdwLookup(car, {}, async () => { throw new Error('down'); }), null);
});
test('/spec route: needs make and model, saves with a limit, never returns the key', async () => {
  _resetSpec(); _resetVes();
  const env = { GARAGE_CONTACTS: kv(), DVLA_VES_KEY: 'SECRET-KEY-123' };
  const bad = await specHandle(new URLSearchParams('year=2012'), {}, env);
  assert.equal(bad.status, 400);
  const sv = await specHandle(new URLSearchParams('save=1&make=Volvo&model=XC60&year=2012&cc=2400&fuel=diesel&tank=70'), {}, env, '1.1.1.1');
  assert.equal(sv.status, 200); assert.equal((await sv.json()).saved, true);
  const fake = async (url, init) => url.includes('driver-vehicle-licensing') ? new Response(JSON.stringify({ registrationNumber: 'AB12CDE', co2Emissions: 179, euroStatus: 'Euro 5', yearOfManufacture: 2012, engineCapacity: 2400, fuelType: 'DIESEL' }), { status: 200 }) : new Response('[]', { status: 200 });
  const g = await specHandle(new URLSearchParams('make=Volvo&model=XC60&year=2012&cc=2400&fuel=diesel&plate=ab12 cde'), {}, env, '1.1.1.1', fake);
  const body = await g.json(); const text = JSON.stringify(body);
  assert.equal(body.community.tank.v, 70); assert.equal(body.dvla.co2, 179); assert.equal(text.includes('SECRET'), false);
  for (let i = 0; i < 25; i++) await specHandle(new URLSearchParams('save=1&make=Volvo&model=XC60&year=2012&cc=2400&fuel=diesel&tank=71'), {}, env, '9.9.9.9');
  const lim = await specHandle(new URLSearchParams('save=1&make=Volvo&model=XC60&year=2012&cc=2400&fuel=diesel&tank=71'), {}, env, '9.9.9.9');
  assert.equal(lim.status, 429);
  const noPlate = await specHandle(new URLSearchParams('make=Volvo&model=XC60&year=2012&cc=2400&fuel=diesel'), {}, {}, '2.2.2.2', async () => new Response('[]', { status: 200 }));
  assert.equal(noPlate.status, 200);
});
test('/spec through the Worker keeps the origin lock', async () => {
  const r = await handle(new Request('https://x.workers.dev/spec?make=Volvo&model=XC60&year=2012'), {}, {});
  assert.equal(r.status, 403);
  const ok = await handle(new Request('https://x.workers.dev/spec?make=Volvo&model=XC60&year=2012', { headers: { Origin: 'https://thelancasterelectrician.com' } }), {}, {});
  assert.notEqual(ok.status, 403);
});
test('DVLA lookup: 404, 429 and network errors never throw or leak the key', async () => {
  _resetVes();
  const env = { DVLA_VES_KEY: 'SECRET-KEY-123' };
  assert.equal((await vesLookup('AB12CDE', env, async () => new Response('{}', { status: 404 }))).status, 404);
  assert.equal((await vesLookup('AB12CDF', env, async () => new Response('{}', { status: 429 }))).status, 503);
  const e = await vesLookup('AB12CDG', env, async () => { throw new Error('SECRET-KEY-123 boom'); });
  assert.equal(e.status, 502); assert.equal(JSON.stringify(e).includes('SECRET'), false);
  assert.equal((await vesLookup('AB12CDH', {}, async () => { throw 1; })).status, 503);
});
test('DVLA tax answer matches the shape the app already reads', () => {
  const a = vesTaxAnswer('SB61LGZ', { taxStatus: 'Taxed', taxDueDate: '2027-10-01', motStatus: 'Valid', motExpiryDate: '2027-08-16', co2Emissions: 179, euroStatus: 'Euro 5' });
  assert.equal(a.tax, 'Taxed'); assert.equal(a.mot, 'Expires: 16 August 2027'); assert.match(a.raw, /Tax due: 1 October 2027/); assert.equal(a.dvla.taxDueDate, '2027-10-01');
  const s = vesTaxAnswer('AB12CDE', { taxStatus: 'SORN', motStatus: 'Not valid', motExpiryDate: '2020-01-02' });
  assert.equal(s.tax, 'SORN'); assert.match(s.raw, /SORN/); assert.match(s.mot, /^Expired/);
  assert.equal(vesTaxAnswer('AB12CDE', { taxStatus: 'Untaxed', motStatus: 'No details held by DVLA' }).mot, 'No MOT');
});
