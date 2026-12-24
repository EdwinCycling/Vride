import * as THREE from './vendor/three/0.160.0/build/three.module.js';
import {LECK_FRAME,LECK_NATIVE,LECK_NATIVE_EDGES,LECK_SIZE} from './native-leckhampton-source.mjs';
import {LECK_CORRECTED_EDGE,LECK_CORRECTION_AUDIT} from './native-leckhampton-correction.mjs';
import {VALLEY_NATIVE_EDGES} from './native-valley-world.mjs';
export {LECK_FRAME,LECK_NATIVE,LECK_NATIVE_EDGES,LECK_SIZE};
export const LECK_RIDE_EDGES=[LECK_NATIVE_EDGES[0],LECK_CORRECTED_EDGE];
export const LECK_EDGE_IDS=Object.freeze(LECK_NATIVE_EDGES.map(e=>e.id));
export const LECK_CONNECTOR_IDS=Object.freeze(['valley-north-leck-link','leck-south-valley-link']);
const map=([x,z])=>[130+(x+11800)/54,65+(z+8200)/54];
const ap=LECK_NATIVE_EDGES[0].sampleAt(0),bp=LECK_NATIVE_EDGES[1].sampleAt(0),va=VALLEY_NATIVE_EDGES[0].sampleAt(0),vb=VALLEY_NATIVE_EDGES[1].sampleAt(0);
const node=(id,name,p,kind='junction')=>({id,name,kind,x:map([p.x,p.z])[0],y:map([p.x,p.z])[1],elevationMeters:p.y,worldPosition:[p.x,p.z]});
export const LECK_NODES=[node('leckhampton-a','Leckhampton — start/finish',ap,'start'),node('leckhampton-b','Leckhampton — eastern gate',bp)];
function link({id,name,from,to,a,b,controls,atlasStart,atlasEnd,startGrade=0,endGrade=0,gradeKnots}){
 const points=[[a.x,a.z],...controls,[b.x,b.z]],curve=new THREE.CatmullRomCurve3(points.map(([x,z])=>new THREE.Vector3(x,0,z)),false,'centripetal');curve.arcLengthDivisions=4000;
 const L=curve.getLength(),n=Math.ceil(L/3),path=curve.getSpacedPoints(n).map(p=>[p.x,p.z]),coords=path.map(([x,z])=>[x-a.x,z-a.z]);
 const mapped=path.filter((_,i)=>i%20===0||i===path.length-1).map(map);if(atlasStart)mapped[0]=atlasStart;if(atlasEnd)mapped[mapped.length-1]=atlasEnd;
 const R=Math.min(180,L*.18),g0=startGrade/100,g1=endGrade/100,gm=(b.y-a.y-.5*R*(g0+g1))/(L-R);
 const rise=d=>d<=R?g0*d+.5*(gm-g0)*d*d/R:d>=L-R?(b.y-a.y)-g1*(L-d)-.5*(gm-g1)*(L-d)**2/R:.5*R*(g0+gm)+(d-R)*gm;
 const count=Math.ceil(L/10),elevationProfile=gradeKnots?[[0,a.y],...gradeKnots,[L,b.y]]:Array.from({length:count+1},(_,i)=>{const d=L*i/count;return [d,i===count?b.y:a.y+rise(d)];});
 return {id,name,kind:'gpx-connector',from,to,lengthMeters:L,geometryPoints:coords,geometryPointSpacingMeters:3,geometryNativeExact:true,geometryExtension:true,junctionFlowStart:false,junctionFlowEnd:false,landscape:'Virtual Cotswold country approach',source:'Authored virtual connection, not GPS.',mapPoints:mapped,elevationProfile,profileBaseMeters:a.y};
}
const nativeSegments=LECK_RIDE_EDGES.map(e=>{const origin=e.sampleAt(0),pts=e.stationSamples.map(([m,x,y,z])=>[x,z]);return {id:e.id,name:'Leckhampton Hill',kind:'gpx-route',from:e.from,to:e.to,lengthMeters:e.lengthM,source:e===LECK_CORRECTED_EDGE?'Original measured route plus explicitly authored 151.47m bypass of repeated turnback':'Original measured Leckhampton route',...(e===LECK_CORRECTED_EDGE?{authoredCorrection:LECK_CORRECTION_AUDIT}:{}),landscape:'Cotswold LiDAR landscape',nativeRouteSection:true,nativeRegion:'leckhampton',geometryNativeExact:true,geometryExtension:true,junctionFlowStart:false,junctionFlowEnd:false,geometryPoints:pts.map(([x,z])=>[x-origin.x,z-origin.z]),geometryPointSpacingMeters:1.5,mapPoints:pts.filter((_,i)=>i%16===0||i===pts.length-1).map(map),elevationProfile:e.stationSamples.map(([m,x,y,z])=>[m,y]),profileBaseMeters:origin.y,nativePoseAt:e.sampleAt,nativeGradeAt:e.gradeAt,nativeStationSamples:e.stationSamples};});
const valMap=p=>[260+(p.x+4500)/26,76+(p.z+8000)/26];
export const LECK_GRAPH_SEGMENTS=[...nativeSegments,
 link({id:'valley-north-leck-link',name:'Alpine Valley – Cotswold north road',from:'alpine-valley-b',to:'leckhampton-a',a:vb,b:ap,atlasStart:valMap(vb),controls:[[-4530,-8400],[-4600,-8580],[-4850,-8800],[-5500,-9040],[-6300,-9290],[-7300,-9470],[-8500,-9470],[-9350,-9440],[-10000,-9380],[-10610,-9240],[-10915,-9110],[-11000,-9040]],startGrade:0,endGrade:LECK_NATIVE.gradeAt(0),gradeKnots:[[100,vb.y],[1100,65],[2800,78],[4400,70],[4800,68],[5100,67],[5400,68],[5700,72],[6000,75],[6300,81],[6600,86],[6900,96.5]]}),
 link({id:'leck-south-valley-link',name:'Cotswold – Alpine Valley south road',from:'leckhampton-b',to:'alpine-valley-a',a:bp,b:va,atlasEnd:valMap(va),controls:[[-9960,-7690],[-9810,-7560],[-9470,-7410],[-8900,-7310],[-8000,-7110],[-7000,-6920],[-6100,-6770],[-5600,-6830],[-5100,-6980],[-4790,-7180],[-4580,-7300],[-4500,-7390]],startGrade:0,endGrade:0,gradeKnots:[[70,bp.y],[300,78],[600,87],[900,93],[1200,115],[1550,113],[2000,89],[3200,66],[4400,68],[5600,58],[5900,va.y]]})];
