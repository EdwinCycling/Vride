import {test} from 'node:test';
import assert from 'node:assert/strict';
import {dryConnectorSupportAllowed,WIND_RETURN_CONNECTOR} from '../assets/dry-regional-scenery.js';
import {buildStelvioRoadSupports} from '../assets/stelvio-road-support.js';
import {makeRoadIndex} from '../assets/world-roadbed.js';
const samples=Array.from({length:11},(_,i)=>({x:i*5,y:1.5,z:0,tx:1,tz:0,kind:'connector',segmentId:WIND_RETURN_CONNECTOR,segmentProgressMeters:i*5}));
const groundHeight=()=>0;
test('return connector support is accepted on actual dry ground but never on water or designated bridge footprint',()=>{
 assert.equal(dryConnectorSupportAllowed(samples[0],samples[1],{groundHeight}),true);
 assert.equal(dryConnectorSupportAllowed(samples[0],samples[1],{groundHeight,isForbidden:(x,z)=>x>1&&x<4&&Math.abs(z)<1}),false);
 assert.equal(dryConnectorSupportAllowed(samples[0],samples[1],{groundHeight,isForbidden:(x,z)=>z>4.5}),false);
 assert.equal(dryConnectorSupportAllowed({...samples[0],segmentId:'other'}, {...samples[1],segmentId:'other'},{groundHeight,isForbidden:()=>true}),true);
});
test('existing shared support builder creates real land contact under the return pavement without modifying source geometry',()=>{
 const before=JSON.stringify(samples),index=makeRoadIndex(samples);
 const support=buildStelvioRoadSupports({samples,index,groundHeight,additionalIds:[WIND_RETURN_CONNECTOR],pavementVisible:(a,b)=>dryConnectorSupportAllowed(a,b,{groundHeight,isForbidden:(x,z)=>x>21&&x<29})});
 assert.ok(support.length);assert.equal(JSON.stringify(samples),before);
 const xyz=[...support[0].positions];assert.ok(xyz.some((v,i)=>i%3===1&&v<0));assert.ok(xyz.some((v,i)=>i%3===1&&v>1.4));assert.ok(xyz.every((v,i)=>i%3!==0||v<=20.01||v>=29.99));
});
test('north Valley–Leck connector cannot fill forbidden footprint and permits verified dry earth',()=>{
 const id='valley-north-leck-link',north=samples.map(p=>({...p,segmentId:id,y:.72,segmentProgressMeters:p.segmentProgressMeters+140}));
 assert.equal(dryConnectorSupportAllowed(north[0],north[1],{groundHeight}),true);
 assert.equal(dryConnectorSupportAllowed(north[0],north[1],{groundHeight,isForbidden:(x,z)=>x>1&&x<4&&Math.abs(z)<1}),false);
 assert.equal(dryConnectorSupportAllowed(north[0],north[1],{groundHeight,isForbidden:(x,z)=>z>4.5}),false);
 const before=JSON.stringify(north),opts={samples:north,index:makeRoadIndex(north),groundHeight,additionalIds:[id],pavementVisible:(a,b)=>dryConnectorSupportAllowed(a,b,{groundHeight,isForbidden:(x,z)=>x>21&&x<29})};
 assert.equal(buildStelvioRoadSupports({...opts,minGapOverrides:{[id]:.80}}).length,0);
 const support=buildStelvioRoadSupports({...opts,subMeterContactIds:[id],minGapOverrides:{[id]:.15}});
 assert.ok(support.length);assert.equal(JSON.stringify(north),before);
 assert.ok([...support[0].positions].every((v,i)=>i%3!==0||v<=20.01||v>=29.99));
});
