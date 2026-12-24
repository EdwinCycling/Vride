import {test} from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {createClimbHudPresentation} from '../assets/climb-event-ui.js';
const src=readFileSync(new URL('../assets/climb-event-ui.js',import.meta.url),'utf8');
test('climb timer and progress are outside collapsible metrics, even on compact desktop',()=>{
 const html=src.slice(src.indexOf('panel.innerHTML = `'),src.indexOf('const toggle = panel.querySelector'));
 assert.ok(html.indexOf('id="climbEventTime"')<html.indexOf('id="climbEventDetails"'));
 assert.ok(html.indexOf('id="climbEventProgress"')<html.indexOf('id="climbEventDetails"'));
 assert.match(src,/window\.matchMedia\('\(max-width: 1200px\), \(max-height: 800px\)'\)/);
 assert.match(src,/#climbEventHud\.expanded\{[^}]*max-height:none;overflow:visible/);
 assert.match(src,/classList.toggle\('climb-active',active\)/);
 assert.match(src,/renderKilometer\(null\)/);
 for(const field of ['DistancePct','AscentRemaining','ElevationPct','ETA']) assert.ok(html.includes('id="climbEvent'+field+'"'));
});

test('climb map stays suppressed for the whole summit card, then returns once after 8.5 seconds',()=>{
 const render=createClimbHudPresentation(), active={complete:false}, summit={complete:true}, next={complete:true};
 assert.equal(render(active,100).occupies,true);
 assert.equal(render(summit,1000).occupies,true);
 assert.equal(render(summit,9499).occupies,true);
 assert.deepEqual(render(summit,9500),{data:null,active:false,occupies:false});
 assert.equal(render(summit,18000).occupies,false);
 assert.equal(render(next,19000).occupies,true);
 assert.equal(render(null,20000).occupies,false);
 assert.equal(render({upcomingMeters:200},21000).occupies,false);
 const css=readFileSync(new URL('../assets/ride-hud-layout.css',import.meta.url),'utf8');
 assert.match(css,/body\.climb-card-occupies:not\(\.world-race-active\) #rideHudDock #rideGpxMap/);
});

test('wide ordinary metrics flatten four across while the sidebar keeps its own grouped mode',()=>{
 const css=readFileSync(new URL('../assets/ride-hud-layout.css',import.meta.url),'utf8');
 const final=css.slice(css.lastIndexOf('/* On a wide screen'));
 assert.match(final,/@media \(min-width:1350px\)/);
 assert.match(final,/#metrics:not\(\.sidebar\) \{grid-template-columns:repeat\(4,minmax\(0,1fr\)\)/);
 assert.match(final,/#metrics:not\(\.sidebar\) \.metric-group \{display:contents;/);
 assert.match(final,/#metrics:not\(\.sidebar\) \.metric-group-title \{display:none;/);
 assert.match(css,/#rideHudDock \.ride-dock-info #metrics[^}]*overflow:visible !important/s);
});