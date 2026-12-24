const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

test('local server serves browser modules but not backend and private files', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vride-server-test-'));
  const port = 30000 + Math.floor(Math.random() * 20000);
  const child = spawn(process.execPath, ['server.cjs'], { cwd: path.resolve(__dirname, '..'),
    env: {...process.env, PORT: String(port), VRIDE_DATA_DIR: dir}, stdio: ['ignore', 'pipe', 'pipe'] });
  try {
    await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('server did not start')), 10000);
      child.once('exit', () => { clearTimeout(timeout); reject(new Error('server exited')); });
      child.stdout.once('data', () => { clearTimeout(timeout); resolve(); });
    });
    const base = `http://127.0.0.1:${port}`;
    const moduleResponse = await fetch(`${base}/firebase/local-migration.mjs`);
    assert.equal(moduleResponse.status, 200);
    assert.match(moduleResponse.headers.get('content-type'), /javascript/);
    const stravaStatus = await fetch(`${base}/api/strava/status`);
    assert.equal(stravaStatus.status, 503);
    assert.equal((await stravaStatus.json()).code, 'LOCAL_NETLIFY_REQUIRED');
    for (const target of ['/server.cjs', '/.vride-local/users.json', '/tools/static-server-security.test.cjs', '/functions/package.json', '/docs/FIREBASE-MIGRATIE.md']) {
      assert.equal((await fetch(base + target)).status, 404, target);
    }
  } finally {
    if (child.exitCode === null && child.signalCode === null) {
      const exited = once(child, 'exit');
      child.kill();
      await exited;
    }
    fs.rmSync(dir, {recursive:true, force:true});
  }
});
