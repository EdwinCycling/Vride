// A phone cannot reach the desktop's loopback address. The hosted remote
// connects to the same Firebase project and consumes the fragment locally.
export const HOSTED_COMPANION_ORIGIN = 'https://vride-cycling.netlify.app';

export function isLoopbackHost(hostname) {
  return ['localhost', '127.0.0.1', '[::1]'].includes(String(hostname).toLowerCase());
}

export function companionPairUrl(origin, sessionId, token) {
  const base = new URL(origin);
  const url = new URL('/remote', isLoopbackHost(base.hostname) ? HOSTED_COMPANION_ORIGIN : base.origin);
  url.hash = `pair=${sessionId}.${token}`;
  return url.toString();
}
