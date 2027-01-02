import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {limburgParts,limburgCatalogue} from '../../assets/limburg-matrix/catalogue.mjs';
import {prepareDesignedMatrix,adaptDesignedMatrix} from '../../assets/limburg-matrix/model-adapter.mjs';
import {bridgeSpans} from '../../assets/limburg-matrix/designed-bridges.mjs';
import {createShadowCadence} from '../../assets/limburg-ride/shadow-cadence.mjs';
import {createLimburgRide} from '../../assets/limburg-matrix/ride-route.mjs';
import {isRideSelectionOption,ROUTE_COLLECTIONS} from '../../assets/route-library-data.mjs';

const root=new URL('../../assets/limburg-matrix/',import.meta.url);
const read=p=>JSON.parse(fs.readFileSync(new URL(p,root),'utf8'));
const matrix=read('matrix.json'),descents=read('descents.json'),streets=read('scene/manifest.json').streets;

test('complete compact matrix and all parts are selectable in Amstel Gold Race',()=>{
  const parts=limburgParts(matrix,descents,streets),rows=limburgCatalogue(matrix,descents,streets);
  assert.equal(parts.length,103);assert.equal(rows.length,206);
  assert.ok(rows.every(isRideSelectionOption));
  assert.ok(rows.every(r=>ROUTE_COLLECTIONS.find(c=>c.id==='amstel-gold-race').matches(r)));
  const stages=parts.filter(p=>p.kind==='etappe');
  assert.equal(stages.length,5);assert.equal(stages[0].start,0);
  for(let i=1;i<stages.length;i++)assert.equal(stages[i].start,stages[i-1].end);
  assert.equal(stages.at(-1).end,matrix.distanceMeters);
  assert.equal(parts.filter(p=>p.kind==='klim').length,41);
  assert.match(parts.find(p=>p.id==='agr-klim-41').name,/Cauberg/);
  assert.ok(matrix.distanceMeters-parts.find(p=>p.id==='agr-klim-41').end>1500);
});

test('designed height correction is local, repeatable and leaves source intact',()=>{
  const before=matrix.points.find(p=>p[0]>=7095)[3],prepared=prepareDesignedMatrix(matrix);
  assert.equal(prepareDesignedMatrix(prepared),prepared);
  assert.equal(matrix.points.find(p=>p[0]>=7095)[3],before);
  assert.ok(prepared.points.find(p=>p[0]>=7095)[3]>before+.89);
  assert.equal(prepared.points[0][3],matrix.points[0][3]);
  assert.equal(adaptDesignedMatrix(prepared).points[0].length,9);
  assert.ok(bridgeSpans.every(([a,b])=>a>=0&&b>a&&b<matrix.distanceMeters));
});

test('shadow updates follow distance, elapsed time and clock resets',()=>{
  const due=createShadowCadence();
  assert.equal(due(0,0,0),true);assert.equal(due(1,0,100),false);
  assert.equal(due(4,0,110),true);assert.equal(due(4,0,360),true);
  assert.equal(due(4,0,1),true);
});

test('designed water crossings cover the sampled water intersections',()=>{
  const audit=JSON.parse(fs.readFileSync(new URL('./source-contact-audit.json',import.meta.url),'utf8'));
  assert.equal(audit.missing,0);assert.equal(audit.terrainAbove05,0);
  for(const [a,b] of audit.waterIntervals){
    for(let s=a;s<=b;s+=5)assert.ok(bridgeSpans.some(([lo,hi])=>s>=lo&&s<=hi),'Uncovered crossing at '+s);
  }
});

test('full and reverse rides supply the host boot contract',()=>{
  for(const id of ['limburgs-mooiste','agr-klim-41-reverse']){
    const ride=createLimburgRide(matrix,descents,streets,id);
    assert.ok(Array.isArray(ride.simulation.mapParts));
    assert.equal(ride.simulation.mapParts[0],ride.simulation.map);
    assert.ok(ride.simulation.mapParts.flat().every(p=>p.length===2&&p.every(Number.isFinite)));
    assert.ok(ride.simulation.profile.length>1&&Number.isFinite(ride.simulation.maxGrade));
    assert.ok(Array.isArray(ride.profileClimbs));
    assert.doesNotThrow(()=>[...ride.climbs,...ride.profileClimbs].sort((a,b)=>a.startMeters-b.startMeters));
    assert.ok(ride.road.length>1&&Number.isFinite(ride.stations.elevationAt(0)));
  }
});

import {mergeStandaloneRouteRows,routeSourceCredits,collectionArtwork} from '../../assets/route-library.mjs';
test('standalone catalogue rows deduplicate on repeated UI updates and provide source credit',()=>{
 const base={id:'base'},limburg={id:'limburgs-mooiste',originKey:'limburg-matrix'};
 assert.deepEqual(mergeStandaloneRouteRows([base,limburg],[limburg]),[base,limburg]);
 assert.deepEqual(mergeStandaloneRouteRows([base],[]),[base]);
 assert.match(routeSourceCredits(limburg),/limburg-matrix\/NOTICE\.html/);
});

test('all collection fallback icons have a valid SVG path',()=>{
 for(const c of [...ROUTE_COLLECTIONS,{id:'future-collection'}])assert.match(collectionArtwork(c),/<path d="M[^"]+"/);
});

import {selectLimburgCatalogueRows} from '../../assets/limburg-matrix/catalogue.mjs';
import {estimateCatalogueRows} from '../../assets/catalogue-eta.mjs';
test('AGR picker presents only >=10 km, both directions, with personalized ETA via shared calculator',async()=>{
 const raw=limburgCatalogue(matrix,descents,streets),rows=selectLimburgCatalogueRows(raw);
 assert.equal(raw.length,206);assert.equal(rows.length,32);assert.ok(rows.every(r=>r.distanceMeters>=10000));
 assert.ok(rows.every(r=>rows.some(x=>x.id===(r.id.endsWith('-reverse')?r.id.slice(0,-8):r.id+'-reverse'))));
 const estimated=await estimateCatalogueRows(rows,{targetPowerW:180,riderMassKg:75},{WorkerClass:null});
 assert.ok(estimated.every(r=>Number.isFinite(r.estimatedSeconds)&&r.estimatedSeconds>0));
 const ride=fs.readFileSync(new URL('../../ride.html',import.meta.url),'utf8'),library=fs.readFileSync(new URL('../../assets/route-library.mjs',import.meta.url),'utf8');
 assert.match(ride,/estimateStandaloneRows:estimatedLibraryRows/);assert.match(library,/localLimburgCatalogue\.then\(rows=>estimateStandaloneRows\(rows\)\)/);
});
