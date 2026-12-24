import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('../ride.html',import.meta.url),'utf8');
test('existing Indoor and Analyse actions use one workspace each and retain route/history dialogs',()=>{const group=html.match(/<div class="launcher-entries"[^>]*>([\s\S]*?)<\/div>\s*<dialog id="routeLibraryDialog"><\/dialog>\s*<details id="landingRideSetup"/);assert.ok(group,'primary entries and secondary setup are present');for(const id of ['openRouteLibrary','openRideHistory','recentRideCount','routeLibraryDialog','rideHistoryDialog','analysisWorkspaceDialog','startRide','openCreator','routeDetails'])assert.equal((html.match(new RegExp(`id="${id}"`,'g'))||[]).length,1,id);assert.match(group[1],/id="openRouteLibrary"[\s\S]*?Indoor Ride/);assert.match(group[1],/id="openRideHistory"[\s\S]*?Analyse/);assert.match(html,/<details id="landingRideSetup"[^>]*hidden>/);assert.match(html,/id="indoorRideSetupDialog"/);assert.match(html,/async function openRouteLibrary\([^\n]*\)\{\s*const \{mountRouteLibrary\}/);assert.match(html,/\$\('openRideHistory'\)\.onclick=\(\)=>\{void openAnalysisWorkspace\(\)/);assert.match(group[1],/id="openRideHistory"[^>]*aria-controls="analysisWorkspaceDialog"/);assert.match(html,/openRide:\(full,host,back\)=>/);assert.doesNotMatch(html,/openHistory:\(mode,filters\)=>\{[^}]*historyUI\.open\(\)/);});
test('four product tiles appear in intended order, with separate planning and exploration dialogs',()=>{const ids=['openRouteLibrary','openRideHistory','openTrainingWorkspace','openExploreWorkspace'];const positions=ids.map(id=>html.indexOf(`id="${id}"`));assert.ok(positions.every((p,i)=>p>=0&&(!i||p>positions[i-1])));assert.match(html,/createTrainingPanel\(\{host:\$\('trainingWorkspaceHost'\),/);assert.match(html,/mountExploreHub\(d,\{ownerId,getOwner:/);for(const id of ['trainingWorkspaceHost','exploreWorkspaceDialog'])assert.equal((html.match(new RegExp(`id="${id}"`,'g'))||[]).length,1);});
test('Strava sync and Settings tiles follow the four product tiles in the same card style',()=>{
  const ids=['openExploreWorkspace','stravaHomeTile','openSettingsTile'];const positions=ids.map(id=>html.indexOf(`id="${id}"`));
  assert.ok(positions.every((p,i)=>p>=0&&(!i||p>positions[i-1])));
  assert.match(html,/<div id="stravaHomeTile" class="launcher-entry launcher-entry--strava"[^>]*aria-controls="stravaSyncDialog"[^>]*hidden>/);
  assert.match(html,/<button id="openSettingsTile" class="launcher-entry launcher-entry--settings" type="button"/);
  assert.match(html,/\$\('openSettingsTile'\)\.onclick = \(\) => openSettings\(\);/);
  assert.match(html,/<dialog id="stravaSyncDialog"/);assert.match(html,/id="stravaHomeSync"/);assert.match(html,/id="stravaSyncDialogDebug"/);
  assert.match(html,/tile\.hidden=!model\.visible/);
  assert.match(html,/else \$\('recentRideCount'\)\.textContent=landingRideCount\(\);/);
  assert.match(html,/countDurableArchiveRides/);
  const css=readFileSync(new URL('../assets/landing-primary.css',import.meta.url),'utf8');
  assert.match(css,/#landing \.launcher-entry\[hidden\]\{display:none\}/);assert.match(css,/launcher-entry--strava\{background/);assert.match(css,/launcher-entry--settings\{background/);
});