export function addNativeLeckhamptonGraph(graph){
 graph.nodes.push(...LECK_NODES);graph.segments.push(...LECK_GRAPH_SEGMENTS);graph.startSegments['leckhampton-a']=LECK_EDGE_IDS[0];graph.startSegments['leckhampton-b']=LECK_EDGE_IDS[1];
 for(const [i,n] of LECK_NODES.entries()){const connector=i?LECK_CONNECTOR_IDS[1]:LECK_CONNECTOR_IDS[0],forward=LECK_EDGE_IDS[i],reverse=LECK_EDGE_IDS[1-i];graph.junctions.push({id:n.id,name:n.name,nativeDynamicJunction:true,branches:[{edge:forward,side:'left',label:'Leckhampton loop',default:true},{edge:connector,side:'right',label:'Alpine Valley'}],reverseBranches:[{edge:reverse,side:'left',label:'Leckhampton reverse',default:true},{edge:connector,side:'right',label:'Alpine Valley'}]});}
 // Four physically distinct arms retain all three possible choices. The source
 // loops remain the default when following a native road, not silently redirected.
 for(const [id,edge] of [['alpine-valley-a',LECK_CONNECTOR_IDS[1]],['alpine-valley-b',LECK_CONNECTOR_IDS[0]]]){const junction=graph.junctions.find(j=>j.id===id);for(const field of ['branches','reverseBranches']){junction[field]=junction[field].map(b=>({...b}));junction[field].push({edge,side:'straight',label:'Leckhampton'});}}
 return graph;
}
