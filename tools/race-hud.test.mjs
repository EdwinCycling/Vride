import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

class FakeElement {
  constructor(tag = 'div') {
    this.tagName = tag.toUpperCase();
    this.attributes = new Map();
    this.children = [];
    this.fields = new Map();
    this.lists = new Map();
    this.hidden = false;
    this._text = '';
  }
  set innerHTML(markup) {
    this._html = markup;
    for (const [, name] of markup.matchAll(/data-field="([^"]+)"/g)) this.fields.set(name, new FakeElement());
    for (const [, name] of markup.matchAll(/data-list="([^"]+)"/g)) this.lists.set(name, new FakeElement('ul'));
  }
  get innerHTML() { return this._html || ''; }
  set textContent(value) { this._text = String(value); this.children = []; }
  get textContent() { return this.children.length ? this.children.map(child => child.textContent).join('') : this._text; }
  setAttribute(name, value) { this.attributes.set(name, String(value)); }
  append(...items) { this.children.push(...items); }
  replaceChildren(...items) { this.children = items; }
  remove() { this.removed = true; }
  querySelector(selector) {
    const field = selector.match(/^\[data-field="([^"]+)"\]$/);
    if (field) return this.fields.get(field[1]) || null;
    const list = selector.match(/^\[data-list="([^"]+)"\]$/);
    if (list) return this.lists.get(list[1]) || null;
    return null;
  }
}

const documentStub = {
  head: new FakeElement('head'),
  body: new FakeElement('body'),
  createElement: tag => new FakeElement(tag),
  getElementById: () => null
};
globalThis.document = documentStub;
const source = await readFile(new URL('../assets/race-hud.js', import.meta.url), 'utf8');
const rideSource = await readFile(new URL('../ride.html', import.meta.url), 'utf8');
const stylesheet = await readFile(new URL('../assets/race-hud.css', import.meta.url), 'utf8');
const { mountRaceHud } = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);

const mount = () => mountRaceHud();

test('mounts hidden, then renders supplied field size and distances', () => {
  const hud = mount();
  assert.equal(hud.panel.hidden, true);
  assert.equal(hud.render({
    position: 4,
    fieldSize: 30,
    leaderGapMeters: 1275,
    groups: [{ label: 'Chasers', riderCount: 6, gapMeters: 85, direction: 'ahead' }],
    nearbyRiders: [{ name: 'Rider A', gapMeters: 24, direction: 'behind' }]
  }), true);
  assert.equal(hud.panel.hidden, false);
  assert.equal(hud.panel.querySelector('[data-field="rank"]').textContent, '4');
  assert.equal(hud.panel.querySelector('[data-field="field-size"]').textContent, '/30');
  assert.equal(hud.panel.querySelector('[data-field="leader"]').textContent, '1.3 km voor');
  assert.match(hud.panel.querySelector('[data-list="groups"]').textContent, /Chasers6 renners · 85 m voor/);
  assert.match(hud.panel.querySelector('[data-list="riders"]').textContent, /Rider A24 m achter/);
});

test('renders rider names as text and keeps supplied position without inventing a field size', () => {
  const hud = mount();
  const hostileLookingName = '<img src=x onerror=alert(1)>';
  hud.render({ position: 99, nearbyRiders: [{ name: hostileLookingName, gapMeters: 10 }] });
  assert.equal(hud.panel.querySelector('[data-field="rank"]').textContent, '99');
  assert.equal(hud.panel.querySelector('[data-field="field-size"]').textContent, '');
  const riderRow = hud.panel.querySelector('[data-list="riders"]').children[0];
  assert.equal(riderRow.children[0].textContent, hostileLookingName);
  assert.equal(riderRow.children[0].innerHTML, '');
});

test('renders standings with supplied bib numbers and names', () => {
  const hud = mount();
  hud.render({ standings: [
    { position: 1, number: 7, name: 'Rider A', elapsedSeconds: 62 },
    { position: 2, bibNumber: 18, name: 'Rider B' }
  ] });
  assert.equal(hud.panel.querySelector('[data-field="standings-section"]').hidden, false);
  const rows = hud.panel.querySelector('[data-list="standings"]').children;
  assert.equal(rows[0].children[0].textContent, '1. #07 Rider A');
  assert.equal(rows[0].children[1].textContent, '00:01:02');
  assert.equal(rows[1].children[0].textContent, '2. #18 Rider B');
  assert.equal(rows[1].children[1].textContent, '');
});

