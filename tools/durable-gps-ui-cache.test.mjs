import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');

test('legacy GPS modules remain cached without exposing file controls in Explore',()=>{
 const sw=read('sw.js'),ride=read('ride.html'),hub=read('assets/explore-hub.mjs'),wrapper=read('firebase/vride-firebase.js');
 assert.match(sw,/icsa-shell-v\d+/);
 for(const path of ['/firebase/durable-owner-gps.mjs','/firebase/durable-derived-gps.mjs','/assets/explore-durable-gps-panel.mjs','/assets/explore-durable-gps-panel.css','/assets/explore-bulk-original-gps.mjs','/assets/explore-original-gps.mjs','/assets/explore-owner-geometry.mjs','/assets/leckhampton-native-road.mjs'])assert.ok(sw.includes("'"+path+"'"),path);
 assert.match(ride,/explore-hub\.mjs\?v=\d+/);assert.doesNotMatch(hub,/mountDurableGpsPanel|mountOwnerOriginalGpxPanel|mountExploreWithPrivateMap/);
 assert.match(wrapper,/getDurableGpsServices, deleteDurableOriginalGps/);
 assert.match(wrapper,/uid!==auth\.currentUser\?\.uid\|\|auth\.currentUser\?\.isAnonymous/);
 assert.match(sw,/url\.pathname\.startsWith\('\/api\/'\)\) return/);
});
test('legacy private GPS tools retain their account safeguards',()=>{
 const ui=read('assets/explore-durable-gps-panel.mjs'),map=read('assets/explore-private-map.mjs');
 assert.ok(!/https?:\/\/|localStorage|indexedDB|sessionStorage|fetch\(/.test(ui));
 assert.match(ui,/persistOwnGpsConfirmed:true/);assert.match(ui,/confirm\.checked/);
 assert.match(ui,/vride-gps-erased/);assert.match(map,/getLoadedOriginals:\(\)=>ensure\(\)/);
 assert.match(map,/vride-gps-erased/);
});
