import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {execFileSync,spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {auditRouteSources} from './route-source-gate.mjs';

const dir=new URL('../docs/route-candidates/',import.meta.url);
const readCandidates=root=>Object.fromEntries(readdirSync(root,{recursive:true}).map(n=>n.replaceAll('\\','/')).filter(n=>n.endsWith('.json')).map(n=>[n,readFileSync(join(root,n))]));
const load=()=>readCandidates(fileURLToPath(dir));
function alter(files,name,fn){const x=JSON.parse(files[name]);fn(x);files[name]=Buffer.from(JSON.stringify(x)+'\n');return files;}
const route=(report,id)=>report.routes.find(r=>r.id===id);
const code=(r,key)=>r.errors.some(e=>e.code===key);
const held=(r,key)=>r.holds.some(e=>e.code===key);

test('current real public candidates are valid research, never release-ready',()=>{
 const files=load(),before=Object.fromEntries(Object.entries(files).map(([k,v])=>[k,v.toString('base64')]));
 const result=auditRouteSources(files);
 assert.equal(result.valid,true);assert.equal(result.releaseReady,false);
 const s=route(result,'sellaronda'),f=route(result,'telegraphe-north-ign');
 assert.equal(s.status,'HOLD');assert.equal(f.status,'HOLD');assert.equal(s.runtimeEligible,false);assert.equal(f.trainerEligible,false);
 assert.equal(s.metrics.directions.counterclockwise.distanceMeters,51597.90);assert.equal(s.metrics.directions.clockwise.distanceMeters,51514.16);
 assert.equal(s.metrics.rigidWayCount,21);assert.ok(held(s,'ROAD_Z_MISSING'));assert.ok(held(s,'TURN_RESTRICTIONS_UNCHECKED'));
 assert.equal(f.metrics.structureCount,5);assert.ok(held(f,'BRIDGE_CLEARANCE_UNVERIFIED'));assert.ok(held(f,'AT_GRADE_OCCLUDED'));assert.ok(held(f,'APPROACH_JOIN_UNRESOLVED'));
 assert.ok(f.metrics.rawRoadGrade.maxAbsoluteLocalPercent>0);assert.ok(f.metrics.rawRoadGrade.maxAbsolute100mPercent>13);
 assert.ok(held(f,'NATIVE_VISUAL_TRAINER_UNVERIFIED'));assert.deepEqual(Object.fromEntries(Object.entries(files).map(([k,v])=>[k,v.toString('base64')])),before);
});
test('Sella refuses an altered directed edge or unclosed lap',()=>{
 const files=alter(load(),'sellaronda-candidate.json',d=>{d.directions.clockwise.nodeIds[1]=d.directions.clockwise.nodeIds[2];});
 let r=route(auditRouteSources(files),'sellaronda');assert.ok(code(r,'DIRECTED_EDGE_INVALID'));
 const open=alter(load(),'sellaronda-candidate.json',d=>{d.directions.counterclockwise.nodeIds.pop();d.directions.counterclockwise.edgeWayIds.pop();});
 r=route(auditRouteSources(open),'sellaronda');assert.ok(code(r,'LOOP_NOT_CLOSED'));
});
test('Sella rejects wrong-way use on an actual one-way source segment',()=>{
 const files=load(),c=JSON.parse(files['sellaronda-candidate.json']),source=JSON.parse(files['sellaronda-osm-source.json']);
 const d=c.directions.counterclockwise;const ix=d.edgeWayIds.findIndex(id=>{const w=source.elements.find(x=>x.type==='way'&&x.id===id);return w?.tags.oneway==='yes'});assert.ok(ix>=0);
 const bad=alter(files,'sellaronda-osm-source.json',s=>{const w=s.elements.find(x=>x.type==='way'&&x.id===d.edgeWayIds[ix]);w.tags['oneway:bicycle']='-1';});
 assert.ok(code(route(auditRouteSources(bad),'sellaronda'),'DIRECTED_EDGE_INVALID'));
});
test('Sella requires actual structure metadata, complete source and independent terrain',()=>{
 let r=route(auditRouteSources(alter(load(),'sellaronda-candidate.json',d=>{d.directions.clockwise.rigidStructures.pop()})),'sellaronda');assert.ok(code(r,'STRUCTURE_COVERAGE_INVALID'));
 r=route(auditRouteSources(alter(load(),'sellaronda-osm-source.json',d=>{d.license='unknown';d.elements=d.elements.slice(1)})),'sellaronda');assert.ok(code(r,'SOURCE_PROVENANCE_INVALID'));assert.ok(code(r,'DIRECTED_EDGE_INVALID')||code(r,'SOURCE_GRAPH_INCOMPLETE'));
 r=route(auditRouteSources(alter(load(),'sellaronda-ground-cells.json',d=>{d.kind='road profile';d.samplesRowColMeters[0][2]=null})),'sellaronda');assert.ok(code(r,'GROUND_ROAD_MIXED'));
});
test('France checks source joins and reverse legality, with diagnostics from raw coordinates',()=>{
 let r=route(auditRouteSources(alter(load(),'telegraphe-north-ign.json',d=>{d.edges[1].startVertex++;d.edges[1].twoWay=false;d.vertices[2][0]=d.vertices[1][0]})),'telegraphe-north-ign');assert.ok(code(r,'ROAD_JOIN_INVALID'));assert.ok(code(r,'REVERSE_NOT_PERMITTED'));assert.ok(code(r,'STATION_INVALID'));
 r=route(auditRouteSources(alter(load(),'telegraphe-north-ign.json',d=>{d.vertices[10][3]+=20})),'telegraphe-north-ign');assert.ok(r.metrics.rawRoadGrade.maxAbsoluteLocalPercent>100);assert.ok(held(r,'RAW_GRADE_OUTLIER'));
});
test('France rejects terrain substitution and mismatched or falsely approved measured layers',()=>{
 let r=route(auditRouteSources(alter(load(),'telegraphe-north-ign.json',d=>{d.terrain.kind='road-Z';d.terrain.samples=d.vertices.map(p=>p[3])})),'telegraphe-north-ign');assert.ok(code(r,'GROUND_ROAD_MIXED'));assert.ok(code(r,'SOURCE_HASH_MISMATCH'));
 r=route(auditRouteSources(alter(load(),'telegraphe-north-lidar-bridge-gates.json',d=>{d.bridgeGates[0].clearanceVerified=true;d.bridgeGates.pop()})),'telegraphe-north-ign');assert.ok(code(r,'STRUCTURE_COVERAGE_INVALID'));assert.ok(code(r,'UNSUPPORTED_APPROVAL'));
 r=route(auditRouteSources(alter(load(),'telegraphe-2307460-pavement-corridor.json',d=>{d.samples[4].selectedClass=2;d.samples[4].groundCorroboratedXY.count=0;d.joinGate.passed=true;d.trainerEligible=true})),'telegraphe-north-ign');assert.ok(code(r,'MEASURED_EVIDENCE_INVALID'));assert.ok(code(r,'UNSUPPORTED_APPROVAL'));
});
test('unknown or missing route data is held and cannot produce a positive release result',()=>{
 const files=load();delete files['sellaronda-osm-source.json'];files['future-road.json']=Buffer.from('{"runtimeEligible":true}');
 const result=auditRouteSources(files);assert.equal(result.valid,false);assert.equal(result.releaseReady,false);assert.ok(code(route(result,'sellaronda'),'MISSING_ARTIFACT'));assert.ok(result.unhandled.includes('future-road.json'));
});
test('CLI returns success for valid held review, not for explicit ready requirement',()=>{
 const file=fileURLToPath(new URL('./route-source-gate.mjs',import.meta.url));
 const json=JSON.parse(execFileSync(process.execPath,[file,'--json'],{encoding:'utf8'})); assert.equal(json.valid,true);assert.equal(json.releaseReady,false);
 const strict=spawnSync(process.execPath,[file,'--require-ready'],{encoding:'utf8'});assert.equal(strict.status,2);assert.match(strict.stdout,/HOLD/);
});

test('malformed candidate files and unknown source manifests fail closed with file-specific errors',()=>{
 let files=load(); files['sellaronda-candidate.json']=Buffer.from('null');
 let result=auditRouteSources(files);assert.equal(result.valid,false);assert.ok(code(route(result,'sellaronda'),'INVALID_JSON'));
 files=load();files['telegraphe-north-ign.json']=Buffer.from('{"vertices":[null],"edges":[null]}');
 result=auditRouteSources(files);assert.equal(result.valid,false);assert.ok(route(result,'telegraphe-north-ign').errors.length);
 files=load();files['pordoi-unrecognized-source.json']=Buffer.from('{}');
 result=auditRouteSources(files);assert.equal(result.valid,false);assert.ok(result.unhandled.includes('pordoi-unrecognized-source.json'));
});

// Optional actual source artifacts are supplied by the research branch; never synthetic route fixtures.
const optionalDir=process.env.VRIDE_GATE_OPTIONAL_DIR;
const ribbonFiles=()=>optionalDir?readCandidates(optionalDir):load();
const hasRibbon=Boolean(ribbonFiles()['pordoi-native-qa-ribbon.json']);
test('bounded native ribbon, DTM and index are attributable research, not road activation',{skip:!hasRibbon},()=>{
 const report=auditRouteSources(ribbonFiles());assert.equal(report.valid,true);assert.equal(report.releaseReady,false);
 const s=route(report,'sellaronda');assert.equal(s.status,'HOLD');assert.ok(held(s,'NATIVE_RIBBON_NOT_RELEASED'));
 assert.equal(s.metrics.nativeRibbon.lengthM,810);assert.equal(s.metrics.nativeRibbon.topologyNodeCount,71);assert.equal(s.metrics.nativeRibbon.groundCellCount,79445);
 assert.equal(s.metrics.sourceIndex.pordoiIndexedTileCount,11);assert.equal(s.metrics.sourceIndex.pordoiDownloadedTileCount,2);
});
test('ribbon cannot acquire unsourced Z or bridge a held section',{skip:!hasRibbon},()=>{
 let s=route(auditRouteSources(alter(ribbonFiles(),'pordoi-native-qa-ribbon.json',r=>{r.originalAdjacentTopologyNodes[0].roadZ=2150;r.hold.publicActivation=true;r.candidateAtGradeSamples[0].projectedChainageM=31380})),'sellaronda');
 assert.ok(code(s,'RIBBON_TOPOLOGY_INVALID'));assert.ok(code(s,'UNSUPPORTED_APPROVAL'));assert.ok(code(s,'MEASURED_EVIDENCE_INVALID'));
});
test('DTM and index cannot be corrupted or reclassified as measured road',{skip:!hasRibbon},()=>{
 let s=route(auditRouteSources(alter(ribbonFiles(),'pordoi-ribbon-dtm-source.json',g=>{g.tiles[0].data=g.tiles[0].data.replace(/^./,'A');g.expectedCellCount++})),'sellaronda');assert.ok(code(s,'RIBBON_DTM_INVALID'));
 s=route(auditRouteSources(alter(ribbonFiles(),'sellaronda-pat-laz-coverage-index.json',g=>{g.pordoiWestApproach.downloadedTileCount=11;g.bolzanoCoveragePolygonsOnly[0].pointCloudDownloaded=true})),'sellaronda');assert.ok(code(s,'COVERAGE_INDEX_INVALID'));
});

const hasMiddle=Boolean(ribbonFiles()['pordoi-middle-corridor-source-check.json']);
const hasAlignment=Boolean(ribbonFiles()['telegraphe-5594-alignment-crosscheck.json']);
test('middle corridor retains 134 null sections and no unmeasured links across two separate windows',{skip:!hasMiddle},()=>{
 const report=auditRouteSources(ribbonFiles()),s=route(report,'sellaronda');assert.equal(report.valid,true);assert.equal(s.status,'HOLD');
 const m=s.metrics['pordoi-middle-corridor-source-check.json'];assert.equal(m.sectionCount,234);assert.equal(m.acceptedMeasuredAtGradeSections,100);assert.equal(m.totalSupportedRunMeters,710);assert.equal(m.longestSupportedRunMeters,230);
 const bad=alter(ribbonFiles(),'pordoi-middle-corridor-source-check.json',d=>{const s=d.sections.find(s=>s.candidateAtGradeSurfaceZ===null);s.candidateAtGradeSurfaceZ=s.groundDTM.groundZ;});assert.ok(code(route(auditRouteSources(bad),'sellaronda'),'MEASURED_EVIDENCE_INVALID'));
 const shared=alter(ribbonFiles(),'pordoi-middle-corridor-lidar-source.json',d=>{d.tiles['5h715051520'].sha256LAZ='0'.repeat(64);});assert.ok(code(route(auditRouteSources(shared),'sellaronda'),'SOURCE_HASH_MISMATCH'));
});
test('separately licensed OSM alignment cross-check does not replace IGN road or approve 5594m',{skip:!hasAlignment},()=>{
 let report=auditRouteSources(ribbonFiles()),f=route(report,'telegraphe-north-ign');assert.equal(report.valid,true);assert.equal(f.status,'HOLD');assert.ok(held(f,'ALIGNMENT_SOURCE_CONFLICT'));assert.equal(f.metrics.independentAlignment.osmNodeCount,262);assert.equal(f.metrics.independentAlignment.sourceStationM,5594.323229478725);
 const files=alter(ribbonFiles(),'telegraphe-5594-alignment-crosscheck.json',d=>{d.sourceRoadUnchanged=false;d.publicCatalogue=true;d.independentOSM.sourceOffer='sellaronda-osm-source.json'});f=route(auditRouteSources(files),'telegraphe-north-ign');assert.ok(code(f,'UNSUPPORTED_APPROVAL'));assert.ok(code(f,'SOURCE_PROVENANCE_INVALID'));
 const noOffer=ribbonFiles();delete noOffer['osm-5594/way-159410310-source.json'];f=route(auditRouteSources(noOffer),'telegraphe-north-ign');assert.ok(code(f,'MISSING_ARTIFACT'));
});

test('tracked Pordoi review manifests accept checkout line endings only',{skip:!hasMiddle},()=>{
 const files=ribbonFiles(),names=['pordoi-corridor-review-window.json','pordoi-middle-review-window.json'];
 for(const name of names)files[name]=Buffer.from(files[name].toString('utf8').replace(/\r\n/g,'\n'));
 assert.equal(auditRouteSources(files).valid,true,'canonical LF manifests');
 for(const name of names)files[name]=Buffer.from(files[name].toString('utf8').replace(/\n/g,'\r\n'));
 assert.equal(auditRouteSources(files).valid,true,'Windows CRLF checkout must match canonical LF manifests');
 for(const name of names){const changed={...files,[name]:Buffer.from(files[name].toString('utf8').replace('visually-reviewed-source-window-not-activation','visually-reviewed-source-window-not-activation '))};assert.ok(code(route(auditRouteSources(changed),'sellaronda'),'SOURCE_HASH_MISMATCH'),`content mutation must fail: ${name}`);}
});
test('raw source pins retain exact byte hashes without checkout normalization',()=>{
 const files=load(),name='telegraphe-north-ign.json';const text=files[name].toString('utf8');files[name]=Buffer.from(text.includes('\r\n')?text.replace(/\r\n/g,'\n'):text.replace(/\n/g,'\r\n'));assert.ok(code(route(auditRouteSources(files),'telegraphe-north-ign'),'SOURCE_HASH_MISMATCH'));
});

test('new Galibier and bridge evidence cannot approve original discontinuities or clearance',()=>{
 const files=load();const g='galibier-north-ign-topology.json';if(!files[g])return;
 let r=route(auditRouteSources(files),'telegraphe-north-ign');assert.equal(r.metrics.galibierNorth.forward.heldZSeams,4);assert.equal(r.metrics.galibierNorth.reverse.heldZSeams,3);assert.ok(held(r,'SOURCE_TIMESTAMP_UNKNOWN'));
 r=route(auditRouteSources(alter(load(),g,d=>d.orientations[0].unresolvedZSeams.pop())),'telegraphe-north-ign');assert.ok(code(r,'ROAD_JOIN_INVALID'));
 const bridge='telegraphe-2309936-pavement-review.json';r=route(auditRouteSources(alter(load(),bridge,d=>d.lowerContext.clearanceVerified=true)),'telegraphe-north-ign');assert.ok(code(r,'SOURCE_PROVENANCE_INVALID'));
});
test('alternative visual corroboration must independently hold changed terrain dates',()=>{
 const files=load(),name='pordoi-agea2023-corridor-source-check.json';if(!files[name])return;
 let r=route(auditRouteSources(files),'sellaronda');assert.equal(r.metrics.agea2023.temporalHold,46);assert.ok(held(r,'TEMPORAL_TERRAIN_MISMATCH'));
 r=route(auditRouteSources(alter(load(),name,d=>{const s=d.sections.find(s=>s.stationProjectedM===28900);s.candidateAtGradeSurfaceZ=s.fit?.z??2000;s.holdReasons=[];})),'sellaronda');assert.ok(code(r,'MEASURED_EVIDENCE_INVALID'));
});

test('compact Pordoi render proof cannot clip held links or certify source road and terrain',()=>{
 const files=load(),name='pordoi-seam-compact-proof.json';if(!files[name])return;
 let r=route(auditRouteSources(files),'sellaronda');assert.equal(r.metrics.pordoiSeam.heldLinks,26);assert.ok(held(r,'RENDER_ONLY_SEAM_HELD'));
 r=route(auditRouteSources(alter(load(),name,x=>x.heldLinkStartStations.pop())),'sellaronda');assert.ok(code(r,'MEASURED_EVIDENCE_INVALID'));
});
