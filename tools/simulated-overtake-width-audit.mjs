import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {loadSimulatedRoute,validateSimulatedIndex} from '../assets/simulated-routes.mjs';
import {SIMULATED_EXTRA_ROUTES,simulatedClimbParts} from '../assets/simulated-route-catalogue.mjs';
import {createCoastCycleSurface,planCoastCycleWidths} from '../assets/simulated-coast-cycle-surface.mjs';
const read=async r=>fs.readFile(new URL(r,import.meta.url),'utf8');const index=validateSimulatedIndex(JSON.parse(await read('../assets/simulated-routes/index.json')));
const fetcher=async url=>{assert.equal(new URL(url).protocol,'file:');return new Response(await fs.readFile(fileURLToPath(url)));};
const groups={};for(const r of index.routes)groups[r.region]??={base:0,combo:0,climb:0};for(const r of index.routes)groups[r.region].base++;for(const r of SIMULATED_EXTRA_ROUTES)groups[r.region].combo++;for(const r of simulatedClimbParts(index)){const parent=index.routes.find(e=>e.id===r.parentId);assert.ok(parent);groups[parent.region].climb++;}
const rows=[];for(const entry of index.routes.filter(r=>r.region==='coast')){const real=await loadSimulatedRoute(entry.id,{fetcher}),points=real.road.map(([x,y,z])=>({x,y,z})),source=createCoastCycleSurface(real.terrainOriginEPSG28992);assert.ok(source);const widths=planCoastCycleWidths(points,source);let max=0,min=Infinity,sourceCovered=0,sourceTypes={},sourceMax=0;for(let i=0;i<points.length;i++){max=Math.max(max,widths.halfAtRow(i)*2);min=Math.min(min,widths.halfAtRow(i)*2);const t=source.at(points[i].x,points[i].z);if(t&&t.weight>.1){sourceTypes[t.type]=(sourceTypes[t.type]??0)+1;sourceCovered++;sourceMax=Math.max(sourceMax,t.width);}}
 assert.ok(max<=7+1e-8);rows.push({id:entry.id,metres:real.simulation.distanceMeters,actualSourceRows:points.length,minNominalPavementM:min,maxNominalPavementM:max,sourceClassifiedRows:sourceCovered,sourceTypes,sourceMaxWidthM:sourceMax,sourceNarrowedM:widths.stats.narrowM});}
// Guards against the active ribbon policy drifting. These are source-code
// invariants, not guesses about the real-world public road width/access.
const ride=await read('../ride.html'),coast=await read('../assets/simulated-coast-cycle-surface.mjs'),kijkduin=await read('../assets/simulated-coast-kijkduin-owner.mjs'),gardena=await read('../assets/simulated-sella-gardena-owner.mjs'),croix=await read('../assets/simulated-croix-roundabout-owner.mjs');
assert.match(ride,/const roadHalfWidth = CROIX \? 2 : TELEGRAPHE \? telegrapheModule\.TELEGRAPHE_WIDTH : PORDOI \? 2 : HOEK_F1 \? hoekModule\.HOEK_F1_WIDTH : TRACK_ROUTE \? TRACK_SURFACE_WIDTH_METERS \/ 2 : 3\.5/);
assert.match(ride,/const surveyedRoadHalfWidthAtRow = coastCycleWidthAtRow\?\?/);assert.match(ride,/const coastCycleWidthAtRow=coastCycleWidths\?\.halfAtRow\?\?\(croixRoundaboutOwner\?i=>croixRoundaboutOwner\.halfWidths\[i\]:gardenaWidthAtRow\)/);
assert.match(ride,/return Math\.min\(ardoisieresWidthFn/);assert.match(ride,/\? \{ left: -2\.8, center: 0, right: 2\.8 \}\s*:\s*\{ left: -1\.75, center: 0, right: 1\.75 \}/);assert.match(ride,/laneOffset \+= \(targetLaneOffset - laneOffset\) \* Math\.min\(1, dt \* 3\)/);
assert.match(coast,/halfWidth=3\.5,minWidth=2\.5/);assert.match(coast,/v\.width>=minWidth&&v\.width<=5/);assert.match(coast,/shoulderAtRow=i=>halfAtRow\(i\)\+\.55/);assert.match(kijkduin,/widths=CW\.planCoastCycleWidths\(points,cycle/);assert.match(gardena,/let half=3\.5;[\s\S]*?half=Math\.min\(half,3\.5\+w\*/);assert.match(croix,/push\(p,stations\[i\],null,3\.5-\.75\*v/);assert.match(croix,/push\(ring\.nodes\[i\]\.slice\(\),[\s\S]*?,2\.75,/);
// Worst unilateral rider move. Right lane +/-1.75, rider half width .45,
// unmodified vehicle protected corridor and .10 road-edge margin.
const rider=1.75+.45,edge=.10,manifest=JSON.parse(await read('../assets/landscape-objects/herriot/manifest.json')),seven=manifest.assets.find(a=>a.id==='yorkshire.1940.seven');assert.ok(seven);
const collisionOnly=2*(rider+seven.size[0]/2+seven.clearance[0]/2+edge),protectedPass=collisionOnly+3,zeroWidthProtected=2*(rider+1.5+edge);
assert.ok(7<zeroWidthProtected&&8.1<collisionOnly);const total=Object.values(groups).reduce((sum,g)=>sum+g.base+g.combo+g.climb,0);assert.equal(total,105);
console.log(JSON.stringify({version:'1.20261231.26',groups,total,sourceCoast:rows,maximumMotorRoadRibbonM:7,coastCounterfactualBothShouldersM:8.1,collisionOnlyMinM:collisionOnly,protectedPassMinM:protectedPass,zeroWidthProtectedMinM:zeroWidthProtected,decision:'HOLD: no safe unrestricted lateral overtake corridor; horizon not tested because mandatory upstream geometry fails'},null,2));
