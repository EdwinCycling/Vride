import QRCode from 'qrcode';
import { createCompanionQrHandler } from './companion-qr-core.mjs';

const handler = createCompanionQrHandler({
  createQr: value => QRCode.toDataURL(value, { errorCorrectionLevel: 'M', margin: 1, width: 300 }),
});

export default handler;

export const config = {
  path: '/api/companion/qr',
  method: ['POST'],
  rateLimit: { action: 'rate_limit', aggregateBy: ['ip', 'domain'], windowSize: 60, windowLimit: 30 },
};
