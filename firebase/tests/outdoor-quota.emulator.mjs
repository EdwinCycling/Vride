import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { createOutdoorQuota, outdoorQuotaConfig } from '../../netlify/functions/outdoor-routing/quota.mjs';
import { createOutdoorRoutingHandler } from '../../netlify/functions/outdoor-routing/core.mjs';

// Fail closed if someone invokes this without an explicitly local demo emulator.
const projectId = 'demo-vride-sec04';
const hostPort = process.env.FIRESTORE_EMULATOR_HOST;
if (!/^127\.0\.0\.1:\d+$/.test(hostPort || '') || process.env.GCLOUD_PROJECT !== projectId) {
  throw Error('Run only with the explicit demo-vride-sec04 local Firestore emulator.');
}
const [host, rawPort] = hostPort.split(':');
const require = createRequire(import.meta.url);
const { initializeApp, deleteApp } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const { initializeTestEnvironment, assertFails } = require('@firebase/rules-unit-testing');
const { collection, doc, getDoc, getDocs, setDoc } = require('firebase/firestore');
const rules = await readFile(new URL('../../firestore.rules', import.meta.url), 'utf8');
const env = await initializeTestEnvironment({ projectId, firestore: { host, port: Number(rawPort), rules } });
const apps = ['a', 'b'].map(id => initializeApp({ projectId }, 'sec04-test-' + id));
const [dbA, dbB] = apps.map(app => getFirestore(app));
const start = Date.parse('2027-01-01T10:00:00Z');
let at = start;
const quota = (db, changes = {}) => createOutdoorQuota({ db, clock: () => at, config: { ...outdoorQuotaConfig(), ...changes } });
const ask = (q, uid, routeUnits = 1, wantsWind = false, provider = 'ors') => q.reserve({ uid, routeUnits, wantsWind, provider });
const hash = uid => createHash('sha256').update(uid).digest('hex');
const shard = uid => parseInt(hash(uid).slice(0, 8), 16) % 4;
const ownRef = uid => dbA.collection('vrideOutdoorOwners').doc(hash(uid));
const reset = async () => { await env.clearFirestore(); at = start; };
const settledAllowed = results => results.filter(row => row.status === 'fulfilled' && row.value.allowed).length;

