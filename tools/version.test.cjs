const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

test('route selector shows the centrally defined version', () => {
  const root = path.resolve(__dirname, '..');
  const route = fs.readFileSync(path.join(root, 'ride.html'), 'utf8');
  assert.match(route, /data-vride-version/);
  assert.match(route, /src="\/version\.js"/);
  let ready;
  const element = {textContent: ''};
  const context = {window:{}, document:{addEventListener: (_, callback) => { ready = callback; }, querySelectorAll: () => [element]}};
  vm.runInNewContext(fs.readFileSync(path.join(root, 'version.js'), 'utf8'), context);
  ready();
  assert.match(context.window.VRIDE_VERSION, /^1\.\d{8}\.\d{2}$/);
  assert.equal(element.textContent, `v${context.window.VRIDE_VERSION}`);
});
