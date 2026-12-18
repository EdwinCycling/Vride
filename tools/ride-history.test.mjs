import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {filterRideHistory,summarizeRideHistory,rideCalendarDays,removeRideSnapshot} from '../assets/ride-history-data.js';
const at=(y,m,d)=>new Date(y,m-1,d,12);
const ride=(id,y,m,d,routeName='Pienza')=>({id,startedAt:at(y,m,d),routeName,distanceMeters:1500,durationSeconds:240,ascentMeters:40});
test('periods use the local calendar and a Monday week, with previous calendar year separate',()=>{
 const now=at(2026,1,7),w=ride('week',2026,1,5),m=ride('month',2026,1,1),y=ride('last-year',2025,12,30);
 const all=[w,m,y]; const ids=period=>filterRideHistory(all,{period},now).map(r=>r.id);
 assert.deepEqual(ids('week'),['week']);
 assert.deepEqual(ids('month'),['week','month']);
 assert.deepEqual(ids('year'),['week','month']);
 assert.deepEqual(ids('previousYear'),['last-year']);
 assert.deepEqual(summarizeRideHistory(all),{count:3,distance:4500,ascent:120,time:720,withAscent:3});
 assert.equal(summarizeRideHistory([{...y,ascentMeters:undefined}]).withAscent,0);
});
test('February calendar places leap day on the correct column and day filters retain route and search',()=>{
 const days=rideCalendarDays(2024,1,[ride('leap',2024,2,29)]);
 const leap=days.find(d=>d.key==='2024-02-29');assert.equal(leap.count,1);assert.equal(days.indexOf(leap)%7,3);
 const rows=[ride('a',2026,12,18,'Vlaanderen'),ride('b',2026,12,18,'Pienza'),ride('c',2026,12,12,'Pienza')];
 assert.deepEqual(filterRideHistory(rows,{day:'2026-12-18',route:'Pienza',query:'pien'}).map(r=>r.id),['b']);
});
test('only the confirmed ride id is removed, also from its matching legacy source if present',()=>{
 const current=[{id:'one'},{id:'legacy-5'},{id:'two'}], legacy=[{t:5},{t:6}];
 assert.deepEqual(removeRideSnapshot(current,legacy,'legacy-5'),{current:[{id:'one'},{id:'two'}],legacy:[{t:6}],changed:true});
 assert.equal(removeRideSnapshot(current,legacy,'missing').changed,false);
 assert.equal(current.length,3); assert.equal(legacy.length,2);
});
test('calendar choices and confirm dialog exist; only analysis content scrolls',()=>{
 const html=readFileSync(new URL('../ride.html',import.meta.url),'utf8');
 const css=readFileSync(new URL('../assets/activity-detail-dashboard.css',import.meta.url),'utf8');
 assert.match(html,/id="historyYearMode"/);assert.match(html,/id="historyCalendarMode"/);assert.doesNotMatch(html,/historyCountry/);
 assert.match(html,/id="cancelDeleteRide"[^>]+autofocus/);
 assert.match(html,/window\.vrideFlushCloudStorage\(keys\)/);
 assert.match(html,/class="analysis-top"[^]*id="analysisDetailTab"[^]*id="analysisResultsBody"[^]*class="analysis-bottom"[^]*id="syncStrava"/);
 assert.doesNotMatch(html,/id="chooseAnotherRoute"/);
 assert.match(css,/\.analysis-scroll[^}]*overflow:auto/);
});
