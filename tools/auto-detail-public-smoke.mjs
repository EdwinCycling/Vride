import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { performance } from 'node:perf_hooks';
import assert from 'node:assert/strict';
import { createAutoGraphicsDetail } from '../assets/auto-graphics-detail.mjs';

// CPU-only. Build first with node tools/build-netlify.cjs. No browser is started.
const root = resolve('output/netlify-public');
const mime = { '.html':'text/html', '.js':'text/javascript', '.mjs':'text/javascript', '.json':'application/json' };
const server = createServer(async (req, res) => {
  try {
    const path = resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://localhost').pathname));
    if (!path.startsWith(root + sep)) throw Error('Outside public directory');
    const body = await readFile(path);
    res.writeHead(200, { 'Content-Type': mime[extname(path)] || 'application/octet-stream' }); res.end(body);
  } catch { res.writeHead(404); res.end(); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
try {
  const base = `http://127.0.0.1:${server.address().port}`;
  const paths = ['/ride.html?course=valley', '/assets/auto-graphics-detail.mjs?v=1',
    '/assets/graphics-settings.js?v=1', '/assets/shared-scene-weather.mjs?v=1',
    '/assets/vendor/three/0.160.0/build/three.module.js', '/version.js', '/sw.js'];
  const network = [];
  for (const path of paths) {
    const start = performance.now();
    const response = await fetch(base + path, { signal: AbortSignal.timeout(5000) });
    assert.equal(response.status, 200, path);
    if (/\.(m?js)(\?|$)/.test(path)) assert.match(response.headers.get('content-type'), /javascript/);
    const body = await response.text();
    if (path.startsWith('/ride.html')) {
      assert.match(body, /__ICSA_BOOT/); assert.match(body, /firstFrameAt = performance\.now\(\)/);
      assert.match(body, /weatherPresentation:sharedWeatherPresentation/);
    }
    network.push({ path, ms: Math.round(performance.now() - start), bytes: Buffer.byteLength(body) });
  }
  const controller = createAutoGraphicsDetail();
  let now = 0, detail = 70;
  const changes = [];
  for (let i = 0; i < 400; i++) {
    now += 50;
    const result = controller.sample({ now, deltaMs:50, detail, active:true, canAdjust:true });
    if (result.changed) { detail = result.detail; changes.push({ atMs:now, detail }); }
  }
  assert.ok(changes.length >= 1 && changes[0].atMs >= 12000 && detail < 70);
  console.log(JSON.stringify({ scope:'CPU public asset HTTP and synthetic controller; no rendered frame', network, changes,
    firstFrame:'Inject auto-detail-first-frame-probe.js before navigation during authorized browser slot' }, null, 2));
} finally { await new Promise(r => server.close(r)); }
