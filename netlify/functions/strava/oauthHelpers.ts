// Vride uses Firebase bearer authentication and server-side Firestore OAuth
// state. No browser session cookie or popup is needed for the redirect flow.
export function isAllowedRequestOrigin(origin: string | null, expected: string | undefined): boolean {
  if (!origin || !expected) return false;
  try { return new URL(origin).origin === origin && origin === new URL(expected).origin; }
  catch { return false; }
}

export function needsTokenRefresh(expiresAt: number, now: number): boolean {
  return !Number.isFinite(expiresAt) || expiresAt <= now / 1000 + 60;
}

export function getRedirectUri(appUrl: string): string {
  const url = new URL(appUrl);
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && ['localhost','127.0.0.1'].includes(url.hostname)))
    throw new Error('A secure application origin is required.');
  return url.origin + '/auth/callback';
}
