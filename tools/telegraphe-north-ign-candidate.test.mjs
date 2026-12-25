import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=path=>JSON.parse(readFileSync(new URL(path,import.meta.url),'utf8'));
test('Télégraphe is an independent, attributed, gated IGN north climb, not a QA bypass',()=>{
 const r=read('../docs/route-candidates/telegraphe-north-ign.json');
 assert.equal(r.status,'source-candidate-not-startable');
 assert.equal(r.trainerEligible,false);assert.equal(r.publicCatalogue,false);
 assert.equal(r.source.product,'BD TOPO 3.5');assert.equal(r.source.license,'Licence Ouverte / Open Licence 2.0');
 assert.equal(r.source.privateInputs,false);assert.equal(r.source.osmDerived,false);
 assert.equal(r.vertices.length,864);assert.equal(r.terrain.samples.length,r.vertices.length);
 assert.ok(r.vertices.every((p,i)=>p.length===4&&p.every(Number.isFinite)&&(!i||p[0]>r.vertices[i-1][0])));
 assert.ok(Math.abs(r.vertices.at(-1)[0]-12110.331240924825)<1e-8);
 assert.equal(r.vertices[0][3],715.1);assert.equal(r.vertices.at(-1)[3],1567.7);
 assert.equal(r.vertices.at(-1)[3],Math.max(...r.vertices.map(p=>p[3])));
 const sourceEdges=new Set(r.edges.map(e=>e.id));assert.equal(sourceEdges.size,r.edges.length);
 assert.ok(r.edges.every((e,i)=>e.precisionMeters===1.5&&e.startVertex<e.endVertex&&(!i||e.startVertex===r.edges[i-1].endVertex)));
 assert.equal(r.edges.at(-1).endVertex,r.vertices.length-1);
 assert.equal(r.edges.filter(e=>e.relativeGround===1).length,5);
 const [a,d]=r.vertices.slice(1).reduce(([a,d],p,i)=>{const dy=p[3]-r.vertices[i][3];return [a+Math.max(0,dy),d+Math.max(0,-dy)]},[0,0]);
 assert.ok(Math.abs(a-866.7)<1e-8&&Math.abs(d-14.1)<1e-8);
 assert.ok(r.terrain.samples.every(s=>Number.isFinite(s)));
 assert.ok(r.terrain.samples.some((s,i)=>Math.abs(s-r.vertices[i][3])>1),'ground is independent, not substituted for road elevations');
 assert.equal(r.terrain.kind,'bare-earth-context-only');assert.equal(r.terrain.requestedResolutionMeters,8);
 const h=readFileSync(new URL('../ride.html',import.meta.url),'utf8');assert.doesNotMatch(h,/telegraphe-north-ign/);
});


test('original road axis, both orientations and no invented terrain substitution',()=>{
 const r=read('../docs/route-candidates/telegraphe-north-ign.json'),v=r.vertices,d=v.at(-1)[0];
 const rev=[...v].reverse().map(([s,...xyz])=>[d-s,...xyz]);
 assert.deepEqual(rev[0].slice(1),v.at(-1).slice(1));assert.deepEqual(rev.at(-1).slice(1),v[0].slice(1));
 assert.equal(rev.at(-1)[0],d);
 for(let i=1;i<v.length;i++)assert.ok(Math.abs(v[i][0]-v[i-1][0]-Math.hypot(v[i][1]-v[i-1][1],v[i][2]-v[i-1][2]))<1e-8);
 assert.ok(r.edges.every(e=>e.twoWay&&e.stableId.startsWith('TRONROUT')));
 assert.equal(r.diagnostics.properXYSegmentCrossings.length,0);
 assert.equal(r.diagnostics.vertexRadiusBelow10mCount,12);
 assert.ok(r.diagnostics.minimumRawVertexCircumradiusMAtStation[0]>5);
 assert.ok(r.diagnostics.grade100mMaxPercentAtM[0]>13);
 // The negative residual is a real unresolved terrain/road discrepancy, not masked or thrown away.
 assert.ok(r.diagnostics.atGradeRoadMinusCoarseGroundRangeM[0]<-8);
});
test('five raised-road features keep independently sampled fine ground with evidence and unresolved clearance',()=>{
 const r=read('../docs/route-candidates/telegraphe-north-ign.json');
 assert.equal(r.diagnostics.bridgeGates.length,5);
 for(const b of r.diagnostics.bridgeGates){
  const t=b.fineTerrain,e=r.edges.find(e=>e.id===b.id);
  assert.equal(t.requestedResolutionMeters,1);
  assert.match(t.rawSha256,/^[a-f0-9]{64}$/);
  assert.equal(t.groundSamplesM.length,e.endVertex-e.startVertex+1);
  assert.ok(t.groundSamplesM.every(Number.isFinite));
  const delta=t.groundSamplesM.map((z,i)=>r.vertices[e.startVertex+i][3]-z);
  assert.deepEqual(t.roadMinusFineGroundRangeM,[Math.min(...delta),Math.max(...delta)]);
 }
 assert.ok(r.diagnostics.bridgeGates.some(b=>b.fineTerrain.roadMinusFineGroundRangeM[1]<0));
 assert.ok(r.gates.some(g=>g.includes('clearance')));
 assert.equal(r.trainerEligible,false);
});
