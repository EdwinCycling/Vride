import test from 'node:test';
import assert from 'node:assert/strict';
import { companionPairUrl, HOSTED_COMPANION_ORIGIN } from '../assets/companion-pair-url.mjs';
import { createQrSvg } from '../assets/vendor/qrcode/qr-code.mjs';

const id = '12345678-1234-4234-8234-123456789abc';
const token = 'abcdefghijklmnopqrstuvwxyz0123456789ABCDEFG';

test('a loopback desktop links the phone to the hosted remote', () => {
  for (const origin of ['http://localhost:8791', 'http://127.0.0.1:8888', 'http://[::1]:8888']) {
    const url = new URL(companionPairUrl(origin, id, token));
    assert.equal(url.origin, HOSTED_COMPANION_ORIGIN);
    assert.equal(url.pathname, '/remote');
    assert.equal(url.search, '');
    assert.equal(url.hash, `#pair=${id}.${token}`);
  }
});

test('a deployed desktop pairs with its own deployment', () => {
  const origin = 'https://deploy-preview-6--vride-cycling.netlify.app';
  assert.equal(companionPairUrl(origin, id, token), `${origin}/remote#pair=${id}.${token}`);
});

test('the browser produces a QR SVG with a quiet zone for the pairing URL', () => {
  const first = createQrSvg(companionPairUrl('http://localhost:8791', id, token));
  const second = createQrSvg(companionPairUrl('http://localhost:8791', id, `${token}x`));
  assert.match(first, /^<svg xmlns="http:\/\/www.w3.org\/2000\/svg" width="320" height="320" viewBox=/);
  assert.match(first, /fill="#FFFFFF"/i);
  assert.match(first, /stroke="#000000"/i);
  assert.notEqual(first, second);
  assert.throws(() => createQrSvg('x'.repeat(1025)));
});
