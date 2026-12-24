import test from 'node:test';
import assert from 'node:assert/strict';
import {eligiblePriorRouteRows,normalizeCreatorForm,buildSyntheticCandidates} from '../assets/outdoor-route-creator-panel.mjs';
import {rankRouteCandidates} from '../assets/outdoor-route-creator.mjs';
const valid={id:'one',name:'Owned route',world:'outdoor',source:'owner-original-file',permission:true,distanceKm:45,ascentMeters:300};
const form={sourceKind:'new',startLon:'4',startLat:'52',distanceKm:'50',averageSpeedKmh:'25',windStrategy:'headwind_first',shape:'loop',bendingOutbound:'0',bendingInbound:'0',randomnessOutbound:'2',randomnessInbound:'2',distanceTolerancePct:'10',minPavedPct:'90',minUnpavedPct:'70',surfacePreference:'paved',avoidFerries:'on',newRoadTargetPct:'30',beforeMinutes:'60',afterMinutes:'180'};
test('prior route list accepts owner original, excludes unproved source and duplicate',()=>{
 assert.deepEqual(eligiblePriorRouteRows([valid,{...valid,name:'duplicate'},{...valid,id:'bad',source:'strava-api'},{...valid,id:'virtual',world:'virtual'},{...valid,id:'denied',permission:false}]).map(r=>r.id),['one']);
 assert.throws(()=>normalizeCreatorForm({...form,sourceKind:'ride',priorIds:['unknown']},[valid]));
 assert.equal(normalizeCreatorForm({...form,sourceKind:'ride',priorIds:['one']},[valid]).intent.source.references.length,1);
});
test('all UI fields compile to typed intent; malformed numeric and missing custom coordinate fail',()=>{
 const r=normalizeCreatorForm(form);assert.equal(r.intent.filters.distanceKm,50);assert.equal(r.intent.filters.avoidFerries,true);assert.equal(r.options.beforeMinutes,60);
 assert.throws(()=>normalizeCreatorForm({...form,startLon:''}));assert.throws(()=>normalizeCreatorForm({...form,windStrategy:'custom'}));assert.throws(()=>normalizeCreatorForm({...form,newRoadTargetPct:'NaN'}));
});
test('synthetic candidate fixture actual geometry uses same duration/distance, no real data',()=>{
 const {intent}=normalizeCreatorForm(form),candidates=buildSyntheticCandidates(intent);
 assert.equal(candidates.length,3);assert.ok(candidates.every(c=>c.synthetic===true));assert.ok(candidates.every(c=>Math.abs(c.durationSeconds-c.actualDistanceKm/25*3600)<1e-5));
 assert.equal(rankRouteCandidates(intent,candidates)[0].id,'sample-a');
});
