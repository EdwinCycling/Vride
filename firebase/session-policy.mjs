export const MAX_LOGIN_AGE_MS = 14 * 24 * 60 * 60 * 1000;

export function loginSessionExpiresAt(authTimeSeconds) {
  if (!Number.isSafeInteger(authTimeSeconds) || authTimeSeconds < 1) {
    throw new TypeError('Firebase sign-in time is unavailable.');
  }
  return authTimeSeconds * 1000 + MAX_LOGIN_AGE_MS;
}
