import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as THREE from '../assets/vendor/three/0.160.0/build/three.module.js';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {buildWorldRouteGeometry} from '../assets/world-route-geometry.js';
import {createElevationProfileSampler} from '../assets/world-route-runtime.js';
import {makeRoadSamples,makeRoadIndex} from '../assets/world-roadbed.js';
import {buildNativeValleyTerrain,nativeValleyContains} from '../assets/native-valley-terrain.mjs';
import {planSettlementKit} from '../assets/ride-settlement-kit.js';
import {stageConnectorHamlet} from '../assets/connector-hamlet-pilot.mjs';
import {nativeAlpineYardAtlas} from '../assets/native-valley-tree-inventory.mjs';

const js=readFileSync(new URL('../ride.html',import.meta.url),'utf8');
const noise=new Function(js.slice(js.indexOf('const hash = (x, y)'),js.indexOf('const smooth = (a, b, x)'))+';return {fbm,ridged};')();
const sunDir=new THREE.Vector3().setFromSphericalCoords(1,THREE.MathUtils.degToRad(79),THREE.MathUtils.degToRad(-24));
const sunFlat=new THREE.Vector3(sunDir.x,0,sunDir.z).normalize();
const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH),cache=new WeakMap();
function h(p,m){if(!cache.has(p))cache.set(p,createElevationProfileSampler(p));return cache.get(p)(m);}
const samples=makeRoadSamples(graph.segments,h),ix=makeRoadIndex(samples);
const terrain=buildNativeValleyTerrain({THREE,noise:{...noise,sunFlat},sunDir,coarseHeightAt:()=>40,coarseGrid:{x0:-9000,z0:-11000,step:25,nx:400,nz:440},worldSamples:samples});
const opts={samples,segments:graph.segments,ground:terrain.heightAt,near:ix.nearest,isWater:(x,z)=>terrain.heightAt(x,z)===null,nativeContains:(x,z,r)=>[[-r,-r],[-r,r],[r,-r],[r,r],[0,0]].every(([dx,dz])=>nativeValleyContains(x+dx,z+dz))};
const existingSites=planSettlementKit(opts),before=JSON.stringify(existingSites);

test('native connector proposal has all five central Alpine lots and six measured paths; cannot activate',()=>{
 const p=stageConnectorHamlet({...opts,existingSites});
 assert.equal(p.status,'HOLD');assert.equal(p.reason,'complete mounted owner inventory required');
 assert.equal(p.site.objects.length,5);assert.equal(p.site.yard.paths.length,6);
 assert.ok(p.relief.every(r=>r>=0&&r<.12));assert.ok(Math.abs(p.site.station-1235.6751074687018)<.03);
 assert.equal(p.releaseReady,false);assert.equal(JSON.stringify(existingSites),before);
});
test('native marker/rock/tree conflict and missing fourth mask stop it, no old owner touched',()=>{
 const p=stageConnectorHamlet({...opts,existingSites});
 const o=p.site.objects[0];
 const blocker={x:o.x,z:o.z,radius:1,owner:'existing tree'};
 const far={x:o.x+500,z:o.z,radius:1,owner:'unrelated old owner'};
 const blocked=stageConnectorHamlet({...opts,existingSites,legacyOwners:[blocker],ownersComplete:true,fourthYardMaskReady:true});assert.equal(blocked.reason,'existing physical owner blocks pilot');assert.equal(blocked.blockedOwner,blocker.owner);assert.equal(blocked.yardAtlas,undefined);
 assert.equal(stageConnectorHamlet({...opts,existingSites,legacyOwners:[far],ownersComplete:true}).reason,'fourth yard grass mask not installed');
 const eligible=stageConnectorHamlet({...opts,existingSites,legacyOwners:[far],ownersComplete:true,fourthYardMaskReady:true});
 assert.equal(eligible.status,'PREVIEW_ONLY');assert.equal(eligible.yardAtlas.count,4);assert.equal(eligible.releaseReady,false);assert.equal(JSON.stringify(existingSites),before);
});
test('fails closed if source, baseline or native terrain changes',()=>{
 assert.equal(stageConnectorHamlet({...opts,segments:graph.segments.filter(e=>e.id!=='valley-north-leck-link')}).reason,'source changed');
 assert.equal(stageConnectorHamlet({...opts,existingSites:[]}).reason,'previous settlement plan changed');
 assert.equal(stageConnectorHamlet({...opts,existingSites,nativeContains:()=>false}).reason,'outside native terrain owner');
});

