import test from 'node:test';
import assert from 'node:assert/strict';
import { createCompanionQrHandler } from '../companion-qr-core.mjs';

const origin = 'https://vride-cycling.netlify.app';
const pairUrl = `${origin}/remote#pair=12345678-1234-4234-8234-123456789abc.abcdefghijklmnopqrstuvwxyz0123456789ABCDEFG`;
function request(url = pairUrl, { method = 'POST', requestOrigin = `${origin}/api/companion/qr`, headerOrigin = origin } = {}) {
  return new Request(requestOrigin, { method, headers: { Origin: headerOrigin, 'Content-Type': 'application/json' },
    ...(method === 'POST' ? { body: JSON.stringify({ pairUrl: url }) } : {}) });
}

test('creates a QR only for a same-origin remote pairing link', async () => {
  let passedUrl = '';
  const handler = createCompanionQrHandler({ createQr: async value => { passedUrl = value; return 'data:image/png;base64,qr'; } });
  const response = await handler(request());
  assert.equal(response.status, 200);
  assert.equal(passedUrl, pairUrl);
  assert.deepEqual(await response.json(), { qrDataUrl: 'data:image/png;base64,qr' });
  assert.equal(response.headers.get('cache-control'), 'no-store');
});

test('rejects cross-origin, malformed, and non-POST QR requests', async () => {
  const handler = createCompanionQrHandler({ createQr: async () => { throw new Error('should not run'); } });
  assert.equal((await handler(request(pairUrl, { headerOrigin: 'https://attacker.example' }))).status, 403);
  assert.equal((await handler(request('https://attacker.example/remote#pair=123'))).status, 400);
  assert.equal((await handler(request(`${origin}/#pair=123`))).status, 400);
  assert.equal((await handler(request(pairUrl, { method: 'GET' }))).status, 405);
});
