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
function link({id,name,from,to,a,b,controls,atlasStart,atlasEnd,startGrade=0,endGrade=0,gradeKnots,stationReferenceLength=null,spacingMeters=3}){
 const points=[[a.x,a.z],...controls,[b.x,b.z]],curve=new THREE.CatmullRomCurve3(points.map(([x,z])=>new THREE.Vector3(x,0,z)),false,'centripetal');curve.arcLengthDivisions=4000;
 const L=curve.getLength(),n=Math.ceil(L/spacingMeters),path=curve.getSpacedPoints(n).map(p=>[p.x,p.z]),coords=path.map(([x,z])=>[x-a.x,z-a.z]);
 const mapped=path.filter((_,i)=>i%20===0||i===path.length-1).map(map);if(atlasStart)mapped[0]=atlasStart;if(atlasEnd)mapped[mapped.length-1]=atlasEnd;
 const R=Math.min(180,L*.18),g0=startGrade/100,g1=endGrade/100,gm=(b.y-a.y-.5*R*(g0+g1))/(L-R);
 const rise=d=>d<=R?g0*d+.5*(gm-g0)*d*d/R:d>=L-R?(b.y-a.y)-g1*(L-d)-.5*(gm-g1)*(L-d)**2/R:.5*R*(g0+gm)+(d-R)*gm;
 const count=Math.ceil(L/10),stationShift=Number.isFinite(stationReferenceLength)?L-stationReferenceLength:0,elevationProfile=gradeKnots?[[0,a.y],...gradeKnots.map(([m,y])=>[m+stationShift,y]),[L,b.y]]:Array.from({length:count+1},(_,i)=>{const d=L*i/count;return [d,i===count?b.y:a.y+rise(d)];});
 return {id,name,kind:'gpx-connector',from,to,lengthMeters:L,geometryPoints:coords,geometryPointSpacingMeters:spacingMeters,geometryNativeExact:true,geometryExtension:true,junctionFlowStart:false,junctionFlowEnd:false,landscape:'Virtual Cotswold country approach',source:'Authored virtual connection, not GPS.',mapPoints:mapped,elevationProfile,profileBaseMeters:a.y};
}
const nativeSegments=LECK_RIDE_EDGES.map(e=>{const origin=e.sampleAt(0),pts=e.stationSamples.map(([m,x,y,z])=>[x,z]);return {id:e.id,name:'Leckhampton Hill',kind:'gpx-route',from:e.from,to:e.to,lengthMeters:e.lengthM,source:e===LECK_CORRECTED_EDGE?'Original measured route plus explicitly authored 151.47m bypass of repeated turnback':'Original measured Leckhampton route',...(e===LECK_CORRECTED_EDGE?{authoredCorrection:LECK_CORRECTION_AUDIT}:{}),landscape:'Cotswold LiDAR landscape',nativeRouteSection:true,nativeRegion:'leckhampton',geometryNativeExact:true,geometryExtension:true,junctionFlowStart:false,junctionFlowEnd:false,geometryPoints:pts.map(([x,z])=>[x-origin.x,z-origin.z]),geometryPointSpacingMeters:1.5,mapPoints:pts.filter((_,i)=>i%16===0||i===pts.length-1).map(map),elevationProfile:e.stationSamples.map(([m,x,y,z])=>[m,y]),profileBaseMeters:origin.y,nativePoseAt:e.sampleAt,nativeGradeAt:e.gradeAt,nativeStationSamples:e.stationSamples};});
const valMap=p=>[260+(p.x+4500)/26,76+(p.z+8000)/26];
// A fictional bypass around the mapped Cotswold building footprints, not a
// claim of a surveyed road. The first 1.65 km follows a clearance-tested 2 m
// candidate grid with rounded 7 m road centreline, retaining the real gate
// endpoints and both original Leckhampton tracks untouched. Its grade knots
// are sampled from the existing Environment Agency survey and smoothed in the
// covered area, before blending into the authored regional profile beyond it.
const SOUTH_GATE_CONTROLS=[[-10062.607,-7773.497],
 [-10057.987,-7784.651],
 [-10057.987,-7810.517],
 [-10054.027,-7820.077],
 [-10049.947,-7824.157],
 [-10040.387,-7828.117],
 [-10004.987,-7828.117],
 [-9989.623,-7821.754],
 [-9896.351,-7728.481],
 [-9880.987,-7722.117],
 [-9606.987,-7722.117],
 [-9591.623,-7715.754],
 [-9576.351,-7700.481],
 [-9569.987,-7685.117],
 [-9569.987,-7655.051],
 [-9571.987,-7645.417],
 [-9569.654,-7639.784],
 [-9562.607,-7632.737],
 [-9551.454,-7628.117],
 [-9516.388,-7628.117],
 [-9502.047,-7622.177],
 [-9495.588,-7615.718],
 [-9489.987,-7602.197],
 [-9489.987,-7594.037],
 [-9484.387,-7580.517],
 [-9477.927,-7574.057],
 [-9471.987,-7559.717],
 [-9471.987,-7533.117],
 [-9465.623,-7517.754],
 [-9322.351,-7374.481],
 [-9306.987,-7368.117],
 [-9279.987,-7368.117],
 [-8900,-7310],
 [-8000,-7110],
 [-7000,-6920],
 [-6100,-6770],
 [-5600,-6830],
 [-5100,-6980],
 [-4790,-7180],
 [-4580,-7300],
 [-4500,-7390]];
