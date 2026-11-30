export class CompanionQrError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

const pairPattern = /^pair=([a-f0-9-]{36})\.([A-Za-z0-9_-]{40,48})$/i;

export function createCompanionQrHandler({ createQr }) {
  return async function handle(request) {
    const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
    try {
      if (request.method !== 'POST') throw new CompanionQrError(405, 'Use POST to create the pairing QR code.');
      const requestUrl = new URL(request.url);
      const origin = request.headers.get('origin');
      if (!origin || origin !== requestUrl.origin) throw new CompanionQrError(403, 'This request must come from the Vride site.');
      const rawBody = await request.text();
      if (rawBody.length > 4096) throw new CompanionQrError(413, 'The pairing QR request is too large.');
      let body;
      try { body = rawBody ? JSON.parse(rawBody) : {}; }
      catch { throw new CompanionQrError(400, 'Invalid pairing QR request.'); }
      if (!body || typeof body !== 'object' || Array.isArray(body) || typeof body.pairUrl !== 'string') {
        throw new CompanionQrError(400, 'Invalid pairing QR request.');
      }
      let pairUrl;
      try { pairUrl = new URL(body.pairUrl); }
      catch { throw new CompanionQrError(400, 'The pairing link is invalid.'); }
      if (pairUrl.origin !== origin || pairUrl.pathname !== '/remote' || pairUrl.search || !pairPattern.test(pairUrl.hash.slice(1))) {
        throw new CompanionQrError(400, 'The pairing link is invalid.');
      }
      const qrDataUrl = await createQr(pairUrl.toString());
      return Response.json({ qrDataUrl }, { status: 200, headers });
    } catch (error) {
      const status = error instanceof CompanionQrError ? error.status : 503;
      const message = error instanceof CompanionQrError ? error.message : 'The QR code could not be created. Try again.';
      return Response.json({ error: message }, { status, headers });
    }
  };
}
