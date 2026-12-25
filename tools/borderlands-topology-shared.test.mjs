import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {WORLD_CIRCUITS,compileWorldCircuit} from '../assets/world-circuits.js';
import {buildWorldRouteGeometry} from '../assets/world-route-geometry.js';
import {circuitContinuationIds} from '../assets/world-lap-plan.mjs';
import {createElevationProfileSampler} from '../assets/world-route-runtime.js';
import {BORDERLANDS_CONNECTOR_IDS,borderlandsConnectorPolyline} from '../assets/borderlands-pienza-links.js';
const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH),by=new Map(graph.segments.map(e=>[e.id,e])),c=id=>compileWorldCircuit(graph,WORLD_CIRCUITS.find(x=>x.id===id));
test('measured GPX source unchanged and full original Borderlands loop remains exact prefix of Duo',()=>{const sha=createHash('sha256').update(readFileSync(new URL('../assets/world-gpx-route-data.js',import.meta.url))).digest('hex');assert.equal(sha,'3a0c83319c48dcd1f58b247e97b2651130d685f19286c71c2c554b2baa2e745b');const base=c('tuesday-group-ride-border'),duo=c('borderlands-pienza-duo');assert.equal(base.distanceMeters,33888);assert.deepEqual(duo.legs.slice(0,base.legs.length),base.legs);assert.ok(circuitContinuationIds(graph,WORLD_CIRCUITS,compileWorldCircuit,base.id).includes(duo.id));assert.equal(duo.finishNodeId,base.start);});
test('Duo uses one physical shared central road in both directions, with distinct end forks',()=>{const d=c('borderlands-pienza-duo');for(const id of ['border-pienza-common-north','border-pienza-common-tail']){assert.equal(graph.segments.filter(e=>e.id===id).length,1);assert.deepEqual(d.legs.filter(l=>l.edgeId===id).map(l=>l.reverse),[false,true]);assert.equal(by.get(id).logicalOnly??false,false)}assert.equal(c('four-gpx-grand-tour').legs.filter(l=>l.edgeId==='border-grand-return-to-flanders').length,1);assert.ok(!c('four-gpx-grand-tour').legs.some(l=>l.edgeId==='border-pienza-entry-south'&&l.reverse));});
test('new gateway display simplification never erases endpoints or crowds out short source loops',()=>{for(const id of BORDERLANDS_CONNECTOR_IDS){const e=WORLD_MAP_GRAPH.segments.find(e=>e.id===id),a=WORLD_MAP_GRAPH.nodes.find(n=>n.id===e.from),b=WORLD_MAP_GRAPH.nodes.find(n=>n.id===e.to);assert.ok(e.mapPoints.length<110,id);assert.deepEqual(e.mapPoints[0],[a.x,a.y]);assert.deepEqual(e.mapPoints.at(-1),[b.x,b.y]);const pts=borderlandsConnectorPolyline(id),length=pts.slice(1).reduce((s,p,i)=>s+Math.hypot(p[0]-pts[i][0],p[1]-pts[i][1]),0);assert.ok(Math.abs(length-e.lengthMeters)<1,id);}});
test('south synthetic ridge reaches measured neighbouring hillside, with bounded grade and rounded crest',()=>{const s=by.get('border-pienza-common-tail'),sample=createElevationProfileSampler(s.elevationProfile);assert.equal(sample(0),250);assert.equal(sample(s.lengthMeters),375);let peak=0;for(let m=0;m<s.lengthMeters-10;m+=10)peak=Math.max(peak,Math.abs(sample(m+10)-sample(m))/10);assert.ok(peak<.13,peak);assert.ok(Math.abs(sample(s.lengthMeters)-sample(s.lengthMeters-20))/20<.025);const p=by.get('pienza-route'),ps=createElevationProfileSampler(p.elevationProfile);for(let z=8400;z<=8600;z+=50){const n=p.mapPoints.reduce((a,q,i)=>Math.hypot(q[0]-16820,q[1]-z)<a.d?{d:Math.hypot(q[0]-16820,q[1]-z),i}:a,{d:Infinity,i:0}),h=ps(n.i/(p.mapPoints.length-1)*p.lengthMeters);assert.ok(Math.abs(h-sample(z-7000))<30,{z,h,synthetic:sample(z-7000)});}});
test('terrain bank correction protects original roads and fades exactly outside authored corridor',()=>{const source=readFileSync(new URL('../ride.html',import.meta.url),'utf8'),fn=source.match(/function borderConnectorBank\(x,z,base,original\)\{[\s\S]*?\n\}/)[0],smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t)};const evaluate=(d,protectedD,x=16820)=>vm.runInNewContext(fn+';borderConnectorBank(x,7000,400,350)',{x,smooth,borderConnectorTerrainIndex:{nearest:()=>d===null?null:{d,y:250}},borderProtectedTerrainIndex:{nearest:()=>protectedD===null?null:{d:protectedD}}});assert.equal(evaluate(0,0),350);assert.equal(evaluate(0,20),350);assert.equal(evaluate(0,null,18000),350);assert.equal(evaluate(null,null),350);assert.equal(evaluate(0,null),249.4);});
import {makeRoadSamples,makeRoadIndex} from '../assets/world-roadbed.js';
import {shapeTuscanConnectorValley} from '../assets/pienza-hills-bedding.mjs';
import {buildTuscanViaducts} from '../assets/tuscan-connector-viaduct.mjs';
import {buildStelvioRoadSupports} from '../assets/stelvio-road-support.js';
test('new joined Tuscan corridor replaces only the obsolete flying bridge/valley topology while preserving the original helper safety tests',()=>{
 const samplers=new WeakMap(),heightAt=(profile,m)=>{if(!samplers.has(profile))samplers.set(profile,createElevationProfileSampler(profile));return samplers.get(profile)(m);};
 const samples=makeRoadSamples(graph.segments,heightAt,30),heights=new Float32Array(41**2).fill(400);
 const current=shapeTuscanConnectorValley({heights,gridSize:40,worldSize:38000,samples});
 assert.equal(current.changed,0,'retired lower crossing station must not cut new topology');assert.ok(heights.every(h=>h===400));
 assert.equal(buildTuscanViaducts({samples,index:makeRoadIndex(samples),groundHeight:()=>100}).length,0,'retired crossings cannot emit ghost viaducts');
});
test('all newly authored road branches receive the existing screened support policy, without removing source/older support IDs',()=>{
 const source=readFileSync(new URL('../ride.html',import.meta.url),'utf8');
 const supportList=source.match(/additionalIds:\[([^\]]*)\]/)?.[1];assert.ok(supportList,'screened support IDs wired into runtime');
 const supportIds=new Set(supportList.split(',').map(id=>id.trim()));
 for(const id of ["'track-loop'","'alpine-fork-to-track'",'...deathConnectorIds','...borderlandsSupportIds',"'windy-canyon'",'WIND_RETURN_CONNECTOR','...BORDERLANDS_CONNECTOR_IDS','...VALLEY_CONNECTOR_IDS','...VALLEY_EDGE_IDS','...LECK_CONNECTOR_IDS','...LECK_EDGE_IDS'])assert.ok(supportIds.has(id),`missing screened support ID/group ${id}`);
 assert.match(source,/const borderlandsSupportIds=\['tuesday-border-route','tuesday-border-close'\]/);
 const ids=['stelvio-ai-climb','pienza-close','windy-canyon','tuesday-border-route','tuesday-border-close',...BORDERLANDS_CONNECTOR_IDS],samples=ids.flatMap((id,n)=>Array.from({length:11},(_,i)=>({x:i*3,y:9,z:n*100,tx:1,tz:0,kind:'gpx-connector',segmentId:id,segmentProgressMeters:i*3})));
 const supports=buildStelvioRoadSupports({samples,index:makeRoadIndex(samples),groundHeight:()=>4,additionalIds:['windy-canyon','tuesday-border-route','tuesday-border-close',...BORDERLANDS_CONNECTOR_IDS]});
 for(const id of new Set(ids)){assert.ok(supports.some(s=>s.segmentId===id&&s.supported>0),id);}
 const cache=readFileSync(new URL('../sw.js',import.meta.url),'utf8');assert.ok(cache.includes('/assets/borderlands-pienza-links.js?v=1'));assert.ok(source.includes('/assets/borderlands-pienza-links.js?v=1'));
});
test('shallow authored gravel verges avoid redundant solid faces without changing inherited support thresholds',()=>{
 const road=(id,z)=>Array.from({length:11},(_,i)=>({x:i*3,y:9,z,tx:1,tz:0,kind:'gpx-connector',segmentId:id,segmentProgressMeters:i*3}));
 const inherited=road('stelvio-ai-climb',0),authored=road('border-pienza-common-tail',100),samples=[...inherited,...authored],index=makeRoadIndex(samples);
 const opts={samples,index,additionalIds:['border-pienza-common-tail'],minGapOverrides:{'border-pienza-common-tail':1.65}};
 const shallow=buildStelvioRoadSupports({...opts,groundHeight:()=>8});assert.ok(shallow.some(s=>s.segmentId==='stelvio-ai-climb'));assert.ok(!shallow.some(s=>s.segmentId==='border-pienza-common-tail'));
 const deep=buildStelvioRoadSupports({...opts,groundHeight:()=>6});assert.ok(deep.some(s=>s.segmentId==='border-pienza-common-tail'&&s.supported>0));
});
