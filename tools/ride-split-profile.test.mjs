import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const css=readFileSync(new URL('../assets/ride-hud-layout.css',import.meta.url),'utf8');
const page=readFileSync(new URL('../ride.html',import.meta.url),'utf8');
const sw=readFileSync(new URL('../sw.js',import.meta.url),'utf8');

test('Hide info also hides the docked metrics grid and sidebar',()=>{
 assert.match(css,/body\.clean #metrics,\s*body\.clean #metrics\.sidebar,\s*body\.clean #rideHudDock \.ride-dock-info #metrics\s*\{\s*display:\s*none\s*!important/);
 assert.match(page,/const setClean = hide => document\.body\.classList\.toggle\('clean', hide\)/);
});
test('the split elevation profiles leave the middle cockpit column empty on desktop',()=>{
 assert.match(css,/@media\s*\(min-width:\s*901px\)/);
 assert.match(css,/grid-template-columns:var\(--ride-side-width\) minmax\(0,1fr\) var\(--ride-side-width\)/);
 assert.match(css,/\.ride-profile-overview\s*\{\s*grid-area:2\/1/);
 assert.match(css,/\.climb-detail-panel\s*\{\s*grid-area:1\/3\/3\/4/);
 assert.match(css,/#rideHudDock #zoneHud\s*\{order:-1\}/);
 assert.match(css,/\.ride-dock-info #metrics\s*\{[^}]*max-height:none !important/);
 assert.match(css,/\.profile-collapsed\) #rideProfileDetails\s*\{display:contents\}/);
});
test('ride and cached shell use the same split-layout stylesheet version',()=>{
 const expected=page.match(/assets\/ride-hud-layout\.css\?v=\d+/)?.[0];
 assert.ok(expected);
 assert.ok(sw.includes(expected));
});

test('docked clock and time-render modules remain in the versioned offline shell',()=>{
 const dock=readFileSync(new URL('../assets/ride-hud-layout.js',import.meta.url),'utf8');
 assert.match(dock,/info: \[[^\]]*'#metrics'/);assert.match(dock,/center: \[[^\]]*'#worldCircuitHud'/);assert.match(page, /id="rideTimeClock"/);
 assert.match(css,/#rideHudDock #rideTimeClock\s*\{[^}]*width: fit-content !important/);
 for(const name of ['ride-hud-layout.css','ride-hud-layout.js','ride-time-scene.js','landscape-sky.js']){
  const expected=page.match(new RegExp(`assets/${name.replace(/\./g,'\\.')}\\?v=\\d+`))?.[0];
  assert.ok(expected,name);assert.ok(sw.includes(expected),`cached shell missing ${expected}`);
 }
});
