import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {isCompactHudDock, compactHudPanelBudget, paginateHudSections} from '../assets/ride-hud-pagination.mjs';

const read = name => readFile(new URL('../' + name, import.meta.url), 'utf8');

test('only short landscape windows move the pacer panel to the footer', () => {
  for (const [w, h] of [[800, 480], [900, 520], [540, 520]]) assert.equal(isCompactHudDock(w, h), true);
  for (const [w, h] of [[1024, 520], [1280, 720], [901, 480], [800, 521], [539, 480]]) {
    assert.equal(isCompactHudDock(w, h), false);
  }
});

test('footer budget is bounded and paginates without dropping pacer rows', () => {
  assert.equal(compactHudPanelBudget(480), 124);
  assert.equal(compactHudPanelBudget(520), 135);
  assert.equal(compactHudPanelBudget(100), 86);
  assert.equal(compactHudPanelBudget(1000), 144);
  const rows = [20, 20, 20, 20, 20, 20];
  const pages = paginateHudSections([{rows, overhead: 30, gap: 2}], compactHudPanelBudget(480) - 30);
  assert.ok(pages.length > 1);
  assert.deepEqual(pages.flat().map(p => p.rowIndex), [0, 1, 2, 3, 4, 5]);
});

test('short layout reserves separate footer cells and restores placement on resize', async () => {
  const [css, js] = await Promise.all([read('assets/ride-hud-layout.css'), read('assets/ride-hud-layout.js')]);
  const block = css.match(/@media \(min-width: 540px\) and \(max-width: 900px\) and \(max-height: 520px\) \{([\s\S]*)/);
  assert.ok(block, 'CSS and JS share the short landscape breakpoint');
  assert.match(block[1], /\.ride-dock-footer > #pacerPanel\s*\{[^}]*grid-column:\s*1;[^}]*pointer-events:\s*auto;/);
  assert.match(block[1], /\.ride-dock-footer > #rideProfilePanel\s*\{[^}]*grid-column:\s*2;/);
  assert.match(js, /compactHudPanelBudget\(window.innerHeight\)/);
  assert.match(js, /footer: \['#pacerPanel', \.\.\.groups.footer\]/);
  assert.match(js, /addEventListener\('resize',\(\) => \{ schedule\(\); scheduleFit\(\); \}\)/);
});
