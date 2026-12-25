import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as THREE from '../assets/vendor/three/0.160.0/build/three.module.js';
import {createTelegrapheNorthQaAdapter,buildQaSourceRoadGeometry} from './telegraphe-native-qa-adapter.mjs';
const road=readFileSync(new URL('../docs/route-candidates/telegraphe-north-ign.json',import.meta.url));
const measured=readFileSync(new URL('../docs/route-candidates/telegraphe-2307460-compatible-joins.json',import.meta.url));
const local={origin:'http://127.0.0.1:19833',simulatedOnly:true,persistence:false};
test('native QA locks out public/or real/persistent contexts, rejects altered source',async()=>{
 for(const c of [{...local,origin:'https://example.net'},{...local,simulatedOnly:false},{...local,persistence:true}])await assert.rejects(()=>createTelegrapheNorthQaAdapter({roadBytes:road,measuredBytes:measured,context:c}),/local.*QA/i);
 const copy=Buffer.from(road);copy[12]^=1;await assert.rejects(()=>createTelegrapheNorthQaAdapter({roadBytes:copy,measuredBytes:measured,context:local}),/source fingerprint/i);
});
test('source station, immutable original profile and reverse grade remain exact; measured overlay distinct',async()=>{
 const a=await createTelegrapheNorthQaAdapter({roadBytes:road,measuredBytes:measured,context:local}),b=await createTelegrapheNorthQaAdapter({roadBytes:road,measuredBytes:measured,context:local,direction:'reverse'}),r=JSON.parse(road);
 assert.equal(a.lengthM,r.vertices.at(-1)[0]);assert.equal(a.sourceRoad.length,864);assert.equal(a.trainerEligible,false);assert.equal(a.canPersist,false);
 for(const p of r.vertices.filter((_,i)=>i%17===0)){
  const s=a.sampleAt(p[0]),t=b.sampleAt(a.lengthM-p[0]);assert.ok(Math.abs(s.sourceElevationM-p[3])<1e-8);assert.ok(Math.abs(s.sourcePosition[0]-(p[1]-r.vertices[0][1]))<1e-8);assert.ok(Math.abs(s.sourcePosition[2]-(r.vertices[0][2]-p[2]))<1e-8);
  assert.ok(Math.abs(s.sourceGradeDiagnosticPercent+t.sourceGradeDiagnosticPercent)<1e-8);assert.equal(s.trainerGradePercent,null);
 }
 assert.equal(a.measuredOverlay.length,96);assert.equal(a.measuredOverlay[0].sourceStationM,272);assert.equal(a.measuredOverlay.at(-1).sourceStationM,462);assert.equal(b.measuredOverlay[0].sourceStationM,462);
 assert.notEqual(a.measuredOverlay[0].observedPosition[1],a.sampleAt(272).sourceElevationM);assert.equal(a.sampleMeasuredAt(271),null);assert.equal(a.sampleMeasuredAt(463),null);assert.equal(a.sampleMeasuredAt(273),null,'no synthetic measured interpolant');assert.ok(a.sampleMeasuredAt(272));
 assert.equal(a.sampleAt(380).bridgeGateId,'troncon_de_route.2307460');assert.equal(a.sampleAt(5594.323229478725).explicitTerrainHold,true);
 const finish=a.advance(a.lengthM-.2,1);assert.equal(finish.positionM,a.lengthM);assert.ok(Math.abs(finish.advanceM-.2)<1e-8);assert.equal(finish.finished,true);
});
test('uses common native ribbon utility and common triangle sampler, terrain missing is explicit not fake',async()=>{
 const a=await createTelegrapheNorthQaAdapter({roadBytes:road,measuredBytes:measured,context:local});
 assert.ok(a.renderRoad.length>a.sourceRoad.length);assert.ok(a.renderDiagnostics.maxLateralM<=.600000001&&a.renderDiagnostics.maxVerticalM<=.250000001);assert.equal(a.terrainAvailable,false);assert.equal(a.terrainAt(0,0),null);assert.throws(()=>a.createTerrainGeometry(THREE),/source terrain/i);
 const m=buildQaSourceRoadGeometry(THREE,a);assert.ok(m.geometry.getAttribute('position').count===a.renderRoad.length*2);assert.ok(m.geometry.index.count>0);
 const probe=m.sampleRoad(1000,0);assert.ok(Number.isFinite(probe.y));assert.equal(m.contactCertified,false);const b=await createTelegrapheNorthQaAdapter({roadBytes:road,measuredBytes:measured,context:local,direction:'reverse'}),rm=buildQaSourceRoadGeometry(THREE,b),rev=rm.sampleRoad(a.lengthM-1000,0);assert.ok(Math.abs(probe.y-rev.y)<1e-8&&Math.abs(probe.tx+rev.tx)<1e-8&&Math.abs(probe.tz+rev.tz)<1e-8);m.geometry.dispose();rm.geometry.dispose();
});


test('no QA adapter, viewer or source documents wired into the production entry',()=>{
 const html=readFileSync(new URL('../ride.html',import.meta.url),'utf8');assert.doesNotMatch(html,/telegraphe-native-qa-adapter|telegraphe-north-ign-local-visual-qa|telegraphe-2307460-compatible-joins/);
 const build=readFileSync(new URL('./build-netlify.cjs',import.meta.url),'utf8');assert.doesNotMatch(build,/telegraphe-native-qa-preview|telegraphe-2307460-compatible-joins/);
});
