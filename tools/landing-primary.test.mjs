import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('../ride.html',import.meta.url),'utf8');

test('Indoor Ride keeps history separate and aligns it on the right, with a narrow layout',()=>{
 assert.match(html,/#landing \.indoor-launch-group \.launcher-entry--ride\{min-height:110px/);
 assert.match(html,/#landing \.vrh-launch\{position:absolute;right:76px;top:50%/);
 assert.match(html,/@media\(max-width:650px\)\s*\{[\s\S]*?#landing \.vrh-launch\{position:static;transform:none;justify-self:end/);
 assert.match(html,/<\/button>\s*<button type="button" class="vrh-launch" data-vride-open-history>/);
});
test('existing Indoor and Analyse actions use one workspace each and retain route/history dialogs',()=>{const group=html.match(/<div class="launcher-entries"[^>]*>([\s\S]*?)<\/div>\s*<dialog id="routeLibraryDialog"><\/dialog>\s*<details id="landingRideSetup"/);assert.ok(group,'primary entries and secondary setup are present');for(const id of ['openRouteLibrary','openRideHistory','recentRideCount','routeLibraryDialog','rideHistoryDialog','analysisWorkspaceDialog','startRide','openCreator','routeDetails'])assert.equal((html.match(new RegExp(`id="${id}"`,'g'))||[]).length,1,id);assert.match(group[1],/id="openRouteLibrary"[\s\S]*?Indoor Ride/);assert.match(group[1],/id="openRideHistory"[\s\S]*?Analyse/);assert.match(html,/<details id="landingRideSetup"[^>]*hidden>/);assert.match(html,/id="indoorRideSetupDialog"/);assert.match(html,/async function openRouteLibrary\([^\n]*\)\{[\s\S]{0,2500}?try \{\s*const \{mountRouteLibrary\}/);assert.match(html,/\$\('openRideHistory'\)\.onclick=\(\)=>\{void openAnalysisWorkspace\(\)/);assert.match(group[1],/id="openRideHistory"[^>]*aria-controls="analysisWorkspaceDialog"/);assert.match(html,/openRide:\(full,host,back\)=>/);assert.doesNotMatch(html,/openHistory:\(mode,filters\)=>\{[^}]*historyUI\.open\(\)/);});
test('four product tiles appear in intended order, with separate planning and exploration dialogs',()=>{const ids=['openRouteLibrary','openRideHistory','openTrainingWorkspace','openExploreWorkspace'];const positions=ids.map(id=>html.indexOf(`id="${id}"`));assert.ok(positions.every((p,i)=>p>=0&&(!i||p>positions[i-1])));assert.match(html,/createTrainingPanel\(\{host:\$\('trainingWorkspaceHost'\),/);assert.match(html,/mountExploreHub\(d,\{ownerId,getOwner:/);for(const id of ['trainingWorkspaceHost','exploreWorkspaceDialog'])assert.equal((html.match(new RegExp(`id="${id}"`,'g'))||[]).length,1);});
test('Strava sync and Settings tiles follow the four product tiles in the same card style',()=>{
  const ids=['openExploreWorkspace','openSettingsTile','stravaHomeTile'];const positions=ids.map(id=>html.indexOf(`id="${id}"`));
  assert.ok(positions.every((p,i)=>p>=0&&(!i||p>positions[i-1])));
  assert.match(html,/<div id="stravaHomeTile" class="launcher-entry launcher-entry--strava"[^>]*aria-controls="stravaSyncDialog"[^>]*hidden>/);
  assert.match(html,/<button id="openSettingsTile" class="launcher-entry launcher-entry--settings" type="button"/);
  assert.match(html,/\$\('openSettingsTile'\)\.onclick = \(\) => openSettings\(\);/);
  assert.match(html,/<dialog id="stravaSyncDialog"/);assert.match(html,/id="stravaHomeSync"/);assert.match(html,/id="stravaSyncDialogDebug"/);
  assert.match(html,/tile\.hidden=!model\.visible/);
  assert.match(html,/else \$\('recentRideCount'\)\.textContent=landingRideCount\(\);/);
  assert.match(html,/countDurableArchiveRides/);
  const css=readFileSync(new URL('../assets/landing-primary.css',import.meta.url),'utf8');
  assert.match(css,/#landing \.launcher-entry\[hidden\]\{display:none\}/);assert.match(css,/launcher-entry--strava\{[^}]*background/);assert.match(css,/launcher-entry--settings\{background/);
});
test('bottom row uses the same grid and height as the product tiles; Strava cockpit uses server counts',()=>{
  const css=readFileSync(new URL('../assets/landing-primary.css',import.meta.url),'utf8');
  assert.match(css,/#landing \.launcher-entries\{grid-auto-rows:auto;align-items:stretch\}/);assert.match(css,/#landing \.launcher-entry\{box-sizing:border-box;min-width:0\}/);
  assert.match(css,/launcher-entry--strava\{grid-template-columns:64px minmax\(0,1fr\) auto 32px;/);
  const tile=html.slice(html.indexOf('id="stravaHomeTile"'),html.indexOf('</div>',html.indexOf('id="stravaHomeTile"')));
  assert.match(tile,/<\/span>\s*<span class="launcher-entry-actions"><button id="stravaHomeSync"[^>]*>[^<]*<\/button><\/span>\s*<span class="launcher-entry-arrow"/);
  for(const id of ['stravaHomeBadge','stravaHomeWhen','stravaHomeCount','stravaHomeFresh'])assert.match(tile,new RegExp('id="'+id+'"'));
  assert.doesNotMatch(html,/Ritten tellen/);
  assert.match(html,/state\.archiveRideCount[\s\S]{0,200}source:'server'/);
  assert.match(html,/d\?\.source!=='server'[\s\S]{0,200}landingRideCount\(\)/);
});


test('sync status stays compact and mobile actions have their own row',()=>{
 const css=readFileSync(new URL('../assets/landing-primary.css',import.meta.url),'utf8');
 assert.ok(css.includes('launcher-entry--ride{grid-column:1 / -1}'));
 assert.ok(css.includes('line-clamp:2'));
 assert.ok(css.includes('launcher-entry-actions{grid-column:2;grid-row:2'));
 assert.ok(!css.includes('data-busy=yes]{padding-top'));
 assert.ok(html.includes('landing-primary.css?v=10'));
});

test('latest ride sits beside settings on desktop and stacks on mobile',()=>{
 assert.match(html,/#openSettingsTile\{grid-area:4\/1\}/);
 assert.match(html,/#landingLastRides\{grid-area:4\/2\}/);
 assert.match(html,/@media\(min-width:761px\)/);
 assert.match(html,/<h2 id="landingLastRidesTitle">Laatste rit<\/h2>/);
 assert.ok(html.indexOf('id="landingLastRides"')>html.indexOf('id="openSettingsTile"'));
});