const SOUTH_GATE_GRADE_KNOTS=[[10,83.87211297169708],
 [30,83.62],
 [60,82.8],
 [90,81.68],
 [120,81.6],
 [150,82.57],
 [180,82.57],
 [210,81.24],
 [240,80.66],
 [270,81.04],
 [300,80.69],
 [330,79.9],
 [360,78.21],
 [390,75.78],
 [420,74.2],
 [450,72.86],
 [480,71.7],
 [510,71.97],
 [540,73.03],
 [570,74.93],
 [600,77.23],
 [630,78.62],
 [660,80.76],
 [690,82.89],
 [720,83.86],
 [750,84.64],
 [780,85.36],
 [810,85.83],
 [840,85.82],
 [870,85.12],
 [900,83.72],
 [930,82.7],
 [960,84.08],
 [990,86.03],
 [1020,87.75],
 [1050,89.81],
 [1080,92.47],
 [1110,94.33],
 [1140,97.4],
 [1170,100.55],
 [1200,103.7],
 [1230,106.85],
 [1260,110],
 [1290,113.15],
 [1320,116.3],
 [1350,118.9],
 [1380,121.5],
 [1410,123.0],
 [1440,123.18],
 [1470,122.15],
 [1500,121.95],
 [1530,121.29],
 [1560,120.42],
 [1590,119.39],
 [1620,118.02],
 [1700,116],
 [1800,111],
 [1900,103],
 [2000,94],
 [2100,89],
 [3200,66],
 [4400,68],
 [5600,58],
 [5900,va.y]];
// The authored north arm now leaves the existing Valley-B fork through the free
// southeast wedge. Preserve original native loops; move grade knots by the actual
// new path-length difference so their downstream world placement stays stable.
export const LECK_GRAPH_SEGMENTS=[...nativeSegments,
 link({id:'valley-north-leck-link',name:'Alpine Valley – Cotswold north road',from:'alpine-valley-b',to:'leckhampton-a',a:vb,b:ap,atlasStart:valMap(vb),controls:[[-4500,-8380],[-4515,-8430],[-4600,-8580],[-4850,-8800],[-5500,-9040],[-6300,-9290],[-7300,-9470],[-8500,-9470],[-9350,-9440],[-10000,-9380],[-10610,-9240],[-10915,-9110],[-11000,-9040]],startGrade:0,endGrade:LECK_NATIVE.gradeAt(0),stationReferenceLength:6979.331046205077,gradeKnots:[[100,vb.y],[1100,65],[2800,78],[4400,70],[4800,68],[5100,67],[5400,68],[5700,72],[6000,75],[6300,81],[6600,86],[6900,96.5]]}),
 link({id:'leck-south-valley-link',name:'Cotswold – Alpine Valley south road',from:'leckhampton-b',to:'alpine-valley-a',a:bp,b:va,atlasEnd:valMap(va),controls:SOUTH_GATE_CONTROLS,startGrade:0,endGrade:0,gradeKnots:SOUTH_GATE_GRADE_KNOTS,spacingMeters:1.4})];
export function addNativeLeckhamptonGraph(graph){
 graph.nodes.push(...LECK_NODES);graph.segments.push(...LECK_GRAPH_SEGMENTS);graph.startSegments['leckhampton-a']=LECK_EDGE_IDS[0];graph.startSegments['leckhampton-b']=LECK_EDGE_IDS[1];
 for(const [i,n] of LECK_NODES.entries()){const connector=i?LECK_CONNECTOR_IDS[1]:LECK_CONNECTOR_IDS[0],forward=LECK_EDGE_IDS[i],reverse=LECK_EDGE_IDS[1-i];graph.junctions.push({id:n.id,name:n.name,nativeDynamicJunction:true,branches:[{edge:forward,side:'left',label:'Leckhampton loop',default:true},{edge:connector,side:'right',label:'Alpine Valley'}],reverseBranches:[{edge:reverse,side:'left',label:'Leckhampton reverse',default:true},{edge:connector,side:'right',label:'Alpine Valley'}]});}
 // Four physically distinct arms retain all three possible choices. The source
 // loops remain the default when following a native road, not silently redirected.
 for(const [id,edge] of [['alpine-valley-a',LECK_CONNECTOR_IDS[1]],['alpine-valley-b',LECK_CONNECTOR_IDS[0]]]){const junction=graph.junctions.find(j=>j.id===id);for(const field of ['branches','reverseBranches']){junction[field]=junction[field].map(b=>({...b}));junction[field].push({edge,side:'straight',label:'Leckhampton'});}}
 return graph;
}
