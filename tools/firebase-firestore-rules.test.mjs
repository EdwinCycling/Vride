import assert from 'node:assert/strict';

const project = 'demo-vride-a18fa';
const authBase = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1';
const firestoreBase = `http://127.0.0.1:8080/v1/projects/${project}/databases/(default)/documents`;

async function createUser(email) {
  const response = await fetch(`${authBase}/accounts:signUp?key=fake-api-key`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: 'local-test-password', returnSecureToken: true }),
  });
  const responseBody = await response.text();
  assert.equal(response.status, 200, `Auth emulator should create an isolated test user: ${responseBody}`);
  const body = JSON.parse(responseBody);
  return { uid: body.localId, token: body.idToken };
}

async function writeDocument(path, token, fields) {
  const name = `projects/${project}/databases/(default)/documents/${path}`;
  return fetch(`${firestoreBase}:commit`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify({ writes: [{
      update: { name, fields },
      updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
    }] }),
  });
}

const first = await createUser(`first-${Date.now()}@example.test`);
const second = await createUser(`second-${Date.now()}@example.test`);
const personalPath = `users/${first.uid}/privateData/vride-settings-v1`;
const fields = {
  key: { stringValue: 'vride-settings-v1' },
  value: { stringValue: '{"sound":false}' },
  byteLength: { integerValue: '15' },
  chunkCount: { integerValue: '0' },
  revision: { integerValue: '1' },
};

const ownWrite = await writeDocument(personalPath, first.token, fields);
const ownWriteBody = await ownWrite.text();
assert.equal(ownWrite.status, 200, `an authenticated owner can write a personal settings document: ${ownWriteBody}`);
const ownRead = await fetch(`${firestoreBase}/${personalPath}`, { headers: { Authorization: `Bearer ${first.token}` } });
assert.equal(ownRead.status, 200, 'an owner can read their own personal data');
const crossRead = await fetch(`${firestoreBase}/${personalPath}`, { headers: { Authorization: `Bearer ${second.token}` } });
assert.ok([401, 403].includes(crossRead.status), 'a different signed-in user cannot read personal data');
const crossWrite = await writeDocument(personalPath, second.token, fields);
assert.ok([401, 403].includes(crossWrite.status), 'a different signed-in user cannot write personal data');
const anonymousRead = await fetch(`${firestoreBase}/${personalPath}`);
assert.ok([401, 403].includes(anonymousRead.status), 'anonymous users cannot read personal data');
const stravaWrite = await writeDocument(`stravaConnections/${first.uid}`, first.token, { refreshToken: { stringValue: 'must-not-be-client-writable' } });
assert.ok([401, 403].includes(stravaWrite.status), 'Strava token collections remain server-only');

console.log('Firestore rules emulator checks passed: owner, cross-user, anonymous, and server-only paths.');
