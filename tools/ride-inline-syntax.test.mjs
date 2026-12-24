import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';

test('all inline ride modules parse as ES modules before browser startup', () => {
  const html = readFileSync(new URL('../ride.html',import.meta.url),'utf8');
  const modules = [...html.matchAll(/<script\b[^>]*\btype\s*=\s*["']module["'][^>]*>([\s\S]*?)<\/script>/gi)];
  assert.ok(modules.length >= 1);
  for (const [index, module] of modules.entries()) {
    const result = spawnSync(process.execPath,['--input-type=module','--check'],{input:module[1],encoding:'utf8'});
    assert.equal(result.status,0,`inline module ${index+1}: ${result.stderr}`);
  }
});