test('supports small and large fields without changing position or bib values', () => {
  for (const size of [5, 60]) {
    const hud = mount();
    hud.render({
      position: size,
      fieldSize: size,
      standings: [{ position: size, number: size, name: `Rider ${size}` }]
    });
    assert.equal(hud.panel.querySelector('[data-field="rank"]').textContent, String(size));
    assert.equal(hud.panel.querySelector('[data-field="field-size"]').textContent, `/${size}`);
    assert.equal(hud.panel.querySelector('[data-list="standings"]').children[0].children[0].textContent, `${size}. #${String(size).padStart(2, '0')} Rider ${size}`);
  }
});

test('ride summary follows the saved field size and HUD stays above the metrics area', () => {
  assert.match(rideSource, /id="worldRaceFieldCount">30<\/b>/);
  assert.match(rideSource, /worldRaceFieldCount'\)\.textContent = String\(settings\.worldRaceFieldSize\)/);
  assert.match(rideSource, /fieldSize: standings\.length/);
  assert.match(rideSource, /Positie .*worldRaceSimulation\.riders\.length/);
  assert.match(stylesheet, /\.race-hud\{[^}]*top:64px;bottom:150px/);
  assert.match(stylesheet, /@media\(max-width:900px\)\{\.race-hud\{top:12px;bottom:calc\(30vh \+ 24px\)/);
  assert.match(stylesheet, /body\.metrics-sidebar \.race-hud\{left:auto;right:12px/);
});

test('shows drafting aerodynamic drag reduction only when valid data is supplied', () => {
  const hud = mount();
  hud.render({ drafting: { active: true, dragFactor: 0.58, riderName: 'Rider A', distanceMeters: -12 } });
  assert.equal(hud.panel.querySelector('[data-field="draft-percent"]').textContent, '42% minder luchtweerstand');
  assert.equal(hud.panel.querySelector('[data-field="draft-detail"]').textContent, '12 m voor je');
  hud.render({ drafting: { active: true } });
  assert.equal(hud.panel.querySelector('[data-field="draft-percent"]').hidden, true);
  assert.equal(hud.panel.querySelector('[data-field="draft-detail"]').textContent, '');
  hud.render({ drafting: { active: true, dragFactor: 1.5, dragReductionPct: 140 } });
  assert.equal(hud.panel.querySelector('[data-field="draft-percent"]').hidden, true);
});

test('keeps missing distance values unknown instead of displaying zero', () => {
  const hud = mount();
  hud.render({ position: 3, leaderGapMeters: null });
  assert.equal(hud.panel.querySelector('[data-field="leader"]').textContent, '—');
  const distance = hud.panel.querySelector('[data-field="distance"]');
  assert.equal(distance.hidden, true);
  assert.equal(distance.textContent, '');
});
test('shows actual travelled race distance and optional course total', () => {
  const hud = mount(), distance = hud.panel.querySelector('[data-field="distance"]');
  hud.render({distanceMeters: 1234, totalDistanceMeters: 16401});
  assert.equal(distance.hidden, false);
  assert.equal(distance.textContent, '1,2 / 16,4 km');
  hud.render({distanceMeters: 0});
  assert.equal(distance.textContent, '0,0 km');
});

test('freezes the final result when finish is rendered', () => {
  const hud = mount();
  const finish = {
    position: 2,
    fieldSize: 30,
    leaderGapMeters: 8,
    finished: true,
    elapsedSeconds: 3723,
    gapToWinnerSeconds: 12,
    results: [{ position: 1, name: 'Winner', elapsedSeconds: 3711 }, { position: 2, name: 'You', elapsedSeconds: 3723 }]
  };
  hud.render(finish);
  assert.equal(hud.panel.querySelector('[data-field="status"]').textContent, 'Gefinisht');
  assert.equal(hud.panel.querySelector('[data-field="finish-time"]').textContent, '01:02:03');
  assert.equal(hud.panel.querySelector('[data-field="result"]').textContent, 'Positie 2/30 · +00:00:12');
  assert.equal(hud.panel.querySelector('[data-list="results"]').children.length, 2);
  assert.equal(hud.render({ position: 29, leaderGapMeters: 9999 }), false);
  assert.equal(hud.panel.querySelector('[data-field="rank"]').textContent, '2');
  assert.deepEqual(hud.getSnapshot(), finish);
});

test('supports a DNF result when a race ends before the finish', () => {
  const hud = mount();
  hud.render({ position: 7, fieldSize: 18, started: true, finished: true, elapsedSeconds: 120, finishLabel: 'DNF', resultLabel: 'Niet gefinisht · Positie 7/18' });
  assert.equal(hud.panel.querySelector('[data-field="status"]').textContent, 'Niet gefinisht');
  assert.equal(hud.panel.querySelector('[data-field="finish-time"]').textContent, 'DNF');
  assert.equal(hud.panel.querySelector('[data-field="result"]').textContent, 'Niet gefinisht · Positie 7/18');
});

test('resets a frozen HUD for another race on the same page', () => {
  const hud = mount();
  hud.render({ position: 2, finished: true, elapsedSeconds: 30 });
  hud.reset();
  assert.equal(hud.panel.hidden, true);
  assert.equal(hud.getSnapshot(), null);
  assert.equal(hud.render({ position: 8, started: true }), true);
  assert.equal(hud.panel.querySelector('[data-field="rank"]').textContent, '8');
});

test('native world HUD names the cyclist producing the draft and hides the panel immediately when no actual wake remains',async()=>{
 const {createRaceSimulation,stepRaceSimulation,getRaceStandings}=await import('../assets/race-simulation.js');
 const r=createRaceSimulation({seed:401,courseLengthMeters:2500,aiCount:2,attackIntensity:0});
 const [player,offset,aligned]=r.riders;
 Object.assign(player,{distanceMeters:500,lateralMeters:0,speedMps:8});
 Object.assign(offset,{distanceMeters:503,lateralMeters:2.5,speedMps:8});
 Object.assign(aligned,{distanceMeters:508,lateralMeters:0,speedMps:8});
 const hud=mount(),native=rideSource.slice(rideSource.indexOf('function updateWorldRaceHud('),rideSource.indexOf('function beginWorldRaceSession('));
 assert.ok(native.includes('raceHud.render'));
 assert.match(stylesheet,/\.race-hud \[hidden\][^{}]*\{display:none!important\}/); // Flex/block rules must not override hidden draft state.
 const render=new Function('worldRaceSimulation','raceHud','getRaceStandings','worldSelectedCircuit','worldRaceStarted',native+'\nreturn updateWorldRaceHud();');
 function tick(targetLateralMeters){stepRaceSimulation(r,{dtSeconds:.1,playerState:{distanceMeters:player.distanceMeters+.8,speedMps:8,powerWatts:240,targetLateralMeters}});render(r,hud,getRaceStandings,{distanceMeters:2500},true);}
 tick(0);assert.equal(hud.panel.querySelector('[data-field="draft"]').hidden,false);
 assert.equal(hud.panel.querySelector('[data-field="draft-title"]').textContent,`In het wiel van ${aligned.name}`);
 assert.match(hud.panel.querySelector('[data-field="draft-detail"]').textContent,/8 m voor je/);
 assert.equal(hud.panel.querySelector('[data-field="draft-percent"]').textContent,`${Math.round((1-r.playerDraftFactor)*100)}% minder luchtweerstand`);
 offset.finished=true;
 for(let tickNo=0;tickNo<30&&r.playerDraftFactor<1;tickNo++)tick(-2);
 assert.equal(r.playerDraftFactor,1);assert.equal(hud.panel.querySelector('[data-field="draft"]').hidden,true);
});

test('a solo rider is labelled Solo without a zero-metre group gap', () => {
  const hud = mount();
  hud.render({ groups: [{ label: 'Solo', solo: true, riderCount: 1, gapMeters: 0, direction: 'with you' }] });
  const row = hud.panel.querySelector('[data-list="groups"]').children[0];
  assert.equal(row.children[0].textContent, 'Solo');
  assert.equal(row.children[1].textContent, '');
});