test('fourth yard atlas retains each existing strip byte-for-byte, protects every new lot/path and leaves other ground unmasked',()=>{
 const p=stageConnectorHamlet({...opts,existingSites});
 const old=existingSites.filter(s=>s.style==='alpine'),atlas=nativeAlpineYardAtlas(old),four=nativeAlpineYardAtlas([...old,p.site]);
 assert.equal(atlas.count,3);assert.equal(four.count,4);assert.equal(four.width,1024);assert.deepEqual(four.origins.slice(0,3),atlas.origins);
 for(let j=0;j<atlas.size;j++)assert.deepEqual(four.data.subarray(j*four.width,j*four.width+atlas.width),atlas.data.subarray(j*atlas.width,(j+1)*atlas.width));
 const read=(x,z)=>{const [ox,oz]=four.origins[3],u=Math.floor((x-ox)*four.size/four.span),v=Math.floor((z-oz)*four.size/four.span);return u<0||u>=four.size||v<0||v>=four.size?0:four.data[v*four.width+3*four.size+u];};
 for(const o of p.site.objects)assert.equal(read(o.x,o.z),255);
 for(const path of p.site.yard.paths)for(const section of path.sections)assert.equal(read(section[1].x,section[1].z),255);
 assert.equal(read(p.site.x+100,p.site.z+100),0);const overflow=nativeAlpineYardAtlas([...old,p.site,p.site]);assert.equal(overflow.count,4);assert.equal(overflow.overflow,1);assert.deepEqual(overflow.data,four.data);
 const source=readFileSync(new URL('../ride.html',import.meta.url),'utf8');assert.match(source,/uNativeAlpineYardOriginD/);assert.match(source,/uNativeAlpineYardCount>3\.5/);assert.match(source,/\(3\.\+az\.x\)\/uNativeAlpineYardCount/);
});

// Actual reverse D85 observations at the former 1193.69m site. These 12
// probe samples and 22 nearby owner circles are evidence of obstruction,
// NOT an exhaustive inventory around the new 1235.68m site. Keep HOLD.
test('relocated candidate clears known old native observations without authorizing mount',()=>{
 const p=stageConnectorHamlet({...opts,existingSites});
 const nativeProbePoints=[[-5381.597378753164,-9011.792411641634],[-5381.597378753164,-9011.142411641633],[-5381.597378753164,-9010.492411641633],[-5380.947378753164,-9011.792411641634],[-5380.947378753164,-9011.142411641633],[-5370.630835504458,-9003.199594360427],[-5370.996471670062,-9002.931516480032],[-5381.8787566814735,-9011.502253433327],[-5381.831633270962,-9011.64688728315],[-5381.831633270962,-9010.99688728315],[-5381.181633270961,-9011.64688728315],[-5381.916618078335,-9010.296547202677]];
 const knownOwnerCircles=[[-5402.031402802095,-9110.92034552712,1.1340972179826396],[-5395.82730201073,-9117.66551679466,3.468023072430998],[-5485.71959650144,-9061.855246662162,6.678788420423582],[-5430.322834756225,-9086.078406660818,4.2045700872967515],[-5352.727864403278,-8906.389052397572,3.432973256332377],[-5437.250214628875,-9078.362988191657,2.381550383386589],[-5335.514520877041,-9099.396076751873,0.8555592590692616],[-5418.886430445127,-9074.801923241466,5.0505086587526264],[-5468.84441038128,-9077.559436671436,4.744235763022925],[-5330.437631811947,-8899.190315394662,2.6666904407408576],[-5401.270725298673,-9090.187704539858,7.7071175606124624],[-5357.831530156545,-8891.160981263965,2.199786948121354],[-5403.181821340695,-8890.51061833743,2.6662551115898587],[-5306.091488339007,-9094.01167545002,2.424289250584932],[-5406.113130622543,-8886.614610208198,2.025255164178975],[-5371.5554598810295,-8971.981846044264,1.518133984598797],[-5319.958533927392,-8998.715481117886,1.561817526617674],[-5332.854918146376,-8953.66255736944,3.8913965012876037],[-5272.3598585533555,-8987.974196749477,3.4338809176416043],[-5324.278644704448,-8991.398434834122,2.6685512643337717],[-5320.457994435082,-8997.370172672101,0.7689079483297001],[-5481.076784860706,-9018.978406919587,0.6070912275870214]];
 assert.equal(p.status,'HOLD');assert.equal(p.reason,'complete mounted owner inventory required');
 assert.equal(p.oldSiteCount,existingSites.length);assert.equal(p.oldObjectCount,existingSites.reduce((n,s)=>n+s.objects.length,0));
 assert.equal(p.site.fraction,0.17616050083472687);
 const pointsAndCircles=[...nativeProbePoints.map(([x,z])=>[x,z,0]),...knownOwnerCircles];
 const measuredMargin=Math.min(...p.envelope.flatMap(o=>pointsAndCircles.map(([x,z,r])=>Math.hypot(o.x-x,o.z-z)-o.radius-r-.25)));
 assert.ok(measuredMargin>15.0,'two-metre verge setback still clears previous native observations: '+measuredMargin);
 assert.equal(stageConnectorHamlet({...opts,existingSites,legacyOwners:knownOwnerCircles.map(([x,z,radius])=>({x,z,radius})),ownersComplete:false,fourthYardMaskReady:true}).status,'HOLD');
 assert.equal(p.releaseReady,false);assert.equal(JSON.stringify(existingSites),before);
});

