import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_LOGIN_AGE_MS, loginSessionExpiresAt } from '../firebase/session-policy.mjs';

test('login expires fourteen days after Firebase auth_time', () => {
  const authTime = 1_800_000_000;
  assert.equal(loginSessionExpiresAt(authTime), authTime * 1000 + 14 * 24 * 60 * 60 * 1000);
  assert.equal(MAX_LOGIN_AGE_MS, 14 * 24 * 60 * 60 * 1000);
});

test('invalid or missing Firebase auth_time is rejected', () => {
  for (const value of [undefined, null, '1800000000', 0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1]) {
    assert.throws(() => loginSessionExpiresAt(value), TypeError);
  }
});
