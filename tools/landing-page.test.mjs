import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const html = readFileSync(join(root, 'index.html'), 'utf8');
const worker = readFileSync(join(root, 'sw.js'), 'utf8');
const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map(match => match[1]);

test('landing navigation and controls refer to existing unique elements', () => {
  assert.equal(new Set(ids).size, ids.length, 'duplicate element IDs');
  for (const [, id] of html.matchAll(/href="#([^"]+)"/g)) {
    assert.ok(ids.includes(id), `missing anchor #${id}`);
  }
  for (const [, id] of html.matchAll(/document\.getElementById\('([^']+)'\)/g)) {
    assert.ok(ids.includes(id), `missing control #${id}`);
  }
  assert.match(html, /id="landing-auth-status"[^>]*role="status"/);
  assert.match(html, /data-google-entry/);
});

test('landing stylesheet is present and included in the offline shell', () => {
  const href = html.match(/href="(\/assets\/landing-vride\.css\?v=\d+)"/)?.[1];
  assert.ok(href, 'missing versioned landing stylesheet');
  assert.ok(existsSync(join(root, href.split('?')[0])));
  assert.ok(worker.includes(`'${href}'`), 'stylesheet missing from service-worker shell');
});

test('new landing topics have Dutch and German translations', () => {
  const locales = JSON.parse(readFileSync(join(root, 'locales.json'), 'utf8'));
  for (const language of ['nl', 'de']) {
    for (const phrase of ['Ride further.', 'Know every ride.', 'Choose a route and ride',
      'See the full picture', 'Find the places you rode', 'Plan and follow your progress']) {
      assert.ok(locales[language][phrase], `missing ${language} translation: ${phrase}`);
    }
  }
});
