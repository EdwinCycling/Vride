import test from 'node:test';
import assert from 'node:assert/strict';
import { listSources, inspectSource } from '../firebase/local-migration.mjs';

function storage(entries) {
  const data = new Map(entries);
  return { get length() { return data.size; }, key: i => [...data.keys()][i] ?? null,
    getItem: key => data.get(key) ?? null };
}

test('finds only sources containing known migratable data', () => {
  const db = storage([['vride-settings-v1', '{}'], ['account:abc:icsa-activities-v1', '[]'],
    ['account:other:secret', 'secret'], ['other-app', 'data']]);
  assert.deepEqual(listSources(db), [{type:'legacy', id:null}, {type:'account', id:'abc'}]);
});

test('keeps accounts separate and excludes active rides and unrelated data', () => {
  const db = storage([['account:a:icsa-activities-v1','[{"id":"a"}]'],
    ['account:b:icsa-activities-v1','[{"id":"b"}]'],
    ['account:a:icsa-active-ride-v1','private'], ['account:a:vride-token','secret']]);
  const result = inspectSource(db, {type:'account', id:'a'});
  assert.deepEqual({...result.values}, {'icsa-activities-v1':'[{"id":"a"}]'});
  assert.deepEqual(result.errors, []);
  assert.throws(() => inspectSource(db, {type:'account', id:'a:other'}), TypeError);
});

test('reports oversized values without silently exporting them', () => {
  const result = inspectSource(storage([['vride-settings-v1', 'x'.repeat(8 * 1024 * 1024 + 1)]]), {type:'legacy'});
  assert.deepEqual({...result.values}, {});
  assert.deepEqual(result.errors, [{key:'vride-settings-v1', reason:'too-large'}]);
});
