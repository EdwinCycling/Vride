import QRCode from '../netlify/functions/node_modules/qrcode/lib/core/qrcode.js';
import SvgRenderer from '../netlify/functions/node_modules/qrcode/lib/renderer/svg-tag.js';

export function createQrSvg(value) {
  if (typeof value !== 'string' || value.length > 1024) throw new Error('Ongeldige koppelcode.');
  return SvgRenderer.render(QRCode.create(value, { errorCorrectionLevel: 'M' }), { margin: 4, width: 320 });
}