// Actual reverse D85 measurement at 1235.675m found 18 hits, all on the
// existing rendered gravel-verge triangles, exclusively entry envelope.
// Keep those triangles: move ONLY the proposed new lots 2m outward and
// end its new access path at a safe 7.7m along the same local normal.
test('pilot-only setback keeps the measured gravel verge, native owners, road and all existing yard records',()=>{
 const p=stageConnectorHamlet({...opts,existingSites}),s=p.site;
 const gravelHits=[[-5410.825675543277,-9016.408358579783],[-5411.5425485529395,-9016.49197586575],[-5411.192548552939,-9016.49197586575],[-5411.192548552939,-9016.14197586575],[-5410.84254855294,-9016.14197586575],[-5410.492548552939,-9016.14197586575],[-5410.14254855294,-9016.14197586575],[-5411.909421562605,-9016.575593151718],[-5411.909421562605,-9016.225593151717],[-5411.559421562605,-9016.575593151718],[-5411.559421562605,-9016.225593151717],[-5411.559421562605,-9015.875593151717],[-5411.209421562605,-9016.225593151717],[-5411.209421562605,-9015.875593151717],[-5410.859421562604,-9016.225593151717],[-5410.859421562604,-9015.875593151717],[-5410.509421562605,-9016.225593151717],[-5410.509421562605,-9015.875593151717]];
 const nearbyOwnerCircles=[[-5402.031402802095,-9110.92034552712,1.1340972179826396],[-5449.501801514998,-9120.52365730051,4.74376399080583],[-5395.82730201073,-9117.66551679466,3.468023072430998],[-5485.71959650144,-9061.855246662162,6.678788420423582],[-5430.322834756225,-9086.078406660818,4.2045700872967515],[-5435.1767908083275,-9132.710325764492,3.338081593389036],[-5437.250214628875,-9078.362988191657,2.381550383386589],[-5512.638206011616,-9078.397487290204,3.986750932784302],[-5465.083732153289,-9114.167480263859,2.557065145078659],[-5418.886430445127,-9074.801923241466,5.0505086587526264],[-5468.84441038128,-9077.559436671436,4.744235763022925],[-5486.3959334325045,-9124.227394466288,7.199286149498655],[-5495.169570087455,-9090.258238837123,0.9340663308993775],[-5401.270725298673,-9090.187704539858,7.7071175606124624],[-5502.123208600096,-9101.049601566046,2.2012825963997362],[-5513.186433701776,-9071.095103397965,2.3393570768262855],[-5475.898560718633,-8901.387551566586,5.421397796649096],[-5534.824335365556,-9068.529793992639,5.417812042039097],[-5451.154442736879,-9122.845640056767,2.74260143437915],[-5481.65788280312,-9085.246306611225,1.7556855161336211],[-5498.602558975108,-9071.19123567827,6.210587464951339],[-5371.5554598810295,-8971.981846044264,1.518133984598797],[-5319.958533927392,-8998.715481117886,1.561817526617674],[-5332.854918146376,-8953.66255736944,3.8913965012876037],[-5324.278644704448,-8991.398434834122,2.6685512643337717],[-5320.457994435082,-8997.370172672101,0.7689079483297001],[-5481.076784860706,-9018.978406919587,0.6070912275870214]];
 const nearbyMeshCircles=[[-5449.708469260839,-9023.188825224532,0.29159860809464033],[-5449.555807224437,-9023.356605109922,0.0698161620682332],[-5449.558034030764,-9023.357335376013,0.044945731271504794],[-5449.684826154447,-9022.96322219761,0.0698161620682332],[-5449.687052960775,-9022.963952463702,0.044945731271504794],[-5449.788426228765,-9023.215049024391,0.07363765087187385],[-5449.656833503298,-9023.171890193353,0.08840873691027216],[-5449.658634331453,-9023.172480823947,0.07754647310372285],[-5449.708953956499,-9023.188983549655,0.4036565497582421],[-5419.083896197775,-9074.474123363345,7.38692276225484]];
 const gap=rows=>Math.min(...p.envelope.flatMap(o=>rows.map(([x,z,r=0])=>Math.hypot(o.x-x,o.z-z)-o.radius-r-.25)));
 assert.equal(s.station,1235.6751074687018);assert.deepEqual(s.objects.map(o=>o.across),[15,16,15,20,32]);
 assert.ok(p.relief.every(r=>r>=0&&r<.12));assert.equal(s.yard.paths.length,6);
 const entry=s.yard.paths.find(path=>path.kind==='entry'),across=o=>((o.x-s.x)*-s.frame.tz+(o.z-s.z)*s.frame.tx)*s.side;
 assert.equal(entry.width,2.30);assert.ok(Math.abs(across(entry.sections.at(-1)[1])-7.7)<1e-7);
 assert.ok(Math.min(...entry.sections.flat().map(across))>7.1,'actual entry edges no longer reach old verge');
 assert.ok(gap(gravelHits)>.7,'conservative circles clear all observed gravel triangles without ignoring them');
 assert.ok(gap(nearbyOwnerCircles)>15);assert.ok(gap(nearbyMeshCircles)>7);
 for(const path of s.yard.paths)for(const row of path.sections)for(const q of row){assert.ok(q.ok);assert.ok(Math.abs(q.y-terrain.heightAt(q.x,q.z)-.065)<1e-8);assert.ok(ix.nearest(q.x,q.z,26).d>=5.1);}
 assert.equal(p.status,'HOLD');assert.equal(p.reason,'complete mounted owner inventory required');assert.equal(p.releaseReady,false);
 assert.equal(JSON.stringify(existingSites),before,'full old fixture rows preserved');
});

