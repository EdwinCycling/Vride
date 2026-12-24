// Real Firestore transaction behavior of the Strava store, against the emulator:
//   cd firebase/tests && npx firebase emulators:exec --only firestore --project demo-vride-a18fa \
//     "node ../../netlify/functions/test/emulator/strava-store.emulator.mjs"
import assert from 'node:assert/strict';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { createStore } from '../../strava.mjs';
import { planApiRide, SYNC_CONSENT } from '../../strava/sync.mjs';

if (!process.env.FIRESTORE_EMULATOR_HOST) throw Error('Run inside the Firestore emulator.');
const app = initializeApp({ projectId: process.env.GCLOUD_PROJECT || 'demo-vride-a18fa' }, 'strava-store-emulator');
const db = getFirestore(app), store = createStore(db);
const ride = (id, start) => planApiRide({ id, athlete: { id: 42 }, sport_type: 'Ride', start_date: start, distance: 20000, moving_time: 3000, elapsed_time: 3100, has_heartrate: false }, '42');
const entries = ids => ids.map((id, i) => { const p = ride(id, new Date(Date.UTC(2024, 0, 1 + i, 8)).toISOString()); return [p.id, p.header]; });
const archive = async uid => (await db.collection('users').doc(uid).collection('rideArchive').get()).docs;
let passed = 0; const pass = name => { passed++; console.log('ok -', name); };

await db.collection('stravaConnections').doc('ownerA').set({ accessToken: 'x', refreshToken: 'y', expiresAt: 9999999999, scope: 'read,activity:read_all', athlete: { id: 42 }, syncConsentAt: 1, syncConsentVersion: SYNC_CONSENT });
await db.collection('stravaConnections').doc('ownerB').set({ accessToken: 'b', refreshToken: 'b', expiresAt: 9999999999, scope: 'read,activity:read_all', athlete: { id: 43 }, syncConsentAt: 1, syncConsentVersion: SYNC_CONSENT });
const exportDoc = { schemaVersion: 1, source: 'user-supplied-strava-bulk-export', externalId: '1003', rideType: 'outdoor', calendarYear: 2024, startEpochMs: 1, summaryJson: JSON.stringify({ id: 'strava-export-1003', startedAt: '2024-01-03T08:00:00.000Z', distanceMeters: 20000, movingSeconds: 3000 }), sampleCount: 0, chunkCount: 0, payloadHash: 'b'.repeat(64), migrationId: '' };
await db.doc('users/ownerA/rideArchive/strava-export-1003').set(exportDoc);
await db.doc('users/ownerA/rideArchiveDeleted/strava-export-1004').set({ schemaVersion: 1 });

const batch = entries(['1001', '1002', '1003', '1004', '1005']);
const results = await Promise.all([store.saveSyncHeaders('ownerA', batch, 1), store.saveSyncHeaders('ownerA', batch, 1), store.saveSyncHeaders('ownerA', batch, 1)]);
assert.equal(results.reduce((n, r) => n + r.added, 0), 3, 'concurrent identical batches add each ride once');
const docs = await archive('ownerA');
assert.deepEqual(docs.map(d => d.id).sort(), ['strava-export-1001', 'strava-export-1002', 'strava-export-1003', 'strava-export-1005']);
assert.deepEqual((await db.doc('users/ownerA/rideArchive/strava-export-1003').get()).data(), exportDoc);
assert.equal(docs.find(d => d.id === 'strava-export-1001').data().createdAt.toMillis() > 0, true);
pass('transactional dedupe under contention, export and tombstone respected');

await assert.rejects(store.saveSyncHeaders('ownerA', batch, 2), /Sync permission changed/);
await db.doc('stravaConnections/ownerA').update({ syncConsentAt: 1 });
pass('stale consent aborts the whole transaction');

assert.equal((await archive('ownerB')).length, 0);
const b = await store.saveSyncHeaders('ownerB', entries(['2001']), 1);
assert.equal(b.added, 1); assert.equal((await archive('ownerA')).length, 4);
pass('owner B writes only below users/ownerB');

assert.deepEqual(await store.getArchiveCounts('ownerA'), { total: 4, strava: 3 });
assert.deepEqual(await store.getArchiveCounts('ownerB'), { total: 1, strava: 1 });
pass('archive counts are exact and owner-scoped (aggregation queries)');

const state = await store.getSyncState('ownerA', '42', 1);
const cp = await store.getSyncCheckpoint('ownerA', 'full', { athleteId: '42', consentAt: 1, page: 1, before: 1766570000, after: null });
await Promise.all([store.advanceSync('ownerA', cp, { done: false, firstYear: 2024, latestStartMs: 5, mode: 'full', at: 1 }), store.advanceSync('ownerA', cp, { done: false, firstYear: 2023, latestStartMs: 9, mode: 'full', at: 1 })]);
assert.equal((await db.doc('stravaSyncProgress/ownerA/checkpoints/full').get()).data().page, 2, 'page advances once');
await store.deferSync('ownerA', 123456); await store.deferSync('ownerA', 100);
assert.equal((await store.getSyncState('ownerA', '42', 1)).retryAt, 123456);
assert.equal(state.retryAt, 0);
pass('checkpoint advance is idempotent; rate-limit pause only grows');

const cp2 = await store.getSyncCheckpoint('ownerA', 'full', { athleteId: '42', consentAt: 1, page: 1, before: 1766570000, after: null });
await store.setSyncCheckpointOffset('ownerA', cp2, 50, '1050');
let resumed = await store.getSyncCheckpoint('ownerA', 'full', { athleteId: '42', consentAt: 1, page: 1, before: 1766570000, after: null });
assert.equal(resumed.offset, 50); assert.equal(resumed.offsetId, '1050');
await store.setSyncCheckpointOffset('ownerA', { ...cp2, page: 1 }, 99, '1099');
assert.equal((await db.doc('stravaSyncProgress/ownerA/checkpoints/full').get()).data().offset, 50, 'stale page cannot record an offset');
await store.advanceSync('ownerA', resumed, { done: false, firstYear: 2024, latestStartMs: 5, mode: 'full', at: 1 });
const advanced = (await db.doc('stravaSyncProgress/ownerA/checkpoints/full').get()).data();
assert.equal(advanced.page, 3); assert.equal('offset' in advanced, false); assert.equal('offsetId' in advanced, false);
pass('intra-page resume offset is page-scoped and cleared when the page advances');

await store.deleteConnection('ownerA');
assert.equal((await db.doc('stravaConnections/ownerA').get()).exists, false);
assert.equal((await db.doc('stravaSyncProgress/ownerA').get()).exists, false);
assert.equal((await db.doc('stravaSyncProgress/ownerA/checkpoints/full').get()).exists, false);
assert.equal((await archive('ownerA')).length, 4);
pass('disconnect removes tokens and sync state, keeps rides');
console.log('strava store emulator: ' + passed + ' passed');
process.exit(0);
