const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const source = fs.readFileSync(require.resolve('../assets/launcher-startup.js'), 'utf8');

function fixture() {
  const documentEvents = {}, windowEvents = {}, tasks = [], nodes = {};
  const elements = Object.fromEntries(['h2', 'p', 'button'].map(name => [name, {
    textContent: '', addEventListener(type, fn) { this[type] = fn; }
  }]));
  const dialog = {
    open: false, setAttribute() {}, querySelector: name => elements[name],
    addEventListener(type, fn) { this[type] = fn; },
    showModal() { this.open = true; }, close() { this.open = false; }
  };
  const document = {
    documentElement: { lang: 'nl' }, body: { append(node) { nodes.dialog = node; } },
    createElement() { return dialog; }, querySelector() { return null; },
    addEventListener(type, fn) { documentEvents[type] = fn; }
  };
  const window = { addEventListener(type, fn) { windowEvents[type] = fn; } };
  vm.runInNewContext(source, { document, window, setTimeout: fn => tasks.push(fn) });
  let clicks = 0;
  const tile = { isConnected: true, querySelector: () => ({ textContent: 'Analyse' }),
    click() { clicks++; } };
  const target = { closest: selector => selector === '#stravaHomeSync' ? null : tile };
  const click = () => {
    const event = { target, prevented: false, stopped: false,
      preventDefault() { this.prevented = true; }, stopImmediatePropagation() { this.stopped = true; } };
    documentEvents.click(event); return event;
  };
  return { click, dialog, elements, nodes, tasks, tile, ready: () => windowEvents['vride-launcher-ready'](), clicks: () => clicks };
}

test('early click gives feedback and opens the destination once ready', () => {
  const f = fixture(), event = f.click();
  assert.ok(event.prevented && event.stopped && f.dialog.open);
  assert.equal(f.elements.h2.textContent, 'Analyse');
  f.ready(); assert.equal(f.dialog.open, false);
  f.tasks.forEach(fn => fn()); assert.equal(f.clicks(), 1);
  assert.equal(f.click().prevented, false);
});

test('cancelled or removed destinations are never opened', () => {
  const f = fixture(); f.click(); f.elements.button.click(); f.ready();
  f.tasks.forEach(fn => fn()); assert.equal(f.clicks(), 0);
  const g = fixture(); g.click(); g.tile.isConnected = false; g.ready();
  g.tasks.forEach(fn => fn()); assert.equal(g.clicks(), 0);
});