import {captureConnectorOwners,prepareConnectorPreview,prepareConnectorPreviewAsync,connectorApproachProgress,activateConnectorPreview,connectorOwnerSignature,connectorOwnersMatch,connectorOwnersMatchAsync} from '../assets/connector-hamlet-runtime.mjs';
test('native preview first requires current owner rows, real contact and actual scene probe; never relaxes gravel ownership',()=>{
 const inventory=captureConnectorOwners({spots:[[0,1,0,1]],worldShrubs:[],worldRocks:[],worldFlowers:[],sharedLandscapeOccupancy:[],worldHabitatPlacements:[]});
 assert.ok(inventory.complete);assert.deepEqual(inventory.counts,{tree:1});assert.deepEqual(Object.keys(inventory.owners[0]),['owner','x','z','radius','species','rootY']);
 assert.equal(captureConnectorOwners({spots:[]}).complete,false);
 const defaultRow=[20,2,21],validRow=[23,2,24,1],src={spots:[defaultRow,validRow],worldShrubs:[],worldRocks:[],worldFlowers:[],sharedLandscapeOccupancy:[],worldHabitatPlacements:[]};
 assert.equal(captureConnectorOwners(src).complete,false);assert.equal(captureConnectorOwners({...src,renderedDefaultTrees:new Map([[defaultRow,NaN]])}).complete,false);
 const complete=captureConnectorOwners({...src,renderedDefaultTrees:new Map([[defaultRow,5.3]])});assert.equal(complete.complete,true);assert.deepEqual(complete.owners[0],captureConnectorOwners({...src,spots:[validRow]}).owners[0]);assert.deepEqual(complete.owners[1],{owner:'tree-rendered-default:0',x:20,z:21,radius:5.3});
 const invalid=captureConnectorOwners({spots:[[0,1,0,1]],worldShrubs:[[2,1,3,0]],worldRocks:[],worldFlowers:[],sharedLandscapeOccupancy:[],worldHabitatPlacements:[]});assert.equal(invalid.complete,false);assert.deepEqual(invalid.invalidGroups,{shrub:1});
 const placement={key:'same route',items:[],stream:{mounted:0}},contact={id:'valley-north-leck-link',station:1235.6751074687018,hits:[true,true,true]};
 const inputs={T:THREE,scene:new THREE.Scene(),stageOptions:{...opts,existingSites},inventory,placement,contact};
 assert.equal(prepareConnectorPreview({...inputs,contact:{...contact,hits:[true,false,true]}}).reason,'actual nearby wheel/road contact required');
 const pending=prepareConnectorPreview({...inputs,placement:{...placement,pending:true}});assert.equal(pending.reason,'complete current physical owners required');assert.deepEqual(pending.planner,{key:'same route',pending:true,ready:true,error:null,itemCount:0});
 const incomplete=prepareConnectorPreview({...inputs,inventory:invalid});assert.equal(incomplete.reason,'complete current physical owners required');assert.equal(incomplete.invalid,1);assert.deepEqual(incomplete.invalidGroups,{shrub:1});
 let probes=0;const blocked=prepareConnectorPreview({...inputs,probeFactory:()=>()=>{probes++;return true;}});
 assert.equal(blocked.status,'HOLD');assert.equal(blocked.reason,'existing physical scene blocks pilot');assert.equal(probes,1);
 const clear=prepareConnectorPreview({...inputs,probeFactory:()=>()=>false});assert.equal(clear.status,'READY_PREVIEW');assert.ok(clear.physicalProof.sceneChecks>9000);assert.equal(clear.yardAtlas.count,4);assert.equal(clear.releaseReady,false);
 const site=clear.site.objects[0];const ix=captureConnectorOwners({spots:[[site.x,site.y,site.z,1]],worldShrubs:[],worldRocks:[],worldFlowers:[],sharedLandscapeOccupancy:[],worldHabitatPlacements:[]});
 assert.equal(prepareConnectorPreview({...inputs,inventory:ix,probeFactory:()=>()=>false}).reason,'existing physical owner blocks pilot');
 assert.equal(prepareConnectorPreview({...inputs,placement:{...placement,items:[{objectId:'old race object',x:site.x,z:site.z,width:2,depth:2}]},probeFactory:()=>()=>false}).reason,'existing physical owner blocks pilot');
 const snapshot={key:placement.key,items:placement.items,itemSignature:JSON.stringify(placement.items)};let current=snapshot,steps=[],rawOwner={spots:[[0,1,0,1]],worldShrubs:[],worldRocks:[],worldFlowers:[],sharedLandscapeOccupancy:[],worldHabitatPlacements:[]};
 const action=name=>()=>{steps.push(name);return ()=>steps.push('undo '+name);};
 const args={mount:action('mount'),installMask:action('mask'),registerYard:action('yard'),current:()=>current,currentOwners:()=>rawOwner};
 const mounted=activateConnectorPreview(clear,args);assert.equal(mounted.status,'MOUNTED_PREVIEW');assert.equal(mounted.releaseReady,false);assert.equal(mounted.verify(),true);
 rawOwner.spots[0][0]=.01;assert.equal(mounted.verify(),false);assert.deepEqual(steps,['mount','mask','yard','undo yard','undo mask','undo mount']);
 assert.equal(activateConnectorPreview(clear,args).reason,'physical owners changed before preview');assert.equal(steps.length,6);
 current=snapshot;rawOwner.spots[0][0]=0;steps=[];assert.equal(activateConnectorPreview(clear,{...args,installMask:()=>{throw Error('missing shader');}}).reason,'preview installation failed');assert.deepEqual(steps,['mount','undo mount']);
});
test('only eligible fixed ride normal path activates, manual QA remains explicitly gated, preserves legacy plan and rolls back on source changes',()=>{
 const source=readFileSync(new URL('../ride.html',import.meta.url),'utf8');
 assert.match(source,/if\(connectorManualQA\)window\.__qaConnectorMount/);
 assert.match(source,/const connectorEligible=WORLD_ROUTE&&\['alpine-valley-leckhampton','alpine-valley-leckhampton-reverse'\]/);
 assert.match(source,/connectorManualQA=connectorEligible&&testTrainerEnabled&&localTestParams\?\.get\('qaConnectorHamlet'\)==='1'/);
 assert.match(source,/updatePlacements\(\);autoConnectorMount\(\)/);
 assert.match(source,/!connectorEligible\|\|connectorManualQA\|\|connectorPreviewAttempted/);
 assert.match(source,/connectorConfigKey!==placementConfigKey\)rollbackConnectorPreview/);
 assert.match(source,/nativeAlpineYardUniforms\.uNativeAlpineYardCount\.value=4/);assert.match(source,/nativeAlpineYardUniforms\.uNativeAlpineYardCount\.value=3/);
 assert.match(source,/settlementLayer\?\.update\(pose\.p,uTime\.value\)/);
 assert.doesNotMatch(source,/settlementSites\.(?:push|splice)\(.*connector/);
});

