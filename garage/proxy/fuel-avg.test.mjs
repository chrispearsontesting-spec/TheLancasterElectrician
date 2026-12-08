import test from 'node:test';
import assert from 'node:assert/strict';
import { handle } from './mot-lib.js';
// pickPrice returns { price, grade }; /fuel-avg must average the number inside it.
test('/fuel-avg returns per-grade UK averages from the cached national snapshot', async () => {
  const three = [
    { id: 'a', brand: 'Shell', lat: 54, lng: -2.8, prices: { E10: 140.0, E5: 150.0, B7: 150.0, SDV: 160.0 } },
    { id: 'b', brand: 'BP', lat: 54.01, lng: -2.8, prices: { E10: 142.0, B7: 152.0 } },
    { id: 'c', brand: 'Tesco', lat: 54.02, lng: -2.8, prices: { E10: 141.0, B7: 151.0 } }
  ];
  const stations = [];
  for (let i = 0; i < 63; i++) stations.push(Object.assign({}, three[i % 3], { id: 's' + i }));
  const kv = { async get(k) { return k === 'fuel:national' ? { at: Date.now(), updated: '2026-12-08', provider: 'fuel-finder', stations } : null; }, async put() {} };
  const r = await handle(new Request('https://x.workers.dev/fuel-avg', { headers: { Origin: 'https://thelancasterelectrician.com' } }), { GARAGE_CONTACTS: kv }, {});
  const j = await r.json();
  assert.equal(r.status, 200);
  assert.equal(j.provider, 'fuel-finder');
  assert.equal(j.e10_ppl, 141); assert.equal(j.petrol_ppl, 141);
  assert.equal(j.b7_ppl, 151); assert.equal(j.diesel_ppl, 151);
  assert.equal(j.e5_ppl, 150); assert.equal(j.sdv_ppl, 160);
  assert.equal(j.b10_ppl, null);
  assert.equal(j.count, 63);
});
