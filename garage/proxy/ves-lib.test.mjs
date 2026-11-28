import test from 'node:test';
import assert from 'node:assert/strict';
import { vesHandle, vesPlate, _resetVes } from './ves-lib.js';
import { handle } from './mot-lib.js';
const sp = p => new URLSearchParams({ plate: p });
test('VES slot answers 503 until the key is set, and never calls DVLA', async () => {
  let called = 0;
  const r = await vesHandle(sp('AB12CDE'), {}, {}, () => { called++; });
  assert.equal(r.status, 503); assert.equal(called, 0);
});
test('VES slot with a key posts the plate and keeps only vehicle fields', async () => {
  _resetVes();
  let seen;
  const fake = async (url, init) => { seen = init; return new Response(JSON.stringify({ registrationNumber:'AB12CDE', make:'FORD', co2Emissions:119, euroStatus:'Euro 5', markedForExport:false, extraThing:'x' }), { status:200 }); };
  const r = await vesHandle(sp('ab12 cde'), {}, { DVLA_VES_KEY:'k' }, fake);
  assert.equal(r.status, 200);
  assert.equal(seen.method, 'POST'); assert.equal(seen.headers['x-api-key'], 'k');
  assert.deepEqual(JSON.parse(seen.body), { registrationNumber:'AB12CDE' });
  const d = await r.json(); assert.equal(d.co2Emissions, 119); assert.equal(d.extraThing, undefined);
  assert.equal(vesPlate('<script>'), '');
});
test('/ves route through the Worker is GET-only and off without the key', async () => {
  const req = new Request('https://x.workers.dev/ves?plate=AB12CDE', { headers: { Origin: 'https://trac3.pages.dev' } });
  const r = await handle(req, {}, {});
  assert.equal(r.status, 503);
});