test('fixed physical connector lookahead cannot activate other routes, a passed site, reverse sign errors or remote contact',()=>{
 const o={routeId:'alpine-valley-leckhampton',edgeId:'valley-north-leck-link',station:1000,direction:1,progress:4000};
 assert.ok(Math.abs(connectorApproachProgress(o)-4235.675107468702)<1e-8);
 assert.equal(connectorApproachProgress({...o,routeId:'world-free'}),null);
 assert.equal(connectorApproachProgress({...o,edgeId:'other edge'}),null);
 assert.equal(connectorApproachProgress({...o,station:1300}),null);
 assert.equal(connectorApproachProgress({...o,station:800}),null);
 assert.ok(Math.abs(connectorApproachProgress({...o,routeId:'alpine-valley-leckhampton-reverse',station:1500,direction:-1})-4264.324892531298)<1e-8);
});
test('automatic async grid preserves all exact probes and cancels without mount on source changes',async()=>{
 const inventory=captureConnectorOwners({spots:[[0,1,0,1]],worldShrubs:[],worldRocks:[],worldFlowers:[],sharedLandscapeOccupancy:[],worldHabitatPlacements:[]});
 const placement={key:'same route',items:[],stream:{mounted:0}},contact={id:'valley-north-leck-link',station:1235.6751074687018,hits:[true,true,true]};
 const options={T:THREE,scene:new THREE.Scene(),stageOptions:{...opts,existingSites},inventory,placement,contact,probeFactory:()=>()=>false};
 const sync=prepareConnectorPreview(options);let yields=0;
 const asyncResult=await prepareConnectorPreviewAsync(options,{yieldControl:async()=>{yields++;}});
 assert.equal(asyncResult.status,'READY_PREVIEW');assert.equal(asyncResult.physicalProof.sceneChecks,sync.physicalProof.sceneChecks);assert.deepEqual(asyncResult.site,sync.site);assert.ok(yields>70);
 let cancel=false,probes=0;const stopped=await prepareConnectorPreviewAsync({...options,probeFactory:()=>()=>{probes++;return false;}},{stillCurrent:()=>!cancel,yieldControl:async()=>{cancel=true;}});
 assert.equal(stopped.status,'HOLD');assert.equal(probes,0);assert.equal(stopped.reason,'physical route changed during preflight');
});
test('current fixed-pad slot compaction has no phantom owners and preserves surviving source IDs',()=>{
 const t0=[10,1,10,1],t1=[20,2,20,1],d0=[30,1,30],d1=[40,1,40],r0=[50,1,50,1,0,[.1,.2,.3]],r1=[60,1,60,1,0,[.1,.2,.3]],s0=[70,1,70,1],s1=[80,1,80,1],f0=[90,1,90,1],f1=[100,1,100,1];
 const fullInput={spots:[t0,t1,d0,d1],worldShrubs:[s0,s1],worldRocks:[r0,r1],worldFlowers:[f0,f1],sharedLandscapeOccupancy:[],worldHabitatPlacements:[],renderedDefaultTrees:new Map([[d0,4],[d1,5]])};
 const full=captureConnectorOwners(fullInput);assert.equal(full.complete,true);
 const retained={tree:new Set([t1,d1]),shrub:new Set([s1]),rock:new Set([r1]),flower:new Set([f1])};
 const current=captureConnectorOwners({...fullInput,renderedRetention:retained,renderedDefaultTrees:new Map([[d1,5]])});
 assert.ok(current.complete);assert.deepEqual(current.suppressed,{tree:1,shrub:1,rock:1,flower:1,'tree-rendered-default':1});
 assert.deepEqual(current.owners,full.owners.filter(o=>o.owner.endsWith(':1')));
 assert.equal(captureConnectorOwners({...fullInput,renderedRetention:retained,renderedDefaultTrees:new Map()}).complete,false);
 assert.equal(captureConnectorOwners({...fullInput,renderedRetention:{tree:new Set()}}).complete,false);
 const source=readFileSync(new URL('../ride.html',import.meta.url),'utf8');
 assert.match(source,/if\(slot<0\)\{rnd\(\);rnd\(\);rnd\(\);continue;\}[^\n]*\n\s*connectorRetainedTrees\?\.add\(group\[i\]\)/);
 assert.match(source,/legacyHerriotTreeSlots\(group,crownRadius,WORLD_ROUTE&&!XMAS\?activeHerriotPads:\[\]\)/);
 assert.match(source,/retained\(shrubRetention\),rock:retained\(rockRetention\),flower:retained\(flowerRetention\)/);
});