try {
  await reset();
  const a = quota(dbA), b = quota(dbB);
  const uid = 'synthetic-owner';
  // Fill the budget across separate minute windows, then contend at the cap
  // using two independent real Admin SDK clients, not a transaction test double.
  for (let i = 0; i < 5; i++) {
    assert.equal((await ask(i % 2 ? a : b, uid, 5)).allowed, true);
    at += 100_000;
  }
  assert.equal((await ask(a, uid, 1)).allowed, true);
  at += 100_000;
  const contested = await Promise.allSettled(Array.from({ length: 8 }, (_, i) => ask(i % 2 ? a : b, uid)));
  assert.ok(settledAllowed(contested) > 0 && settledAllowed(contested) <= 4);
  const owner = (await ownRef(uid).get()).data();
  assert.equal(owner.route, 26 + settledAllowed(contested));
  assert.deepEqual(Object.keys(owner).sort(), ['day', 'route', 'wind']);
  assert.equal(owner.wind, 0);
  // If genuine transaction contention denied an attempt, finish any remaining
  // allowance serially, never treating failed reservations as admitted.
  at += 100_000;
  for (let i = owner.route; i < 30; i++) assert.equal((await ask(b, uid)).allowed, true);
  assert.equal((await ask(a, uid)).reason, 'owner');
  assert.equal((await ownRef(uid).get()).data().route, 30);
  console.log('real Firestore owner budget:', 30, '; concurrent admitted:', settledAllowed(contested));

  // Defaults are explicit Admin-only, including reads of known document IDs,
  // collection queries, subcollections and unknown default-denied locations.
  await a.block('ors', '120');
  const clients = [env.authenticatedContext(uid).firestore(), env.authenticatedContext('synthetic-peer').firestore(), env.unauthenticatedContext().firestore(), env.authenticatedContext('synthetic-anon', { firebase: { sign_in_provider: 'anonymous' } }).firestore()];
  for (const client of clients) {
    for (const [name, id] of [['vrideOutdoorOwners', hash(uid)], ['vrideOutdoorQuota', 'ors-' + shard(uid)], ['vrideOutdoorBreaker', 'ors']]) {
      await assertFails(getDoc(doc(client, name, id)));
      await assertFails(getDocs(collection(client, name)));
      await assertFails(setDoc(doc(client, name, id), { route: 0 }));
    }
    await assertFails(getDoc(doc(client, 'unknownSyntheticCollection', 'x')));
    await assertFails(setDoc(doc(client, 'vrideOutdoorOwners', hash(uid), 'nested', 'x'), { route: 0 }));
  }
  console.log('quota collection/client rule checks passed');

  await reset();
  const globalA = quota(dbA, { orsDay: 20, orsMinute: 20 }), globalB = quota(dbB, { orsDay: 20, orsMinute: 20 });
  const byShard = Array.from({ length: 4 }, () => []);
  for (let i=0; byShard.some(list => list.length < 2); i++) {
    const id = 'global-synthetic-' + i, bucket = byShard[shard(id)];
    if (bucket.length < 2) bucket.push(id);
  }
  const globalBurst = await Promise.allSettled(byShard.flatMap(ids => [ask(globalA, ids[0], 5), ask(globalB, ids[1], 5)]));
  assert.equal(settledAllowed(globalBurst), 4, 'each shard grants exactly one five-unit reservation');
  const docs = await dbA.collection('vrideOutdoorQuota').get();
  assert.equal(docs.size, 4);
  let total = 0;
  for (const d of docs.docs) {
    const row = d.data();
    assert.deepEqual(Object.keys(row).sort(), ['day', 'minute']);
    total += row.day.reduce((sum, item) => sum + item.units, 0);
    assert.equal(row.minute.reduce((sum, item) => sum + item.units, 0), 5);
  }
  assert.equal(total, 20);
  at += 120_000;
  assert.equal((await ask(globalA, 'late-synthetic', 1)).reason, 'global');
  at += 86_400_000 + 900_000;
  assert.equal((await ask(globalB, 'late-synthetic', 1)).allowed, true);
  console.log('real Firestore global cap:', total, 'across 4 shards');

  await reset();
  await Promise.all([a.block('ors', '120'), b.block('ors', '300')]);
  assert.equal((await dbA.collection('vrideOutdoorBreaker').doc('ors').get()).data().until, at + 300_000);
  assert.equal((await ask(a, 'circuit-synthetic')).reason, 'provider');
  at += 300_001;
  assert.equal((await ask(b, 'circuit-synthetic')).allowed, true);
  await a.block('wind', '120');
  assert.equal((await ask(b, 'wind-synthetic', 1, true, 'brouter')).wind, false);
  console.log('real shared breaker and optional wind verified');

  // Ensure corruption prevents dispatch via the actual HTTP handler; all fetches
  // are test-only stubs and must never reach an outside routing provider.
  await reset();
  const corrupt = 'corrupt-synthetic';
  await dbA.collection('vrideOutdoorQuota').doc('ors-' + shard(corrupt)).set({ broken: true });
  let fetched = 0;
  const handler = createOutdoorRoutingHandler({ verifyIdToken: async () => ({ uid: corrupt, firebase: { sign_in_provider: 'password' } }), quota: a, now: () => at, getApiKey: () => 'synthetic', fetchImpl: async () => { fetched++; throw Error('No external fetch permitted'); } });
  const request = new Request('https://vride.test/api/outdoor-route', { method: 'POST', headers: { authorization: 'Bearer test-only' }, body: JSON.stringify({ mode: 'via', points: [[4.4,52.07],[4.45,52.08]], profile: 'road', avoidFerries: true, speedKmh: 25, sendToRouter: true }) });
  assert.equal((await handler(request)).status, 503);
  assert.equal(fetched, 0);
  console.log('corrupt durable state fails closed before dispatch, no external I/O');
  console.log('SEC-04 real Firestore emulator checks passed.');
} finally {
  await env.cleanup();
  await Promise.all(apps.map(deleteApp));
}
