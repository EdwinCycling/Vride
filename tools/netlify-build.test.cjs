const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

test('Netlify output includes app but excludes backend, configuration and local data', () => {
  const root = path.resolve(__dirname, '..');
  execFileSync(process.execPath, ['tools/build-netlify.cjs'], {cwd:root});
  const output = path.join(root, 'output', 'netlify-public');
  for (const file of ['index.html', 'ride.html', 'account.html', 'version.js', 'firebase/vride-firebase.js', 'firebase/cloud-storage-watcher.mjs']) {
    assert.equal(fs.existsSync(path.join(output, file)), true, file);
  }
  for (const file of ['server.cjs', '.vride-local', '.env', '.git', 'netlify', 'tools', 'node_modules', 'firebase/database.rules.json']) {
    assert.equal(fs.existsSync(path.join(output, file)), false, file);
  }
});