test('atomic exact owner comparison catches move/add/drop/radius and bounded async catches prior-chunk mutations',async()=>{
 const raw={spots:Array.from({length:2000},(_,i)=>[i,1,0,1]),worldShrubs:[],worldRocks:[],worldFlowers:[],sharedLandscapeOccupancy:[],worldHabitatPlacements:[]};
 const expected=captureConnectorOwners(raw).owners;assert.equal(connectorOwnersMatch(raw,expected),true);
 raw.spots[10][0]+=.001;assert.equal(connectorOwnersMatch(raw,expected),false);raw.spots[10][0]-=.001;
 raw.spots[20][3]+=.0001;assert.equal(connectorOwnersMatch(raw,expected),false);raw.spots[20][3]-=.0001;
 raw.spots.push([3000,1,0,1]);assert.equal(connectorOwnersMatch(raw,expected),false);raw.spots.pop();
 const removed=raw.spots.pop();assert.equal(connectorOwnersMatch(raw,expected),false);raw.spots.push(removed);
 let ticks=0;assert.equal(await connectorOwnersMatchAsync(()=>raw,expected,{chunkSize:128,yieldControl:async()=>{ticks++;}}),true);assert.ok(ticks>=15);
 ticks=0;assert.equal(await connectorOwnersMatchAsync(()=>raw,expected,{chunkSize:128,yieldControl:async()=>{if(++ticks===4)raw.spots[0][0]=.01;}}),false);raw.spots[0][0]=0;
 let active=true;assert.equal(await connectorOwnersMatchAsync(()=>raw,expected,{chunkSize:128,stillCurrent:()=>active,yieldControl:async()=>{active=false;}}),false);
 assert.equal(connectorOwnersMatch(raw,expected),true);
});

test('periodic async validation rolls back every candidate layer on a cross-chunk change and cancels after explicit rollback',async()=>{
 const raw={spots:Array.from({length:600},(_,i)=>[i,1,0,1]),worldShrubs:[],worldRocks:[],worldFlowers:[],sharedLandscapeOccupancy:[],worldHabitatPlacements:[]};
 const items=[];const current=()=>({key:'fixed',items,itemSignature:JSON.stringify(items)});const prepared={status:'READY_PREVIEW',releaseReady:false,yardAtlas:{count:4},ownerRecords:captureConnectorOwners(raw).owners,planKey:'fixed',planItems:items,planSignature:'[]',site:{}};let log=[];
 const action=name=>()=>{log.push(name);return ()=>log.push('undo '+name);};const args={current,currentOwners:()=>raw,mount:action('mount'),installMask:action('mask'),registerYard:action('yard')};
 let c=activateConnectorPreview(prepared,args);assert.equal(c.active,true);
 assert.equal(await c.verifyAsync({chunkSize:128,yieldControl:async()=>{raw.spots[0][0]=.1;}}),false);assert.equal(c.active,false);assert.deepEqual(log,['mount','mask','yard','undo yard','undo mask','undo mount']);
 raw.spots[0][0]=0;log=[];c=activateConnectorPreview(prepared,args);assert.equal(await c.verifyAsync({chunkSize:128,yieldControl:async()=>c.rollback()}),false);assert.equal(c.active,false);assert.deepEqual(log,['mount','mask','yard','undo yard','undo mask','undo mount']);
});